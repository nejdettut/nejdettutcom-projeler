(function () {
  "use strict";
  var Core = window.VeriCore, Lab = window.Lab;
  var $ = function (id) { return document.getElementById(id); };
  var MAX_BYTES = 5 * 1024 * 1024, SHOW_LIMIT = 300000, ROW_LIMIT = 500, COLUMN_LIMIT = 100;
  var PREFS_KEY = "lab:veri-donusturucu:prefs";
  var PREF_IDS = ["jsonStyle", "yamlIndent", "outDelimiter", "arrayMode", "decimalComma", "bom", "guardFormulas", "typeValues", "turkishDecimal", "nestKeys"];

  var SAMPLES = {
    json: JSON.stringify({ okul: "Atatürk Ortaokulu", ogrenciler: [
      { no: 101, ad: "Ayşe Yılmaz", sinif: "6/A", ortalama: 92.5, adres: { il: "Ankara", ilce: "Çankaya" }, kulupler: ["Robotik", "Satranç"] },
      { no: 102, ad: "Mehmet Öztürk", sinif: "6/B", ortalama: 78.25, adres: { il: "İzmir", ilce: "Karşıyaka" }, kulupler: ["Futbol"] },
      { no: 103, ad: "Zeynep Çelik", sinif: "6/A", ortalama: 85, adres: { il: "Ankara", ilce: "Etimesgut" }, kulupler: ["Resim", "Robotik"] },
      { no: 104, ad: "İbrahim Şahin", sinif: "6/C", ortalama: 66.75, adres: { il: "Eskişehir", ilce: "Tepebaşı" }, kulupler: ["Kodlama"] }
    ] }, null, 2),
    csv: "urun;kategori;fiyat;stok;satista\nKurşun Kalem;Kırtasiye;7,50;240;true\nÇizgili Defter;Kırtasiye;45,90;85;true\nSırt Çantası;Aksesuar;1.249,00;12;true\n\"Cetvel; 30 cm\";Kırtasiye;22,00;0;false",
    yaml: "# Ders programı\nogretmen: Elif Güneş\ndonem: 2. Dönem\ndersler:\n  - ad: Bilişim Teknolojileri\n    saat: 2\n    gunler: [Pazartesi, Çarşamba]\n  - ad: Teknoloji ve Tasarım\n    saat: 2\n    gunler: [Salı]\naktif: true",
    broken: "{\n  \"ad\": \"Ayşe\",\n  \"yas\": 12,\n  \"sinif\": \"6/A\",\n}"
  };

  var state = { fileName: "", format: "json", data: undefined, text: "", valid: false, output: "", table: null, view: [], sort: null, queryResult: "" };

  /* ---------- preferences (settings only, never the data) ---------- */
  function loadPrefs() {
    try {
      var prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      PREF_IDS.forEach(function (id) {
        if (!(id in prefs)) return;
        if ($(id).type === "checkbox") $(id).checked = !!prefs[id]; else $(id).value = prefs[id];
      });
    } catch (e) { /* storage unavailable */ }
  }
  function savePrefs() {
    try {
      var prefs = {};
      PREF_IDS.forEach(function (id) { prefs[id] = $(id).type === "checkbox" ? $(id).checked : $(id).value; });
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (e) { /* storage unavailable */ }
  }

  /* ---------- input ---------- */
  var gutterLines = 0;
  function updateGutter() {
    var n = $("input").value.split("\n").length;
    if (n !== gutterLines) {
      var shown = Math.min(n, 20000), s = "";
      for (var i = 1; i <= shown; i++) s += i + "\n";
      $("gutter").textContent = s + (n > shown ? "…" : "\n");
      gutterLines = n;
    }
    $("gutter").scrollTop = $("input").scrollTop;
  }

  var timer;
  function schedule() {
    updateGutter();
    clearTimeout(timer);
    timer = setTimeout(process, $("input").value.length > 200000 ? 700 : 250);
  }

  function setText(text, fileName, format) {
    $("input").value = text;
    state.fileName = fileName || "";
    $("inFormat").value = format || "auto";
    $("input").scrollTop = 0; $("input").scrollLeft = 0;
    state.sort = null; $("filter").value = ""; $("path").value = "";
    clearTimeout(timer);
    updateGutter();
    process();
  }

  function showStatus(html) { $("status").innerHTML = html; }

  function loadFile(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) { showStatus('<div class="alert err">Dosya 5 MB sınırını aşıyor. Daha küçük bir dosya seçin.</div>'); return; }
    file.arrayBuffer().then(function (buffer) {
      var bytes = new Uint8Array(buffer), text, note = "";
      if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder("utf-16le").decode(bytes);
      else {
        try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
        catch (e) { text = new TextDecoder("windows-1254").decode(bytes); note = "Dosya UTF-8 değildi; Türkçe (Windows-1254) olarak okundu."; }
      }
      if (text.indexOf("\u0000") >= 0) { showStatus('<div class="alert err">Bu bir metin dosyası değil (ör. .xlsx). Excel\'de “CSV olarak kaydet” deyip tekrar deneyin.</div>'); return; }
      setText(text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), file.name);
      if (note) $("status").insertAdjacentHTML("beforeend", '<div class="alert info">' + note + "</div>");
    }).catch(function () { showStatus('<div class="alert err">Dosya okunamadı.</div>'); });
  }

  /* ---------- parse and validate ---------- */
  function process() {
    var text = $("input").value.replace(/^\uFEFF/, "");
    var chosen = $("inFormat").value;
    var format = chosen === "auto" ? Core.detectFormat(text, state.fileName) : chosen;
    state.format = format; state.text = text; state.valid = false;
    Array.prototype.forEach.call(document.querySelectorAll(".csv-in"), function (el) { el.hidden = format !== "csv" || !text.trim(); });

    if (!text.trim()) { showStatus(""); showResults(false); return; }
    if (text.length > MAX_BYTES) { showStatus('<div class="alert err">Metin 5 MB sınırını aşıyor.</div>'); showResults(false); return; }

    var result;
    try {
      if (format === "json") result = Core.parseJSON(text);
      else if (format === "yaml") result = Core.parseYAML(text, window.jsyaml);
      else result = Core.parseCSV(text, { delimiter: $("inDelimiter").value, types: $("typeValues").checked, turkishDecimal: $("turkishDecimal").checked, nest: $("nestKeys").checked });
    } catch (e) { showError(e, format, text); showResults(false); return; }

    state.data = result.value; state.valid = true;
    var summary = describe(result.value);
    if (format === "csv") summary += " · ayırıcı: " + Core.DELIMITER_NAMES[result.delimiter];
    var html = '<div class="alert ok">✅ Geçerli <strong>' + format.toUpperCase() + "</strong>" + (chosen === "auto" ? " (otomatik tanındı)" : "") + " — " + Lab.esc(summary) + "</div>";
    if (result.warnings.length) html += '<div class="alert info"><strong>Dikkat:</strong><ul>' + result.warnings.map(function (w) { return "<li>" + Lab.esc(w) + "</li>"; }).join("") + "</ul></div>";
    showStatus(html);
    prepareResults();
  }

  function describe(v) {
    if (Array.isArray(v)) return v.length + " elemanlı liste";
    if (v !== null && typeof v === "object") return Object.keys(v).length + " alanlı nesne";
    return "tek değer";
  }

  function showError(e, format, text) {
    var html = '<div class="alert err"><strong>❌ Geçersiz ' + format.toUpperCase() + "</strong>";
    if (e.line) html += " — " + e.line + ". satır, " + e.column + ". sütun";
    var message = e instanceof RangeError ? "Veri işlenemeyecek kadar büyük ya da derin." : e.message;
    html += "<br>" + Lab.esc(message);
    if (e.line) {
      var line = text.split("\n")[e.line - 1] || "";
      var from = Math.max(0, e.column - 40);
      var excerpt = line.slice(from, from + 80).replace(/\t/g, " ");
      html += "<pre>" + Lab.esc(excerpt) + "\n" + " ".repeat(Math.max(0, e.column - 1 - from)) + "^</pre>" +
        '<button type="button" class="btn ghost small-btn" id="gotoError">Hataya git</button>';
    }
    showStatus(html + "</div>");
    var btn = $("gotoError");
    if (btn) btn.onclick = function () {
      var input = $("input");
      input.focus();
      input.setSelectionRange(e.pos, Math.min(e.pos + 1, input.value.length));
      input.scrollTop = Math.max(0, (e.line - 4) * 20);
      input.scrollLeft = Math.max(0, (e.column - 20) * 8);
    };
  }

  /* ---------- results ---------- */
  function showResults(show) {
    $("results").hidden = !show;
    $("emptyState").hidden = show;
    if (!show) { state.output = ""; $("output").value = ""; }
  }

  function prepareResults() {
    showResults(true);
    var data = state.data, select = $("source"), previous = select.value;
    var arrays = Array.isArray(data) ? [] : Core.findArrays(data);
    select.innerHTML = "";
    arrays.forEach(function (a, i) { select.add(new Option(a.label + " (" + a.length + " satır)", String(i))); });
    if (arrays.length) select.add(new Option("Tüm nesne (tek satır)", "root"));
    state.arrays = arrays;
    if (previous && Array.prototype.some.call(select.options, function (o) { return o.value === previous; })) select.value = previous;
    state.sort = null;
    renderPathHints();
    renderAll();
  }

  function tableSource() {
    var index = $("source").value;
    if (!state.arrays.length || index === "root" || index === "") return state.data;
    return state.arrays[Number(index)].path.reduce(function (o, k) { return o[k]; }, state.data);
  }

  function renderAll() {
    if (!state.valid) return;
    var tab = document.querySelector('[role="tab"][aria-selected="true"]').id.slice(4);
    var csv = $("outFormat").value === "csv";
    $("sourceRow").hidden = !(state.arrays.length && (tab === "table" || (tab === "convert" && csv)));
    if (tab === "convert") renderOutput();
    else if (tab === "table") buildTable();
    else runQuery();
  }

  function csvOptions() {
    return { delimiter: $("outDelimiter").value, arraysAsJson: $("arrayMode").value === "json", decimalComma: $("decimalComma").checked && $("outDelimiter").value === ";", guardFormulas: $("guardFormulas").checked };
  }

  function renderOutput() {
    var format = $("outFormat").value, note = "";
    ["json", "csv", "yaml"].forEach(function (f) {
      Array.prototype.forEach.call(document.querySelectorAll("." + f + "-out"), function (el) { el.hidden = f !== format; });
    });
    $("decimalComma").disabled = $("outDelimiter").value !== ";";
    try {
      if (format === "json") {
        var style = $("jsonStyle").value;
        var indent = style === "min" ? "" : style === "tab" ? "\t" : " ".repeat(Number(style));
        // JSON input is re-indented from the source text so no number or key changes.
        state.output = Core.formatJSON(state.format === "json" ? state.text : JSON.stringify(state.data), indent);
      } else if (format === "yaml") {
        if (!window.jsyaml) throw new Error("YAML kitaplığı yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.");
        state.output = window.jsyaml.dump(state.data, { indent: Number($("yamlIndent").value), lineWidth: -1, noRefs: true });
      } else {
        var source = tableSource(), options = csvOptions();
        state.output = Core.toCSV(source, options);
        if (!options.guardFormulas && Core.toTable(source, options).rows.some(function (r) { return Object.keys(r).some(function (k) { return Core.isFormula(r[k]); }); }))
          note = "Bazı hücreler =, +, - veya @ ile başlıyor; Excel bunları formül sayabilir. Kaynağa güvenmiyorsan “etkisizleştir” seçeneğini aç.";
      }
    } catch (e) {
      state.output = "";
      note = e.message;
    }
    $("outNote").innerHTML = note ? '<div class="alert info">' + Lab.esc(note) + "</div>" : "";
    var long = state.output.length > SHOW_LIMIT;
    $("output").value = long ? state.output.slice(0, SHOW_LIMIT) : state.output;
    $("outInfo").textContent = state.output.length.toLocaleString("tr-TR") + " karakter" + (long ? " (ekranda ilk bölümü gösteriliyor; indirilen dosya tamdır)" : "");
    ["downloadBtn", "copyBtn", "reuseBtn"].forEach(function (id) { $(id).disabled = !state.output; });
  }

  /* ---------- table ---------- */
  function buildTable() {
    try { state.table = Core.toTable(tableSource(), {}); }
    catch (e) { state.table = null; $("table").innerHTML = ""; $("tableInfo").textContent = e.message; return; }
    renderTable();
  }

  function compare(a, b) {
    var emptyA = a === undefined || a === null || a === "", emptyB = b === undefined || b === null || b === "";
    if (emptyA || emptyB) return emptyA - emptyB;
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a).localeCompare(String(b), "tr", { numeric: true, sensitivity: "base" });
  }

  function renderTable() {
    var t = state.table;
    if (!t) return;
    var needle = $("filter").value.trim().toLocaleLowerCase("tr-TR");
    var rows = needle ? t.rows.filter(function (r) {
      return t.columns.some(function (c) { return r[c] !== undefined && String(r[c]).toLocaleLowerCase("tr-TR").indexOf(needle) >= 0; });
    }) : t.rows.slice();
    var sort = state.sort;
    if (sort) rows.sort(function (a, b) {
      var x = a[sort.column], y = b[sort.column];
      var emptyX = x === undefined || x === null || x === "", emptyY = y === undefined || y === null || y === "";
      return (emptyX || emptyY) ? compare(x, y) : compare(x, y) * sort.direction;
    });
    state.view = rows;
    var columns = t.columns.slice(0, COLUMN_LIMIT);
    var head = "<thead><tr>" + columns.map(function (c, i) {
      var active = sort && sort.column === c;
      return '<th scope="col" aria-sort="' + (active ? (sort.direction > 0 ? "ascending" : "descending") : "none") + '"><button type="button" data-col="' + i + '">' + Lab.esc(c) + (active ? (sort.direction > 0 ? " ▲" : " ▼") : " ↕") + "</button></th>";
    }).join("") + "</tr></thead>";
    var body = "<tbody>" + rows.slice(0, ROW_LIMIT).map(function (r) {
      return "<tr>" + columns.map(function (c) {
        var v = Object.prototype.hasOwnProperty.call(r, c) ? r[c] : "";
        var s = v === null ? "null" : String(v);
        return "<td" + (typeof v === "number" ? ' class="num"' : "") + ' title="' + Lab.esc(s.slice(0, 500)) + '">' + Lab.esc(s.slice(0, 200)) + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody>";
    $("table").innerHTML = head + body;
    $("tableInfo").textContent = rows.length + " / " + t.rows.length + " satır, " + t.columns.length + " sütun" +
      (rows.length > ROW_LIMIT ? " · ilk " + ROW_LIMIT + " satır gösteriliyor" : "") +
      (t.columns.length > COLUMN_LIMIT ? " · ilk " + COLUMN_LIMIT + " sütun gösteriliyor" : "") +
      (!rows.length ? " · eşleşen satır yok" : "");
  }

  /* ---------- path query ---------- */
  function renderPathHints() {
    var data = state.data, hints = [];
    if (Array.isArray(data)) {
      hints = ["0", "length"];
      if (data[0] && typeof data[0] === "object") Object.keys(data[0]).slice(0, 3).forEach(function (k) { hints.push("*." + k); });
    } else if (data && typeof data === "object") {
      Object.keys(data).slice(0, 4).forEach(function (k) {
        hints.push(k);
        var v = data[k];
        if (Array.isArray(v) && v[0] && typeof v[0] === "object" && Object.keys(v[0]).length) hints.push(k + ".*." + (Object.keys(v[0])[1] || Object.keys(v[0])[0]));
      });
    }
    hints = hints.filter(function (h) { return h.split(".").every(function (p) { return p && !/[\[\]]/.test(p); }); });
    $("pathHints").innerHTML = hints.map(function (h) { return '<button type="button" class="chip">' + Lab.esc(h) + "</button>"; }).join("");
  }

  function runQuery() {
    $("queryError").innerHTML = ""; $("queryCount").textContent = "";
    try {
      var r = Core.queryPath(state.data, $("path").value);
      state.queryResult = JSON.stringify(r.value, null, 2);
      $("queryCount").textContent = $("path").value.indexOf("*") >= 0 ? "(" + r.count + " sonuç)" : "";
    } catch (e) {
      state.queryResult = "";
      $("queryError").innerHTML = '<div class="alert err">' + Lab.esc(e.message) + "</div>";
    }
    $("queryOutput").value = state.queryResult.slice(0, SHOW_LIMIT);
    $("queryCopy").disabled = $("queryDownload").disabled = !state.queryResult;
  }

  /* ---------- events ---------- */
  function baseName() { return (state.fileName.replace(/\.[^.]+$/, "") || "veri"); }

  function copyWithFeedback(button, text) {
    Lab.copy(text).then(function (ok) {
      var label = button.textContent;
      button.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
      button.disabled = true;
      setTimeout(function () { button.textContent = label; button.disabled = false; }, 1400);
    });
  }

  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  function selectTab(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !on;
    });
    renderAll();
  }
  tabs.forEach(function (tab, i) {
    tab.onclick = function () { selectTab(tab); };
    tab.onkeydown = function (e) {
      var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      var next = tabs[(i + step + tabs.length) % tabs.length];
      next.focus(); selectTab(next);
    };
  });

  $("input").addEventListener("input", function () {
    if (!$("input").value) state.fileName = "";
    schedule();
  });
  // Pasting over everything is new data: forget the previous file name and its extension hint.
  $("input").addEventListener("paste", function () {
    if (this.selectionStart === 0 && this.selectionEnd === this.value.length) state.fileName = "";
  });
  $("input").addEventListener("scroll", function () { $("gutter").scrollTop = $("input").scrollTop; });
  $("inFormat").onchange = function () { state.fileName = ""; process(); };
  ["inDelimiter", "typeValues", "turkishDecimal", "nestKeys"].forEach(function (id) { $(id).onchange = function () { savePrefs(); process(); }; });
  ["outFormat", "jsonStyle", "yamlIndent", "outDelimiter", "arrayMode", "decimalComma", "bom", "guardFormulas", "source"].forEach(function (id) {
    $(id).onchange = function () { savePrefs(); if (id === "source") state.sort = null; renderAll(); };
  });

  $("openFile").onclick = function () { $("fileInput").click(); };
  $("fileInput").onchange = function () { loadFile(this.files[0]); this.value = ""; };
  $("clearBtn").onclick = function () { setText(""); $("input").focus(); };

  Array.prototype.forEach.call(document.querySelectorAll("[data-sample]"), function (btn) {
    btn.onclick = function () {
      var kind = btn.getAttribute("data-sample");
      $("inDelimiter").value = "";
      if (kind === "csv") $("turkishDecimal").checked = true;
      setText(SAMPLES[kind]);
      $("outFormat").value = kind === "json" ? "csv" : "json";
      renderAll();
    };
  });

  var zone = $("dropZone");
  function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, "Files") >= 0; }
  // Dropping a file outside the card must not navigate away from the page.
  window.addEventListener("dragover", function (e) { if (hasFiles(e)) { e.preventDefault(); zone.classList.add("drag"); } });
  window.addEventListener("dragleave", function (e) { if (!e.relatedTarget) zone.classList.remove("drag"); });
  window.addEventListener("drop", function (e) {
    zone.classList.remove("drag");
    if (!hasFiles(e)) return;
    e.preventDefault();
    loadFile(e.dataTransfer.files[0]);
  });

  $("downloadBtn").onclick = function () {
    var format = $("outFormat").value;
    var types = { json: "application/json", csv: "text/csv", yaml: "application/yaml" };
    var prefix = format === "csv" && $("bom").checked ? "\uFEFF" : "";
    Lab.download(baseName() + "." + format, prefix + state.output, types[format] + ";charset=utf-8");
  };
  $("copyBtn").onclick = function () { copyWithFeedback(this, state.output); };
  $("reuseBtn").onclick = function () {
    var format = $("outFormat").value;
    var delimiter = $("outDelimiter").value, comma = $("decimalComma").checked;
    if (format === "csv") { $("inDelimiter").value = delimiter; $("turkishDecimal").checked = delimiter === ";" && comma; }
    setText(state.output.replace(/\r\n/g, "\n"), "", format);
    $("input").focus();
  };

  $("filter").oninput = renderTable;
  $("table").onclick = function (e) {
    var btn = e.target.closest("button[data-col]");
    if (!btn) return;
    var index = Number(btn.getAttribute("data-col")), column = state.table.columns[index];
    state.sort = { column: column, direction: state.sort && state.sort.column === column ? -state.sort.direction : 1 };
    renderTable();
    var again = $("table").querySelector('button[data-col="' + index + '"]');
    if (again) again.focus();
  };
  $("exportView").onclick = function () {
    if (!state.table) return;
    var columns = state.table.columns;
    var rows = state.view.map(function (r) {
      var full = {};
      columns.forEach(function (c) { full[c] = r[c] === undefined ? "" : r[c]; });
      return full;
    });
    if (!rows.length) return;
    var options = csvOptions();
    Lab.download(baseName() + "-tablo.csv", ($("bom").checked ? "\uFEFF" : "") + Core.toCSV(rows, options), "text/csv;charset=utf-8");
  };

  $("path").oninput = runQuery;
  $("pathHints").onclick = function (e) {
    if (e.target.tagName !== "BUTTON") return;
    $("path").value = e.target.textContent;
    runQuery();
  };
  $("queryCopy").onclick = function () { copyWithFeedback(this, state.queryResult); };
  $("queryDownload").onclick = function () { Lab.download(baseName() + "-sorgu.json", state.queryResult, "application/json;charset=utf-8"); };

  loadPrefs();
  updateGutter();
})();
