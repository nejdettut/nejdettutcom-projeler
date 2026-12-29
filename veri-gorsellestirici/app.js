(function () {
  "use strict";
  var L = window.VizLogic;
  var $ = function (id) { return document.getElementById(id); };
  var esc = window.Lab.esc;
  var MAX_BYTES = 5 * 1024 * 1024;
  var TIMEOUT_MS = 30000;
  var STORE = "lab:veri-gorsellestirici:";

  var worker = null;
  var pending = {};
  var nextId = 1;
  var engineReady = false;
  var dataset = null;   // {filename, text, loadCode, sample}
  var analysis = null;
  var lastChart = null; // {code, image}
  var busy = false;
  var previousNumericOnly = false;
  var dfInvalid = false;

  function save(key, value) { try { localStorage.setItem(STORE + key, value); } catch (e) { /* kapalı olabilir */ } }
  function read(key) { try { return localStorage.getItem(STORE + key); } catch (e) { return null; } }
  function alertBox(el, message) { el.innerHTML = message ? '<div class="alert err">' + esc(message) + "</div>" : ""; }

  /* ---------- Python motoru ---------- */
  function setProgress(percent, message) {
    $("engineBar").value = percent;
    $("enginePct").textContent = "%" + percent;
    $("engineText").textContent = message;
    $("engine").classList.toggle("done", percent === 100);
  }

  function send(message) {
    return new Promise(function (resolve, reject) {
      message.id = nextId++;
      pending[message.id] = { resolve: resolve, reject: reject };
      worker.postMessage(message);
    });
  }

  function killWorker(reason) {
    if (worker) worker.terminate();
    worker = null;
    engineReady = false;
    var waiting = pending;
    pending = {};
    Object.keys(waiting).forEach(function (id) { waiting[id].reject(new Error(reason)); });
  }

  function engineFailed() {
    killWorker("Python yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.");
    $("engine").classList.remove("done");
    $("engineText").textContent = "Python yüklenemedi";
    $("engineHint").textContent = "İnternet bağlantını ve cdn.jsdelivr.net erişimini (okul/iş ağı engelleyebilir) kontrol et.";
    $("retry").hidden = false;
  }

  function startEngine() {
    $("retry").hidden = true;
    setProgress(0, "Python hazırlanıyor…");
    worker = new Worker("/veri-gorsellestirici/worker.js");
    worker.onmessage = function (event) {
      var msg = event.data;
      if (msg.type === "progress") return setProgress(msg.percent, msg.message);
      var job = pending[msg.id];
      if (!job) return;
      delete pending[msg.id];
      if (msg.type === "failure") {
        job.reject(new Error(msg.message));
        if (!engineReady || msg.fatal) engineFailed();
      } else job.resolve(msg.result);
    };
    worker.onerror = engineFailed;
    return send({ type: "init" }).then(function () { engineReady = true; }, function () { /* engineFailed gösterdi */ });
  }

  /** Python'da bir iş çalıştırır; 30 saniyeyi geçerse motoru yeniden başlatır. */
  async function execute(message) {
    if (!worker) startEngine();
    if (!engineReady) {
      await send({ type: "init" });
      engineReady = true;
    }
    var timer = setTimeout(function () { restart("Kod 30 saniyeden uzun sürdü ve durduruldu. Sonsuz döngü olabilir."); }, TIMEOUT_MS);
    try { return await send(message); }
    finally { clearTimeout(timer); }
  }

  function restart(reason) {
    killWorker(reason);
    startEngine().then(function () {
      if (dataset && worker) send({ type: "load", filename: dataset.filename, text: dataset.text, code: dataset.loadCode }).catch(function () {});
    });
  }

  /** Aynı anda tek iş: düğmeleri kilitler. */
  async function guarded(button, errorBox, task) {
    if (busy) return;
    busy = true;
    ["draw", "run", "reload", "exportCsv"].forEach(function (id) { $(id).disabled = true; });
    try { await window.Lab.busy(button, task, errorBox); }
    finally {
      busy = false;
      ["draw", "run", "reload", "exportCsv"].forEach(function (id) { $(id).disabled = false; });
    }
  }

  /* ---------- Veri yükleme ---------- */
  function markSample(id) {
    Array.prototype.forEach.call($("samples").children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.id === id)); });
  }

  async function loadData(filename, text, sample) {
    if (busy) return;
    alertBox($("dataError"), "");
    busy = true;
    $("dataError").innerHTML = '<div class="alert info">Veri okunuyor…' + (engineReady ? "" : " Python yüklenince otomatik açılacak.") + "</div>";
    try {
      var clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
      if (!clean.trim()) throw new Error("Dosya boş görünüyor.");
      var candidate = { filename: filename, text: clean, loadCode: L.buildLoadCode(filename, L.detectFormat(clean)), sample: sample || null };
      var result = await execute({ type: "load", filename: candidate.filename, text: candidate.text, code: candidate.loadCode });
      if (result.error) throw new Error("Dosya okunamadı. " + result.error);
      if (!result.analysis || !result.analysis.columns.length || !result.analysis.rows) throw new Error("Dosyada başlık satırı ve en az bir veri satırı olmalı.");
      dataset = candidate;
      markSample(sample ? sample.id : null);
      $("dataError").innerHTML = "";
      $("loadCode").textContent = dataset.loadCode + "\n\nprint(df.head(10))\nprint(df.dtypes)\nprint(df.isna().sum())\nprint(df.describe())";
      $("workspace").hidden = false;
      $("output").innerHTML = "";
      clearChart();
      showAnalysis(result.analysis);
      applyPreset(sample && sample.chart);
      await drawChart();
      $("workspace").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      alertBox($("dataError"), e.message);
      // Başarısız yükleme Python'daki df'i silmiş olabilir; önceki veriyi geri getir.
      if (dataset && worker) send({ type: "load", filename: dataset.filename, text: dataset.text, code: dataset.loadCode }).catch(function () {});
    } finally {
      busy = false;
    }
  }

  async function readFile(file) {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) return alertBox($("dataError"), "Excel dosyası doğrudan okunamıyor. Excel'de Dosya → Farklı Kaydet → CSV UTF-8 seçip oluşan .csv dosyasını yükle.");
    if (file.size > MAX_BYTES) return alertBox($("dataError"), "Dosya 5 MB'tan büyük. Daha küçük bir dosya seç.");
    var bytes = await file.arrayBuffer();
    var text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch (e) { text = new TextDecoder("windows-1254").decode(bytes); } // Türkçe Excel'in eski CSV'si
    if (text.indexOf("\u0000") !== -1) return alertBox($("dataError"), "Bu bir metin (CSV) dosyası değil.");
    await loadData(L.safeFileName(file.name), text);
  }

  /* ---------- Tablolar ---------- */
  function table(headers, rows) {
    return "<table><thead><tr>" + headers.map(function (h) { return '<th scope="col">' + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (row) {
        return "<tr>" + row.map(function (v) {
          if (v === null) return '<td class="empty">boş</td>';
          return typeof v === "number" ? '<td class="num">' + v.toLocaleString("tr-TR", { maximumFractionDigits: 4, useGrouping: false }) + "</td>" : "<td>" + esc(v) + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</tbody></table>";
  }

  function showAnalysis(a) {
    analysis = a;
    dfInvalid = false;
    var missing = a.columns.reduce(function (n, c) { return n + c.missing; }, 0);
    $("summary").innerHTML = ["<b>" + a.rows + "</b> satır", "<b>" + a.columns.length + "</b> sütun", "<b>" + missing + "</b> eksik değer"]
      .map(function (t) { return '<span class="pill">' + t + "</span>"; }).join("");
    var names = a.columns.map(function (c) { return c.name; });
    $("head").innerHTML = table(names, a.head);
    $("types").innerHTML = table(["Sütun", "Tür", "dtype", "Eksik", "Eksik %", "Farklı değer"], a.columns.map(function (c) {
      return [c.name, c.label, c.dtype, c.missing, a.rows ? "%" + Math.round((c.missing / a.rows) * 100) : "%0", c.unique];
    }));
    $("describe").innerHTML = a.describe
      ? table([""].concat(a.describe.columns), a.describe.rows.map(function (r, i) { return [a.describe.index[i]].concat(r); }))
      : "";
    fillColumns();
  }

  /* ---------- Grafik ---------- */
  function column(literal) {
    return analysis.columns.filter(function (c) { return c.literal === literal; })[0];
  }

  function options(list) {
    return list.map(function (c) { return '<option value="' + esc(c.literal) + '">' + esc(c.name) + "</option>"; }).join("");
  }

  function fillColumns() {
    var kind = $("kind").value;
    var x = $("xcol").value, y = $("ycol").value;
    var numeric = analysis.columns.filter(function (c) { return c.numeric; });
    var xList = kind === "hist" || kind === "scatter" ? numeric : analysis.columns;
    $("xcol").innerHTML = options(xList);
    $("ycol").innerHTML = options(numeric);
    var grouped = kind !== "hist" && kind !== "scatter";
    var current = column(x);
    var label = analysis.columns.filter(function (c) { return !c.numeric; })[0];
    // Gruplu grafiklerde X için metin sütunu daha anlamlıdır (dağılım/histogramdan dönüşte).
    if (grouped && label && (!current || (current.numeric && previousNumericOnly))) x = label.literal;
    previousNumericOnly = !grouped;
    if (xList.some(function (c) { return c.literal === x; })) $("xcol").value = x;
    var others = numeric.filter(function (c) { return c.literal !== $("xcol").value; });
    if (y !== $("xcol").value && numeric.some(function (c) { return c.literal === y; })) $("ycol").value = y;
    else if (others.length) $("ycol").value = others[0].literal;
    toggleFields();
  }

  function toggleFields() {
    var kind = $("kind").value;
    var grouped = kind === "line" || kind === "bar" || kind === "pie";
    var counting = grouped && $("agg").value === "count";
    $("yField").hidden = kind === "hist" || counting;
    $("aggField").hidden = !grouped;
    $("binsField").hidden = kind !== "hist";
    $("color").parentElement.hidden = kind === "pie";
    $("xlabel").textContent = kind === "hist" ? "Sayısal sütun" : kind === "pie" ? "Dilimler" : "X ekseni";
    $("chartHint").textContent = {
      line: "Çizgi grafik, zaman içindeki değişimi göstermek için uygundur.",
      bar: "Sütun grafik, grupları karşılaştırmak için uygundur.",
      hist: "Histogram, bir sayısal sütundaki değerlerin nasıl dağıldığını gösterir.",
      scatter: "Dağılım grafiği, iki sayısal sütun arasındaki ilişkiyi gösterir.",
      pie: "Pasta grafik, bir bütünün paylarını gösterir; az sayıda dilimle en iyi sonucu verir."
    }[kind];
  }

  /** Aynı değer tekrar ediyorsa satırları birleştirmek gerekir. */
  function suggestAggregation() {
    var c = column($("xcol").value);
    if (c) $("agg").value = c.unique < analysis.rows - c.missing ? (c.numeric ? "count" : "mean") : "none";
    toggleFields();
  }

  function pick(select, name) {
    var c = analysis.columns.filter(function (col) { return col.name === name; })[0];
    if (c) $(select).value = c.literal;
  }

  function applyPreset(preset) {
    $("title").value = "";
    $("xcol").innerHTML = "";
    $("ycol").innerHTML = "";
    if (preset) {
      $("kind").value = preset.kind;
      fillColumns();
      pick("xcol", preset.x);
      pick("ycol", preset.y);
      $("agg").value = preset.agg;
      toggleFields();
      return;
    }
    var hasText = analysis.columns.some(function (c) { return !c.numeric; });
    $("kind").value = hasText ? "bar" : "line";
    fillColumns();
    var text = analysis.columns.filter(function (c) { return !c.numeric && c.unique <= 40; })[0];
    if (text) $("xcol").value = text.literal;
    var value = analysis.columns.filter(function (c) { return c.numeric && c.literal !== $("xcol").value; })[0];
    if (value) $("ycol").value = value.literal;
    suggestAggregation();
    if (!value) { $("agg").value = "count"; toggleFields(); }
  }

  function clearChart() {
    lastChart = null;
    $("chart").hidden = true;
    $("chartTools").hidden = true;
    $("chartActions").hidden = false;
    alertBox($("chartError"), "");
  }

  async function drawChart() {
    clearChart();
    var kind = $("kind").value;
    var x = column($("xcol").value);
    var y = column($("ycol").value);
    var agg = $("agg").value;
    var needsY = kind === "scatter" || (kind !== "hist" && agg !== "count");
    if (dfInvalid) return alertBox($("chartError"), "df artık bir tablo değil. 2. adımdaki “Veriyi sıfırla” düğmesine bas.");
    if (!x) return alertBox($("chartError"), "Bu grafik için sayısal bir sütun gerekiyor. Başka bir grafik türü seç.");
    if (needsY && !y) return alertBox($("chartError"), "Sayısal sütun bulunamadı. Sütun veya pasta grafikte “Adet say” seçebilirsin.");
    var code = L.buildChartCode({ kind: kind, x: x, y: y, agg: agg, bins: $("bins").value, color: $("color").value, title: $("title").value.trim() });
    var result = await execute({ type: "run", code: code });
    $("chartCode").textContent = code;
    if (result.error || !result.images.length) {
      $("chartTools").hidden = false;
      $("chartActions").hidden = true;
      var hint = /non negative/i.test(result.error || "") ? " Pasta grafikte değerler negatif olamaz." : agg === "none" ? " “Birleştirme” seçmeyi dene." : " Sütun seçimini kontrol et.";
      return alertBox($("chartError"), "Grafik çizilemedi." + hint + (result.error ? " (" + result.error + ")" : ""));
    }
    lastChart = { code: code, image: "data:image/png;base64," + result.images[0] };
    $("chartImg").src = lastChart.image;
    $("chartImg").alt = $("kind").selectedOptions[0].text + " grafik: " + x.name + (needsY ? " ve " + y.name : "");
    $("chart").hidden = false;
    $("chartTools").hidden = false;
  }

  /* ---------- Kod editörü ---------- */
  var SNIPPETS = [
    ["İlk satırlar", "df.head()"],
    ["Eksik değerler", "df.isna().sum()"],
    ["Sıralama", "sayisal = df.select_dtypes(\"number\").columns\ndf.sort_values(sayisal[-1], ascending=False).head(10)"],
    ["Korelasyon", "df.corr(numeric_only=True).round(2)"],
    ["Eksikleri doldur", "df = df.fillna(df.mean(numeric_only=True))\nprint(df.isna().sum())"],
    ["Grup ortalaması", "metin = df.select_dtypes(exclude=\"number\").columns\ndf.groupby(metin[-1]).mean(numeric_only=True).round(2)"],
    ["Kutu grafiği", "df.select_dtypes(\"number\").plot(kind=\"box\", figsize=(9, 5))\nplt.show()"]
  ];

  async function runCode() {
    var code = $("editor").value;
    var out = $("output");
    if (!code.trim()) return alertBox(out, "Önce bir kod yaz ya da yukarıdaki örneklerden birini seç.");
    $("stop").hidden = false;
    try {
      var result = await execute({ type: "run", code: code });
      var html = "";
      if (result.stdout) html += "<pre>" + esc(result.stdout) + "</pre>";
      if (result.error) html += '<div class="alert err">' + esc(result.error) + "</div>";
      result.images.forEach(function (image, i) { html += '<img alt="Kodun çizdiği grafik ' + (i + 1) + '" src="data:image/png;base64,' + image + '">'; });
      out.innerHTML = html || '<div class="alert info">Kod çalıştı, ekrana yazılacak bir çıktı yok. Sonucu görmek için print() kullan.</div>';
      dfInvalid = !result.analysis;
      if (result.analysis && result.analysis.columns.length) showAnalysis(result.analysis);
    } finally {
      $("stop").hidden = true;
    }
  }

  /* ---------- Olaylar ---------- */
  window.SAMPLES.forEach(function (s) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "sample";
    b.dataset.id = s.id;
    b.setAttribute("aria-pressed", "false");
    b.innerHTML = "<b>" + s.emoji + " " + esc(s.title) + "</b><span>" + esc(s.info) + "</span>";
    b.addEventListener("click", function () { loadData(s.filename, s.text, s); });
    $("samples").appendChild(b);
  });

  SNIPPETS.forEach(function (s) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = s[0];
    b.addEventListener("click", function () { $("editor").value = s[1]; save("code", s[1]); $("editor").focus(); });
    $("snippets").appendChild(b);
  });

  $("editor").value = read("code") || "# Örnek: her sütunun veri türü\ndf.dtypes";
  $("editor").addEventListener("input", function () { save("code", this.value); });
  $("editor").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("run").click(); }
  });

  $("file").addEventListener("change", function () { readFile(this.files[0]); this.value = ""; });
  ["dragover", "dragleave", "drop"].forEach(function (type) {
    $("drop").addEventListener(type, function (e) {
      e.preventDefault();
      this.classList.toggle("over", type === "dragover");
      if (type === "drop") readFile(e.dataTransfer.files[0]);
    });
  });

  $("kind").addEventListener("change", function () { fillColumns(); suggestAggregation(); });
  $("xcol").addEventListener("change", suggestAggregation);
  $("agg").addEventListener("change", toggleFields);
  $("chartForm").addEventListener("submit", function (e) {
    e.preventDefault();
    guarded($("draw"), $("chartError"), drawChart);
  });
  $("run").addEventListener("click", function () { guarded($("run"), $("output"), runCode); });
  $("stop").addEventListener("click", function () { restart("Kod durduruldu. Python yeniden başlatılıyor; veri baştan yüklenecek."); });
  $("reload").addEventListener("click", function () {
    guarded($("reload"), $("dataError"), async function () {
      var result = await execute({ type: "load", filename: dataset.filename, text: dataset.text, code: dataset.loadCode });
      showAnalysis(result.analysis);
      $("output").innerHTML = "";
      await drawChart();
    });
  });
  $("retry").addEventListener("click", startEngine);

  $("exportCsv").addEventListener("click", function () {
    guarded($("exportCsv"), $("dataError"), async function () {
      var result = await execute({ type: "export" });
      window.Lab.download(dataset.filename.replace(/\.csv$/, "") + "_duzenlenmis.csv", "\uFEFF" + result.csv, "text/csv;charset=utf-8");
    });
  });
  $("exportStats").addEventListener("click", function () {
    var d = analysis && analysis.describe;
    if (!d) return;
    var cell = function (v) { return v === null ? "" : '"' + String(v).replace(/"/g, '""') + '"'; };
    var rows = [[""].concat(d.columns)].concat(d.rows.map(function (r, i) { return [d.index[i]].concat(r); }));
    window.Lab.download("ozet_istatistik.csv", "\uFEFF" + rows.map(function (r) { return r.map(cell).join(","); }).join("\n"), "text/csv;charset=utf-8");
  });

  function fullScript() { return dataset.loadCode + "\n\n" + lastChart.code + "\n"; }
  $("savePng").addEventListener("click", function () {
    if (!lastChart) return;
    var a = document.createElement("a");
    a.href = lastChart.image;
    a.download = "grafik.png";
    a.click();
  });
  $("copyCode").addEventListener("click", async function () {
    var button = this;
    var ok = await window.Lab.copy(dataset.loadCode + "\n\n" + $("chartCode").textContent);
    button.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
    setTimeout(function () { button.textContent = "Kodu kopyala"; }, 1800);
  });
  $("savePy").addEventListener("click", function () { if (lastChart) window.Lab.download("grafik.py", fullScript()); });
  $("toEditor").addEventListener("click", function () {
    $("editor").value = $("chartCode").textContent;
    save("code", $("editor").value);
    $("editor").scrollIntoView({ behavior: "smooth", block: "center" });
    $("editor").focus({ preventScroll: true });
  });

  startEngine();
})();
