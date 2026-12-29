// Pure regex helpers shared by the page, the web worker and the tests.
(function (root) {
  "use strict";

  function sanitizeFlags(flags) {
    var out = "";
    String(flags || "").split("").forEach(function (f) {
      if ("dgimsuvy".indexOf(f) > -1 && out.indexOf(f) < 0) out += f;
    });
    return out;
  }

  // Must stay self-contained: its source is copied into the web worker.
  function runRegex(job) {
    var re;
    try { re = new RegExp(job.pattern, job.flags); } catch (e) { return { error: e.message }; }
    var matches = [], truncated = false;
    function push(m) {
      matches.push({ index: m.index, value: m[0], groups: Array.prototype.slice.call(m, 1), named: m.groups ? Object.assign({}, m.groups) : null });
    }
    if (job.text) {
      if (re.global) {
        var it = job.text.matchAll(re), step = it.next();
        while (!step.done) {
          if (matches.length >= 500) { truncated = true; break; }
          push(step.value); step = it.next();
        }
      } else {
        var one = re.exec(job.text);
        if (one) push(one);
      }
    }
    var single = new RegExp(job.pattern, job.flags.replace(/[gy]/g, ""));
    var tests = (job.examples || []).map(function (s) { return single.test(s); });
    return { matches: matches, truncated: truncated, tests: tests };
  }

  function toPythonPattern(pattern) {
    var s = String(pattern), out = "", inClass = false, warnings = [];
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === "\\") {
        var n = s[i + 1] || "", rest = s.slice(i);
        var named = !inClass && rest.match(/^\\k<([^>]+)>/);
        var code = rest.match(/^\\u\{([0-9a-fA-F]+)\}/);
        if (named) { out += "(?P=" + named[1] + ")"; i += named[0].length - 1; continue; }
        if (code) { out += "\\U" + ("0000000" + code[1]).slice(-8); i += code[0].length - 1; continue; }
        if (n === "p" || n === "P") warnings.push("\\p{…} Unicode sınıfları Python'un re modülünde yok; harfleri köşeli parantezle yaz ya da üçüncü taraf regex paketini kullan.");
        if (n === "c") warnings.push("\\cX kontrol karakteri yazımı Python'da desteklenmez.");
        out += n === "/" ? "/" : c + n; i++; continue;
      }
      if (c === "\n") { out += "\\n"; continue; }
      if (c === "\r") { out += "\\r"; continue; }
      if (inClass) { if (c === "]") inClass = false; out += c; continue; }
      if (c === "[") {
        if (s.substr(i, 3) === "[^]") { out += "[\\s\\S]"; i += 2; continue; }
        if (s[i + 1] === "]") { out += "(?!)"; i += 1; continue; }
        inClass = true; out += c;
        if (s[i + 1] === "^") { out += "^"; i++; }
        continue;
      }
      if (s.substr(i, 3) === "(?<" && s[i + 3] !== "=" && s[i + 3] !== "!") { out += "(?P<"; i += 2; continue; }
      out += c;
    }
    if (/\(\?<[=!][^)]*(?:[*+?]|\{\d*,\d*\})/.test(s)) warnings.push("Python'da geriye bakış (lookbehind) sabit uzunlukta olmalı; bu desen hata verebilir.");
    return { pattern: out, warnings: warnings };
  }

  function pythonLiteral(p) {
    if (p.indexOf("'") < 0) return "r'" + p + "'";
    if (p.indexOf('"') < 0) return 'r"' + p + '"';
    if (p[p.length - 1] !== '"' && p.indexOf('"""') < 0) return 'r"""' + p + '"""';
    return JSON.stringify(p);
  }

  function toPythonCode(pattern, flags, text) {
    var conv = toPythonPattern(pattern), opts = [];
    if (flags.indexOf("i") > -1) opts.push("re.IGNORECASE");
    if (flags.indexOf("m") > -1) opts.push("re.MULTILINE");
    if (flags.indexOf("s") > -1) opts.push("re.DOTALL");
    var lines = ["import re", ""];
    conv.warnings.forEach(function (w) { lines.push("# DİKKAT: " + w); });
    lines.push("pattern = re.compile(" + pythonLiteral(conv.pattern) + (opts.length ? ", " + opts.join(" | ") : "") + ")");
    lines.push("text = " + JSON.stringify(text), "");
    if (flags.indexOf("g") > -1) {
      lines.push("for match in pattern.finditer(text):", "    print(match.group(0), match.groups())");
    } else {
      lines.push("match = pattern." + (flags.indexOf("y") > -1 ? "match" : "search") + "(text)", "if match:", "    print(match.group(0), match.groups())");
    }
    return lines.join("\n");
  }

  function toJsCode(pattern, flags, text) {
    // .source escapes "/" and line breaks, so the literal is always valid.
    var lines = ["const regex = /" + new RegExp(pattern, flags).source + "/" + flags + ";", "const text = " + JSON.stringify(text) + ";", ""];
    if (flags.indexOf("g") > -1) {
      lines.push("for (const match of text.matchAll(regex)) {", "  console.log(match[0], match.slice(1));", "}");
    } else {
      lines.push("const match = regex.exec(text);", "if (match) console.log(match[0], match.slice(1));");
    }
    return lines.join("\n");
  }

  function flavorNotes(pattern, flags) {
    var p = String(pattern), notes = [];
    function add(cond, text) { if (cond) notes.push(text); }
    add(/\\[dDwWbBsS]/.test(p), "\\d, \\w, \\b JavaScript'te yalnızca ASCII'yi tanır (ş, ğ, ı harf sayılmaz). Python 3'te Unicode'dur. Aynı davranış için re.ASCII ekleyebilirsin; o zaman Türkçe harflerde büyük/küçük eşlemesi de kapanır.");
    add(/\(\?<(?![=!])/.test(p), "Adlandırılmış grup JavaScript'te (?<ad>…), Python'da (?P<ad>…) yazılır. Aşağıdaki Python kodunda dönüştürüldü.");
    add(/\\k</.test(p), "Ada göre geri başvuru JavaScript'te \\k<ad>, Python'da (?P=ad) olur.");
    add(/\(\?<[=!]/.test(p), "Lookbehind: JavaScript değişken uzunluğa izin verir, Python'un re modülü sabit uzunluk ister.");
    add(/\$/.test(p) && flags.indexOf("m") < 0, "$ işareti Python'da metnin sonundaki satır sonundan önce de eşleşir. Kesin son için Python'da \\Z kullan.");
    add(flags.indexOf("g") > -1, "Python'da g bayrağı yoktur; tüm eşleşmeler için finditer() veya findall() kullanılır.");
    add(flags.indexOf("i") > -1, "i bayrağı Türkçe I/ı ve İ/i eşlemesini doğru yapmayabilir; iki dil de Türkçe yerel ayarını dikkate almaz. Harfleri [iİ], [ıI] diye açıkça yazmak daha güvenlidir.");
    add(flags.indexOf("u") > -1 || flags.indexOf("v") > -1, "u/v bayrağının Python'da karşılığı gerekmez; str desenleri zaten Unicode'dur.");
    if (!notes.length) notes.push("Bu desen JavaScript ve Python'da büyük olasılıkla aynı şekilde çalışır. Yine de kendi verinle dene.");
    return notes;
  }

  function isValidTckn(value) {
    var v = String(value).replace(/\D/g, "");
    if (!/^[1-9]\d{10}$/.test(v)) return false;
    var d = v.split("").map(Number);
    var odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
    var sum = d.slice(0, 10).reduce(function (a, b) { return a + b; }, 0);
    return (((odd * 7 - even) % 10) + 10) % 10 === d[9] && sum % 10 === d[10];
  }

  function isValidIban(value) {
    var v = String(value).replace(/\s/g, "").toUpperCase();
    if (!/^TR\d{24}$/.test(v)) return false;
    var digits = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, function (c) { return c.charCodeAt(0) - 55; });
    var rem = 0;
    for (var i = 0; i < digits.length; i++) rem = (rem * 10 + Number(digits[i])) % 97;
    return rem === 1;
  }

  var api = { sanitizeFlags: sanitizeFlags, runRegex: runRegex, toPythonPattern: toPythonPattern, toPythonCode: toPythonCode, toJsCode: toJsCode, flavorNotes: flavorNotes, isValidTckn: isValidTckn, isValidIban: isValidIban };
  if (typeof module !== "undefined") module.exports = api; else root.RegexCore = api;
})(this);
