// Pure data functions (no DOM): parsing, validation and conversion.
// Loaded in the browser as window.VeriCore and in Node tests via require().
(function (root) {
  "use strict";

  function lineCol(text, pos) {
    var line = 1, start = 0;
    for (var i = 0; i < pos && i < text.length; i++) if (text[i] === "\n") { line++; start = i + 1; }
    return { line: line, column: pos - start + 1 };
  }

  function dataError(text, pos, message) {
    var lc = lineCol(text, pos);
    var e = new Error(message);
    e.line = lc.line; e.column = lc.column; e.pos = pos;
    return e;
  }

  // Defines a key safely (keys such as "__proto__" stay ordinary data).
  function setKey(obj, key, value) {
    if (key === "__proto__") Object.defineProperty(obj, key, { value: value, writable: true, enumerable: true, configurable: true });
    else obj[key] = value;
  }
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var isObject = function (v) { return v !== null && typeof v === "object" && !Array.isArray(v); };

  /* ---------- JSON ---------- */
  function parseJSON(text) {
    var i = 0, depth = 0, warnings = [];
    function fail(msg, at) { throw dataError(text, at === undefined ? i : at, msg); }
    function warn(msg, at) { if (warnings.length < 8) warnings.push(lineCol(text, at).line + ". satır: " + msg); }
    function where(at) { var lc = lineCol(text, at); return lc.line + ". satır " + lc.column + ". sütun"; }
    function ws() {
      while (i < text.length) {
        var c = text[i];
        if (c === " " || c === "\t" || c === "\n" || c === "\r") i++;
        else if (c === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) fail("JSON içinde yorum (// veya /* */) kullanılamaz. Yorumu silin.");
        else break;
      }
    }
    function string() {
      var start = i; i++;
      var out = "";
      while (true) {
        if (i >= text.length) fail("Metin tırnağı kapatılmamış: " + where(start) + " konumunda açılan \" için kapanış yok.", start);
        var c = text[i];
        if (c === '"') { i++; return out; }
        if (c === "\n" || c === "\r") fail("Metin satır sonunda kapatılmamış. Eksik olan \" işaretini ekleyin (satır atlamak için \\n yazın).");
        if (c < " ") fail(c === "\t" ? "Metin içinde doğrudan sekme (Tab) kullanılamaz; \\t yazın." : "Metin içinde kaçışsız denetim karakteri var.");
        if (c === "\\") {
          var n = text[i + 1];
          var map = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
          if (n === "u") {
            var hex = text.substr(i + 2, 4);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail("Geçersiz \\u kaçışı: \\u sonrasında 4 onaltılık rakam gerekir.");
            out += String.fromCharCode(parseInt(hex, 16)); i += 6;
          } else if (has(map, n)) { out += map[n]; i += 2; }
          else fail("Geçersiz kaçış dizisi \\" + (n || "") + ". Ters eğik çizginin kendisi için \\\\ yazın.");
          continue;
        }
        out += c; i++;
      }
    }
    function number() {
      var start = i;
      var m = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
      m.lastIndex = i;
      var r = m.exec(text);
      if (!r) fail("Geçersiz sayı.");
      i += r[0].length;
      if (i < text.length && /[0-9A-Za-z.+]/.test(text[i])) {
        if (/^-?0$/.test(r[0]) && /\d/.test(text[i])) fail("Sayı 0 ile başlayamaz. Başında sıfır olacaksa (telefon, kod vb.) tırnak içine alın.", start);
        fail("Geçersiz sayı biçimi. Ondalık ayırıcı nokta (.) olmalıdır.", start);
      }
      var v = Number(r[0]);
      if (/^-?\d+$/.test(r[0]) && !Number.isSafeInteger(v)) { warn("Çok büyük tam sayı (" + r[0] + ") hassasiyet kaybolmasın diye metin olarak korundu.", start); return r[0]; }
      if (!isFinite(v)) fail("Sayı çok büyük.", start);
      return v;
    }
    function value() {
      ws();
      if (i >= text.length) fail("Veri beklenmedik şekilde bitti; bir değer bekleniyordu.");
      var c = text[i];
      if (c === "{" || c === "[") {
        if (++depth > 500) fail("İç içe yapı çok derin (500 seviyeden fazla).");
        var res = c === "{" ? object() : array();
        depth--; return res;
      }
      if (c === '"') return string();
      if (c === "'") fail("Tek tırnak (') geçersiz. JSON'da metinler çift tırnak (\") ile yazılır.");
      if (c === "-" || (c >= "0" && c <= "9")) return number();
      var words = { "true": true, "false": false, "null": null };
      var word = (/^[A-Za-z_$][\w$]*/.exec(text.slice(i, i + 40)) || [""])[0];
      if (has(words, word)) { i += word.length; return words[word]; }
      if (word) {
        var low = word.toLowerCase();
        if (has(words, low)) fail("\"" + word + "\" geçersiz; küçük harfle \"" + low + "\" yazın.");
        if (word === "undefined" || word === "NaN" || word === "Infinity" || word === "None") fail("\"" + word + "\" JSON'da yoktur; null kullanın.");
        fail("Beklenmeyen ifade \"" + word + "\". Metin ise çift tırnak içine alın.");
      }
      if (c === ",") fail("Fazladan virgül: burada bir değer bekleniyordu.");
      if (c === "+") fail("Sayıların başına + işareti konamaz.");
      if (c === ".") fail("Sayı noktayla başlayamaz; 0.5 biçiminde yazın.");
      fail("Beklenmeyen karakter \"" + c + "\"; bir değer bekleniyordu.");
    }
    function object() {
      var open = i; i++;
      var obj = {};
      ws();
      if (text[i] === "}") { i++; return obj; }
      while (true) {
        ws();
        if (i >= text.length) fail("Süslü parantez kapatılmamış: " + where(open) + " konumundaki { için } eksik.");
        if (text[i] !== '"') {
          if (text[i] === "'") fail("Anahtarlar tek tırnakla yazılamaz; çift tırnak (\") kullanın.");
          fail("Anahtar adı çift tırnak içinde olmalıdır.");
        }
        var keyAt = i, key = string();
        ws();
        if (text[i] !== ":") fail("\"" + key + "\" anahtarından sonra iki nokta (:) eksik.");
        i++;
        var v = value();
        if (has(obj, key)) warn("\"" + key + "\" anahtarı aynı nesnede birden fazla kez geçiyor; son değer geçerli olur.", keyAt);
        setKey(obj, key, v);
        var valueEnd = i;
        ws();
        if (text[i] === ",") {
          var comma = i; i++; ws();
          if (text[i] === "}") fail("Son elemandan sonra fazladan virgül var.", comma);
          continue;
        }
        if (text[i] === "}") { i++; return obj; }
        if (i >= text.length) fail("Süslü parantez kapatılmamış: " + where(open) + " konumundaki { için } eksik.");
        if (text[i] === "]") fail("Parantez uyuşmuyor: } beklenirken ] bulundu.");
        fail("Virgül (,) veya } bekleniyordu. İki eleman arasında virgül unutulmuş olabilir.", valueEnd);
      }
    }
    function array() {
      var open = i; i++;
      var arr = [];
      ws();
      if (text[i] === "]") { i++; return arr; }
      while (true) {
        ws();
        if (i >= text.length) fail("Köşeli parantez kapatılmamış: " + where(open) + " konumundaki [ için ] eksik.");
        arr.push(value());
        var valueEnd = i;
        ws();
        if (text[i] === ",") {
          var comma = i; i++; ws();
          if (text[i] === "]") fail("Son elemandan sonra fazladan virgül var.", comma);
          continue;
        }
        if (text[i] === "]") { i++; return arr; }
        if (i >= text.length) fail("Köşeli parantez kapatılmamış: " + where(open) + " konumundaki [ için ] eksik.");
        if (text[i] === "}") fail("Parantez uyuşmuyor: ] beklenirken } bulundu.");
        fail("Virgül (,) veya ] bekleniyordu. İki eleman arasında virgül unutulmuş olabilir.", valueEnd);
      }
    }
    var result = value();
    ws();
    if (i < text.length) fail("Veri bittikten sonra fazladan içerik var. Birden fazla değer varsa bir dizi [ ] içine alın.");
    return { value: result, warnings: warnings };
  }

  // Re-indents already validated JSON without touching numbers, keys or strings.
  function formatJSON(text, indent) {
    var tokens = text.match(/"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s{}\[\]:,"]+/g) || [];
    var out = [], level = 0;
    var nl = function () { return indent ? "\n" + indent.repeat(level) : ""; };
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (t === "{" || t === "[") {
        var close = t === "{" ? "}" : "]";
        if (tokens[i + 1] === close) { out.push(t + close); i++; }
        else { level++; out.push(t + nl()); }
      } else if (t === "}" || t === "]") { level--; out.push(nl() + t); }
      else if (t === ",") out.push("," + nl());
      else if (t === ":") out.push(indent ? ": " : ":");
      else out.push(t);
    }
    return out.join("");
  }

  /* ---------- CSV ---------- */
  var DELIMITER_NAMES = { ";": "noktalı virgül (;)", ",": "virgül (,)", "\t": "sekme (Tab)", "|": "dikey çizgi (|)" };

  function detectDelimiter(text) {
    var candidates = [";", "\t", ",", "|"], counts = [], current = [0, 0, 0, 0], quoted = false, seen = false;
    for (var i = 0; i < text.length && counts.length < 20; i++) {
      var c = text[i];
      if (c === '"') quoted = !quoted;
      else if (!quoted && c === "\n") { if (seen) counts.push(current); current = [0, 0, 0, 0]; seen = false; continue; }
      else if (!quoted) { var k = candidates.indexOf(c); if (k >= 0) current[k]++; }
      if (c !== "\r" && c !== " ") seen = true;
    }
    if (seen && counts.length < 20) counts.push(current);
    var best = null, bestScore = 0;
    candidates.forEach(function (d, k) {
      if (!counts.length || !counts[0][k]) return;
      var same = counts.filter(function (row) { return row[k] === counts[0][k]; }).length / counts.length;
      var score = same * 1000 + Math.min(counts[0][k], 500);
      if (score > bestScore) { best = d; bestScore = score; }
    });
    return best;
  }

  function parseCSVRows(text, delimiter) {
    var rows = [], row = [], field = "", i = 0, rowStart = 0, warnings = [];
    function endRow(at) {
      row.push(field);
      if (!(row.length === 1 && row[0].trim() === "")) rows.push({ cells: row, pos: rowStart });
      row = []; field = ""; rowStart = at;
    }
    while (i < text.length) {
      var c = text[i];
      if (c === '"' && field === "") {
        var open = i; i++;
        while (true) {
          if (i >= text.length) throw dataError(text, open, "Açılan çift tırnak (\") kapatılmamış.");
          if (text[i] === '"') {
            if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
            i++; break;
          }
          field += text[i++];
        }
        if (i < text.length && text[i] !== delimiter && text[i] !== "\n" && text[i] !== "\r")
          throw dataError(text, i, "Kapanan tırnaktan sonra ayırıcı veya satır sonu beklenirken \"" + text[i] + "\" bulundu. Metin içindeki tırnağı iki kez yazın (\"\").");
        if (i >= text.length || text[i] === "\n" || text[i] === "\r") {
          // A quoted empty field at the end of a line still counts as a row.
          if (field === "" && !row.length) { rows.push({ cells: [""], pos: rowStart }); if (text[i] === "\r" && text[i + 1] === "\n") i++; i++; rowStart = i; continue; }
        }
        continue;
      }
      if (c === delimiter) { row.push(field); field = ""; i++; continue; }
      if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; i++; endRow(i); continue; }
      if (c === '"' && warnings.length < 3) warnings.push(lineCol(text, i).line + ". satır: tırnaksız alanın içinde \" işareti var; olduğu gibi alındı.");
      field += c; i++;
    }
    if (field !== "" || row.length) endRow(i);
    return { rows: rows, warnings: warnings };
  }

  function convertCell(s, turkishDecimal) {
    if (s === "true") return true;
    if (s === "false") return false;
    if (s === "null") return null;
    var n = null;
    if (turkishDecimal && /^-?(0|[1-9]\d{0,2}(\.\d{3})+|[1-9]\d*)(,\d+)?$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
    else if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s)) n = Number(s);
    if (n === null || !isFinite(n)) return s;
    if (Number.isInteger(n) && !Number.isSafeInteger(n)) return s;
    return n;
  }

  function unflatten(flat) {
    var out = {}, nested = [], parents = new Set(), filled = new Set();
    // "tags" can sit next to "tags.0" when some rows have an empty list.
    Object.keys(flat).forEach(function (key) {
      for (var at = key.indexOf("."); at > 0; at = key.indexOf(".", at + 1)) {
        parents.add(key.slice(0, at));
        if (flat[key] !== "") filled.add(key.slice(0, at));
      }
    });
    Object.keys(flat).forEach(function (key) {
      var value = flat[key], parts = key.split(".");
      if (parents.has(key) && (value === "" || ((value === "[]" || value === "{}") && filled.has(key)))) return;
      if (parts.indexOf("") >= 0) { setKey(out, key, value); return; }
      if (parts.length > 1 && value === "") return;
      if (value === "[]") value = [];
      else if (value === "{}") value = {};
      if (parts.length === 1) { setKey(out, key, value); return; }
      var cur = out;
      for (var i = 0; i < parts.length - 1; i++) {
        if (!has(cur, parts[i])) { var child = {}; setKey(cur, parts[i], child); nested.push({ parent: cur, key: parts[i] }); }
        else if (!isObject(cur[parts[i]])) { setKey(out, key, value); return; }
        cur = cur[parts[i]];
      }
      setKey(cur, parts[parts.length - 1], value);
    });
    // Objects whose keys are only indexes (tags.0, tags.1) become arrays again, deepest first.
    for (var j = nested.length - 1; j >= 0; j--) {
      var node = nested[j].parent[nested[j].key], keys = Object.keys(node);
      if (keys.length && keys.every(function (k) { return /^(0|[1-9]\d{0,3})$/.test(k); })) {
        var arr = keys.map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return node[k]; });
        setKey(nested[j].parent, nested[j].key, arr);
      }
    }
    return out;
  }

  function parseCSV(text, options) {
    options = options || {};
    var delimiter = options.delimiter || detectDelimiter(text) || ",";
    var parsed = parseCSVRows(text, delimiter);
    var rows = parsed.rows, warnings = parsed.warnings;
    if (!rows.length) throw dataError(text, 0, "CSV içinde veri bulunamadı.");
    var seen = {};
    var headers = rows[0].cells.map(function (h, i) {
      var name = h.trim() || "sütun_" + (i + 1), unique = name, n = 2;
      while (has(seen, unique)) unique = name + "_" + n++;
      if (unique !== name) warnings.push("Başlık \"" + name + "\" yineleniyor; \"" + unique + "\" olarak adlandırıldı.");
      setKey(seen, unique, true);
      return unique;
    });
    var width = rows.slice(1).reduce(function (m, r) { return Math.max(m, r.cells.length); }, headers.length);
    while (headers.length < width) headers.push("fazla_" + (headers.length + 1));
    var expected = rows[0].cells.length, bad = [];
    var data = rows.slice(1).map(function (r) {
      if (r.cells.length !== expected) bad.push(lineCol(text, r.pos).line + ". satırda " + r.cells.length);
      var obj = {};
      headers.forEach(function (h, i) {
        var v = r.cells[i] === undefined ? "" : r.cells[i];
        setKey(obj, h, options.types ? convertCell(v, options.turkishDecimal) : v);
      });
      return options.nest ? unflatten(obj) : obj;
    });
    if (bad.length) warnings.unshift("Sütun sayısı uyuşmuyor (başlıkta " + expected + " sütun; " + bad.slice(0, 5).join(", ") + (bad.length > 5 ? " ve " + (bad.length - 5) + " satır daha" : "") + " sütun var).");
    return { value: data, warnings: warnings.slice(0, 8), delimiter: delimiter, headers: headers };
  }

  /* ---------- Table / CSV output ---------- */
  function flatten(value, options) {
    var out = {};
    (function walk(v, prefix) {
      if (Array.isArray(v) && prefix !== null) {
        if (!v.length) setKey(out, prefix, "[]");
        else if (options && options.arraysAsJson) setKey(out, prefix, JSON.stringify(v));
        else v.forEach(function (x, i) { walk(x, prefix + "." + i); });
      } else if (isObject(v)) {
        var keys = Object.keys(v);
        if (!keys.length && prefix !== null) setKey(out, prefix, "{}");
        keys.forEach(function (k) { walk(v[k], prefix === null ? k : prefix + "." + k); });
      } else setKey(out, prefix === null ? "değer" : prefix, v);
    })(value, null);
    return out;
  }

  function toTable(source, options) {
    var list = Array.isArray(source) ? source : [source];
    var columns = [], known = new Set(), cells = 0;
    var rows = list.map(function (item) {
      var flat = flatten(Array.isArray(item) ? Object.assign({}, item) : item, options);
      Object.keys(flat).forEach(function (k) { if (!known.has(k)) { known.add(k); columns.push(k); } });
      if (columns.length > 2000 || (cells += columns.length) > 2000000) throw new Error("Tablo çok büyük (sütun veya hücre sınırı aşıldı). Daha küçük bir bölüm seçin.");
      return flat;
    });
    return { columns: columns, rows: rows };
  }

  // Arrays found inside an object, offered as table sources.
  function findArrays(value) {
    var found = [];
    (function walk(v, path, depth) {
      if (!isObject(v) || depth > 3) return;
      Object.keys(v).forEach(function (k) {
        var p = path.concat(k);
        if (Array.isArray(v[k])) found.push({ path: p, label: p.join("."), length: v[k].length });
        else walk(v[k], p, depth + 1);
      });
    })(value, [], 0);
    return found;
  }

  function isFormula(v) { return typeof v === "string" && /^[=+\-@]/.test(v) && !/^[+-]?[\d\s.,()]+$/.test(v); }

  function toCSV(source, options) {
    options = options || {};
    var delimiter = options.delimiter || ";";
    var table = toTable(source, options);
    function cell(v) {
      if (v === null || v === undefined) return "";
      var s = String(v);
      if (typeof v === "number" && options.decimalComma) s = s.replace(".", ",");
      if (options.guardFormulas && isFormula(v)) s = "'" + s;
      return s.indexOf(delimiter) >= 0 || /["\r\n]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var lines = [table.columns.map(cell).join(delimiter)];
    table.rows.forEach(function (r) {
      var line = table.columns.map(function (c) { return has(r, c) ? cell(r[c]) : ""; }).join(delimiter);
      lines.push(line === "" ? '""' : line);
    });
    return lines.join("\r\n");
  }

  /* ---------- YAML ---------- */
  var YAML_MESSAGES = [
    [/tab characters? must not/i, "Girintide sekme (Tab) kullanılamaz; boşluk kullanın."],
    [/bad indentation of a mapping/i, "Girinti hatası: bu anahtar aynı seviyedekilerle hizalı değil ya da \": \" içeren metin tırnaksız yazılmış."],
    [/bad indentation of a sequence/i, "Girinti hatası: liste elemanı (-) diğerleriyle hizalı değil."],
    [/deficient indentation/i, "Girinti yetersiz: satırı biraz daha içeriden başlatın."],
    [/duplicated mapping key/i, "Aynı anahtar birden fazla kez yazılmış."],
    [/within a double quoted/i, "Çift tırnak (\") kapatılmamış."],
    [/within a single quoted/i, "Tek tırnak (') kapatılmamış."],
    [/within a flow collection|missed comma between flow/i, "[ ] veya { } içinde virgül ya da kapanış parantezi eksik."],
    [/multiline key may not|implicit mapping pair|block mapping entry/i, "Anahtar sonrasında iki nokta (:) eksik olabilir ya da satır yanlış girintilenmiş."],
    [/whitespace character is expected after the key-value/i, "İki noktadan (:) sonra boşluk bırakın."],
    [/document separator is expected/i, "Beklenmeyen içerik: girintiyi ve iki nokta kullanımını kontrol edin."],
    [/unidentified alias/i, "Tanımlanmamış bir takma ada (*ad) başvuruluyor."],
    [/expected the node content|unexpected end of the stream/i, "Veri beklenmedik şekilde bitiyor."]
  ];

  function parseYAML(text, yaml) {
    if (!yaml) throw new Error("YAML kitaplığı yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.");
    var docs = [], warnings = [];
    try {
      var schema = yaml.types && yaml.types.merge ? yaml.CORE_SCHEMA.extend({ implicit: [yaml.types.merge] }) : yaml.CORE_SCHEMA;
      yaml.loadAll(text, function (d) { docs.push(d); }, { schema: schema });
    } catch (e) {
      var reason = e.reason || e.message || "";
      var hit = YAML_MESSAGES.filter(function (m) { return m[0].test(reason); })[0];
      var msg = hit ? hit[1] : "YAML sözdizimi hatası (ayrıntı: " + reason + ").";
      if (!e.mark) throw new Error(msg);
      var lines = text.split("\n"), pos = 0;
      for (var i = 0; i < e.mark.line && i < lines.length; i++) pos += lines[i].length + 1;
      pos = Math.min(pos + e.mark.column, text.length);
      if (/^ *\t/.test(lines[e.mark.line] || "")) msg = YAML_MESSAGES[0][1];
      throw dataError(text, pos, msg);
    }
    if (!docs.length || (docs.length === 1 && docs[0] === undefined)) throw new Error("YAML içinde veri bulunamadı.");
    // Guard against self references, alias bombs and values JSON cannot hold.
    var count = 0, stack = new Set(), nonFinite = false;
    (function walk(v) {
      if (++count > 500000) throw new Error("YAML çok büyük ya da takma adlar (*) aşırı tekrar ediyor.");
      if (typeof v === "number" && !isFinite(v)) nonFinite = true;
      if (v === null || typeof v !== "object") return;
      if (stack.has(v)) throw new Error("YAML kendi kendine başvuran bir takma ad içeriyor; dönüştürülemez.");
      stack.add(v);
      Object.keys(v).forEach(function (k) { walk(v[k]); });
      stack.delete(v);
    })(docs);
    if (nonFinite) warnings.push("YAML'daki .inf / .nan değerleri JSON'da null olur.");
    if (docs.length > 1) warnings.push(docs.length + " YAML belgesi bulundu; bir dizi olarak birleştirildi.");
    return { value: docs.length > 1 ? docs : docs[0], warnings: warnings };
  }

  /* ---------- Detection and path query ---------- */
  function detectFormat(text, fileName) {
    var ext = (/\.(json|csv|tsv|ya?ml)$/i.exec(fileName || "") || [])[1];
    if (ext) return { tsv: "csv", yml: "yaml" }[ext.toLowerCase()] || ext.toLowerCase();
    var t = text.trim();
    if (!t) return "json";
    var first = (t.split("\n").filter(function (l) { return !/^\s*(#|$)/.test(l); })[0] || "").trim();
    if (t[0] === "{" || t[0] === "[") return "json";
    if (/^(---|%YAML|-(\s|$))/.test(first) || /^("[^"]*"|'[^']*'|[^,;\t|"']+?):(\s|$)/.test(first)) return "yaml";
    if (detectDelimiter(t)) return "csv";
    if (/^("([^"\\]|\\.)*"|-?\d+(\.\d+)?|true|false|null)$/.test(t)) return "json";
    return "csv";
  }

  function queryPath(data, path) {
    var src = path.trim().replace(/^\$\.?/, "");
    var parts = [], re = /\[\s*(?:"([^"]*)"|'([^']*)'|(\*|\d+))\s*\]|([^.\[\]]+)|(\.)/y, m, last = "start";
    while (re.lastIndex < src.length) {
      var at = re.lastIndex;
      m = re.exec(src);
      if (!m) throw new Error("Yol anlaşılamadı: " + (at + 1) + ". karakteri kontrol edin.");
      if (m[5]) { if (last !== "part") throw new Error("Yolda fazladan nokta var."); last = "dot"; continue; }
      parts.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4]);
      last = "part";
    }
    if (last === "dot") throw new Error("Yol nokta ile bitemez.");
    var current = [data], wildcard = false;
    for (var i = 0; i < parts.length; i++) {
      var key = parts[i], next = [];
      current.forEach(function (node) {
        if (key === "*") { if (node !== null && typeof node === "object") Object.keys(node).forEach(function (k) { next.push(node[k]); }); }
        else if (node !== null && typeof node === "object" && has(node, key)) next.push(node[key]);
        else if (key === "length" && (Array.isArray(node) || typeof node === "string")) next.push(node.length);
      });
      if (key === "*") wildcard = true;
      if (!next.length && !(key === "*" || wildcard && !current.length)) {
        var keys = isObject(current[0]) ? Object.keys(current[0]).slice(0, 12).join(", ") : Array.isArray(current[0]) ? "0–" + (current[0].length - 1) + " arası sıra numarası veya *" : "";
        throw new Error("\"" + key + "\" bulunamadı." + (keys ? " Bu seviyede kullanılabilecekler: " + keys : " Bu değerin alt alanı yok."));
      }
      current = next;
    }
    return { value: wildcard ? current : current[0], count: wildcard ? current.length : 1 };
  }

  var api = { lineCol: lineCol, parseJSON: parseJSON, formatJSON: formatJSON, detectDelimiter: detectDelimiter, parseCSV: parseCSV, parseYAML: parseYAML,
    flatten: flatten, unflatten: unflatten, toTable: toTable, toCSV: toCSV, findArrays: findArrays, isFormula: isFormula, detectFormat: detectFormat, queryPath: queryPath, DELIMITER_NAMES: DELIMITER_NAMES };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.VeriCore = api;
})(this);
