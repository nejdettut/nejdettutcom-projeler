(function () {
  "use strict";
  var Core = window.RegexCore, LIBRARY = window.RegexLibrary;
  var SLUG = "regex-asistani", STATE_KEY = "lab:regex-asistani:state", SAVED_KEY = "lab:regex-asistani:saved";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return window.Lab.esc(s); };
  var patternInput = $("patternInput"), flagsInput = $("flagsInput"), textInput = $("textInput");

  var lang = "js";
  var explanation = null; // { title, pattern, flags, summary, warning, parts, match, nomatch }
  var libraryCheck = null; // { pattern, type }: extra checksum column for TCKN / IBAN
  var lastResult = null, runId = 0, timer = null, worker = null, workerTimeout = null, workerUrl = null;

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (e) { return fallback; }
  }
  function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage disabled */ } }

  /* ---------- matching (in a worker, so catastrophic backtracking cannot freeze the page) ---------- */
  function stopWorker() {
    if (worker) worker.terminate();
    worker = null;
    clearTimeout(workerTimeout);
  }

  function execute(job, done) {
    stopWorker();
    try {
      if (!workerUrl) {
        workerUrl = URL.createObjectURL(new Blob(["onmessage=function(e){postMessage((" + Core.runRegex.toString() + ")(e.data))}"], { type: "text/javascript" }));
      }
      worker = new Worker(workerUrl);
    } catch (e) {
      done(Core.runRegex(job));
      return;
    }
    worker.onmessage = function (e) { stopWorker(); done(e.data); };
    worker.onerror = function () { stopWorker(); done({ error: "Test çalıştırılamadı." }); };
    workerTimeout = setTimeout(function () {
      stopWorker();
      done({ error: "Desen 2 saniyede bitmedi (aşırı geri izleme). İç içe tekrarları, örneğin (a+)+ gibi yapıları sadeleştir." });
    }, 2000);
    worker.postMessage(job);
  }

  function schedule() {
    clearTimeout(timer);
    stopWorker();
    runId++;
    timer = setTimeout(run, 180);
  }

  function run() {
    var id = ++runId, pattern = patternInput.value, flags = flagsInput.value, text = textInput.value;
    store(STATE_KEY, { pattern: pattern, flags: flags, text: text });
    syncFlagBoxes();
    var examples = explanation && explanation.pattern === pattern && explanation.flags === flags
      ? explanation.match.concat(explanation.nomatch) : [];
    if (!pattern) {
      lastResult = null;
      showStatus("Bir desen yaz, üret ya da hazır desenlerden seç.", false);
      $("highlightBox").textContent = ""; $("groupTable").innerHTML = "";
      renderCode();
      return;
    }
    execute({ pattern: pattern, flags: flags, text: text, examples: examples }, function (result) {
      if (id !== runId) return;
      lastResult = result;
      renderMatches(result, text, flags);
      renderCode();
      if (examples.length) renderExamples(result.tests);
    });
  }

  function showStatus(message, isError) {
    var el = $("testStatus");
    el.textContent = message;
    el.className = "status" + (isError ? " err" : "");
  }

  function renderMatches(result, text, flags) {
    var box = $("highlightBox"), table = $("groupTable");
    if (result.error) {
      showStatus("Hata: " + result.error, true);
      box.textContent = ""; table.innerHTML = "";
      return;
    }
    var matches = result.matches;
    if (!text) showStatus("Desen geçerli. Sınamak için test metni yaz.", false);
    else if (!matches.length) showStatus("Eşleşme yok.", false);
    else showStatus(matches.length + " eşleşme" + (result.truncated ? " (ilk 500 gösteriliyor)" : "") + (flags.indexOf("g") < 0 ? " · yalnızca ilki; tümü için g bayrağını aç" : ""), false);

    var html = "", last = 0;
    matches.forEach(function (m, i) {
      var cls = i % 2 ? "alt" : "";
      html += esc(text.slice(last, m.index));
      html += m.value ? '<mark class="' + cls + '">' + esc(m.value) + "</mark>" : '<mark class="empty" title="Boş eşleşme"></mark>';
      last = m.index + m.value.length;
    });
    box.innerHTML = matches.length ? html + esc(text.slice(last)) : esc(text);

    if (!matches.length) { table.innerHTML = ""; return; }
    var names = matches[0].named ? Object.keys(matches[0].named) : [];
    var groupCount = matches[0].groups.length;
    var check = libraryCheck && libraryCheck.pattern === patternInput.value ? libraryCheck.type : null;
    var head = "<tr><th>#</th><th>Konum</th><th>Eşleşme</th>";
    for (var g = 0; g < groupCount; g++) head += "<th>Grup " + (g + 1) + "</th>";
    names.forEach(function (n) { head += "<th>«" + esc(n) + "»</th>"; });
    if (check) head += "<th>Sağlama</th>";
    var cell = function (v) { return "<td>" + (v === undefined || v === null ? '<span class="muted">—</span>' : esc(v)) + "</td>"; };
    var rows = matches.slice(0, 100).map(function (m, i) {
      var row = "<tr><td>" + (i + 1) + "</td><td>" + m.index + "</td>" + cell(m.value) + m.groups.map(cell).join("");
      names.forEach(function (n) { row += cell(m.named[n]); });
      if (check) {
        var ok = check === "tckn" ? Core.isValidTckn(m.value) : Core.isValidIban(m.value);
        row += '<td class="' + (ok ? "good" : "bad") + '">' + (ok ? "✓ geçerli" : "✗ geçersiz") + "</td>";
      }
      return row + "</tr>";
    }).join("");
    table.innerHTML = "<table><thead>" + head + "</tr></thead><tbody>" + rows + "</tbody></table>" +
      (matches.length > 100 ? '<p class="small muted">Tabloda ilk 100 eşleşme var.</p>' : "");
  }

  function renderCode() {
    var pattern = patternInput.value, flags = flagsInput.value, sample = textInput.value.slice(0, 500);
    var valid = pattern && lastResult && !lastResult.error;
    var code = "// Geçerli bir desen girince kod burada görünür.";
    if (valid) {
      try { code = lang === "js" ? Core.toJsCode(pattern, flags, sample) : Core.toPythonCode(pattern, flags, sample); }
      catch (e) { valid = false; }
    }
    $("codeBox").textContent = code;
    $("copyCodeBtn").disabled = !valid;
    $("flavorList").innerHTML = valid
      ? Core.flavorNotes(pattern, flags).map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("")
      : '<li class="muted">Desene özel notlar burada listelenir.</li>';
  }

  /* ---------- explanation ---------- */
  function renderExplanation() {
    var card = $("explanationCard");
    card.hidden = !explanation;
    if (!explanation) return;
    $("explanationTitle").textContent = explanation.title;
    $("explanationSummary").textContent = explanation.summary;
    $("explanationWarning").innerHTML = explanation.warning ? '<div class="alert info">' + esc(explanation.warning) + "</div>" : "";
    $("partsList").innerHTML = explanation.parts.map(function (p) {
      return "<li><code>" + esc(p.token) + "</code><span>" + esc(p.aciklama) + "</span></li>";
    }).join("");
    renderExamples([]);
  }

  // Examples are verified locally: the label shows what the pattern really does.
  function renderExamples(tests) {
    if (!explanation) return;
    var offset = explanation.match.length;
    function column(title, items, expected, start) {
      if (!items.length) return "";
      return "<div><h3>" + title + '</h3><ul class="examples">' + items.map(function (s, i) {
        var actual = tests[start + i];
        var badge = actual === undefined ? "" : actual === expected
          ? '<span class="good">✓ doğrulandı</span>'
          : '<span class="bad">✗ ' + (actual ? "eşleşiyor!" : "eşleşmiyor!") + "</span>";
        return "<li><code>" + esc(s) + "</code>" + badge + "</li>";
      }).join("") + "</ul></div>";
    }
    $("examplesBox").innerHTML = column("Eşleşmeli", explanation.match, true, 0) + column("Eşleşmemeli", explanation.nomatch, false, offset);
  }

  function clearExplanation() { explanation = null; libraryCheck = null; renderExplanation(); }

  function strings(list, max) {
    return (Array.isArray(list) ? list : []).filter(function (x) { return typeof x === "string"; }).slice(0, max);
  }

  function setExplanation(data) {
    explanation = {
      title: data.title,
      pattern: data.pattern,
      flags: data.flags,
      summary: String(data.ozet || ""),
      warning: String(data.uyari || ""),
      parts: (Array.isArray(data.parts) ? data.parts : []).filter(Boolean).slice(0, 60).map(function (p) {
        return { token: String(p.token || ""), aciklama: String(p.aciklama || "") };
      }),
      match: strings(data.match, 8),
      nomatch: strings(data.nomatch, 8)
    };
    renderExplanation();
  }

  function setTester(pattern, flags, text) {
    patternInput.value = pattern;
    flagsInput.value = flags;
    if (typeof text === "string") textInput.value = text;
    $("explainInput").value = pattern ? "/" + pattern + "/" + flags : "";
    lastResult = null;
    schedule();
  }

  /* Accepts both "abc" and "/abc/gi". */
  function parseLiteral(raw) {
    var m = raw.trim().match(/^\/([\s\S]+)\/([dgimsuvy]*)$/);
    return m ? { pattern: m[1], flags: m[2] } : { pattern: raw, flags: null };
  }

  /* ---------- AI actions ---------- */
  function generate() {
    var desc = $("descInput").value.trim();
    if (desc.length < 3) { showError("Önce neyi eşleştirmek istediğini birkaç sözcükle yaz."); return; }
    clearExplanation();
    window.Lab.busy($("generateBtn"), async function () {
      var data = await window.Lab.aiJSON(SLUG, "MOD: URET\nTarif: " + desc);
      if (data.hata) throw new Error(data.hata);
      if (typeof data.pattern !== "string" || !data.pattern) throw new Error("Yapay zekâ bir desen döndürmedi. Tarifi biraz daha ayrıntılı yazıp tekrar dene.");
      var literal = parseLiteral(data.pattern);
      var flags = Core.sanitizeFlags(literal.flags === null ? data.flags : literal.flags);
      setExplanation(Object.assign({}, data, { title: "Üretilen desen", pattern: literal.pattern, flags: flags }));
      var lines = explanation.match.concat(explanation.nomatch).join("\n");
      setTester(literal.pattern, flags, textInput.value.trim() ? undefined : lines);
      $("explanationCard").scrollIntoView({ behavior: "smooth", block: "start" });
    }, $("errBox"));
  }

  function explain() {
    var raw = $("explainInput").value;
    if (!raw.trim()) { showError("Açıklanacak deseni yaz ya da yapıştır."); return; }
    var literal = parseLiteral(raw);
    var flags = Core.sanitizeFlags(literal.flags === null ? flagsInput.value : literal.flags);
    try { new RegExp(literal.pattern, flags); }
    catch (e) { showError("Bu desen JavaScript'te geçerli değil: " + e.message); setTester(literal.pattern, flags); return; }
    clearExplanation();
    setTester(literal.pattern, flags);
    window.Lab.busy($("explainBtn"), async function () {
      var data = await window.Lab.aiJSON(SLUG, "MOD: ACIKLA\nBayraklar: " + (flags || "yok") + "\nDesen:\n" + literal.pattern);
      if (data.hata) throw new Error(data.hata);
      if (!Array.isArray(data.parts) || !data.parts.length) throw new Error("Açıklama alınamadı, tekrar dene.");
      // The user may have edited the tester while waiting.
      setExplanation(Object.assign({}, data, { title: "Parça parça açıklama", pattern: literal.pattern, flags: flags }));
      schedule();
      $("explanationCard").scrollIntoView({ behavior: "smooth", block: "start" });
    }, $("errBox"));
  }

  function showError(message) { $("errBox").innerHTML = message ? '<div class="alert err">' + esc(message) + "</div>" : ""; }

  /* ---------- library and saved patterns ---------- */
  function fold(s) { return s.toLocaleLowerCase("tr-TR"); }

  function renderLibrary() {
    var q = fold($("librarySearch").value.trim());
    var items = LIBRARY.filter(function (x) { return fold(x.title + " " + x.desc).indexOf(q) > -1; });
    $("libraryList").innerHTML = items.length ? items.map(function (x) {
      return '<button type="button" class="lib-item" data-id="' + x.id + '"><strong>' + esc(x.title) + "</strong><span>" + esc(x.desc) + "</span></button>";
    }).join("") : '<p class="muted small">Eşleşen hazır desen yok. “Tarif et” sekmesinden üretebilirsin.</p>';
  }

  function useLibrary(id) {
    var x = LIBRARY.find(function (i) { return i.id === id; });
    if (!x) return;
    showError("");
    libraryCheck = x.check ? { pattern: x.pattern, type: x.check } : null;
    setExplanation({ title: x.title, pattern: x.pattern, flags: x.flags, ozet: x.desc, parts: x.parts, match: x.match, nomatch: x.nomatch,
      uyari: x.check ? "Regex yalnızca biçimi denetler. Sağlama (kontrol rakamı) sonucu test tablosunda ayrıca gösterilir; numaranın gerçekten var olduğunu kanıtlamaz." : "" });
    setTester(x.pattern, x.flags, x.sample);
    $("explanationCard").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function savedList() {
    var list = load(SAVED_KEY, []);
    return Array.isArray(list) ? list.filter(function (s) { return s && typeof s.pattern === "string"; }) : [];
  }

  function renderSaved() {
    var list = savedList();
    $("savedBox").innerHTML = list.length ? "<h3>Kaydettiklerim</h3>" + list.map(function (s, i) {
      return '<div class="saved-row"><button type="button" class="lib-item mono" data-saved="' + i + '">/' + esc(s.pattern) + "/" + esc(s.flags || "") +
        '</button><button type="button" class="btn ghost sm" data-remove="' + i + '" aria-label="Kaydı sil">Sil</button></div>';
    }).join("") : '<p class="muted small">“☆ Kaydet” ile sakladığın desenler burada, yalnızca bu tarayıcıda listelenir.</p>';
  }

  /* ---------- export ---------- */
  function flash(btn, message) {
    if (btn.dataset.label === undefined) btn.dataset.label = btn.textContent;
    btn.textContent = message;
    setTimeout(function () { btn.textContent = btn.dataset.label; }, 1400);
  }

  function copyWithFeedback(btn, text) {
    window.Lab.copy(text).then(function (ok) { flash(btn, ok ? "Kopyalandı ✓" : "Kopyalanamadı"); });
  }

  function report() {
    if (!explanation) return;
    var p = explanation.pattern, f = explanation.flags, fence = "```";
    var lines = ["# Regex Asistanı — " + explanation.title, "", fence, "/" + p + "/" + f, fence, "", explanation.summary, ""];
    if (explanation.warning) lines.push("> " + explanation.warning, "");
    lines.push("## Parçalar", "");
    explanation.parts.forEach(function (x) { lines.push("- `" + x.token + "`: " + x.aciklama); });
    lines.push("", "## Örnekler", "", "Eşleşmeli:", fence, explanation.match.join("\n"), fence, "Eşleşmemeli:", fence, explanation.nomatch.join("\n"), fence);
    try {
      lines.push("", "## JavaScript", fence + "js", Core.toJsCode(p, f, explanation.match[0] || ""), fence, "", "## Python", fence + "python", Core.toPythonCode(p, f, explanation.match[0] || ""), fence);
      lines.push("", "## Lehçe notları", "");
      Core.flavorNotes(p, f).forEach(function (n) { lines.push("- " + n); });
    } catch (e) { /* invalid pattern: skip code sections */ }
    window.Lab.download("regex-raporu.md", lines.join("\n"), "text/markdown;charset=utf-8");
  }

  /* ---------- wiring ---------- */
  var FLAGS = [["g", "g · tümü"], ["i", "i · büyük/küçük"], ["m", "m · çok satır"], ["s", "s · nokta her şey"], ["u", "u · Unicode"]];
  $("flagBoxes").innerHTML = FLAGS.map(function (f) {
    return '<label><input type="checkbox" data-flag="' + f[0] + '">' + f[1] + "</label>";
  }).join("");

  function syncFlagBoxes() {
    document.querySelectorAll("[data-flag]").forEach(function (box) { box.checked = flagsInput.value.indexOf(box.dataset.flag) > -1; });
  }

  $("flagBoxes").addEventListener("change", function (e) {
    var flag = e.target.dataset.flag;
    if (!flag) return;
    var flags = flagsInput.value.replace(flag, "");
    if (e.target.checked) flags += flag;
    flagsInput.value = flags;
    schedule();
  });
  [patternInput, flagsInput, textInput].forEach(function (el) { el.addEventListener("input", schedule); });
  // A full /pattern/flags literal pasted into the pattern box is split once the field is left.
  patternInput.addEventListener("change", function () {
    var literal = parseLiteral(patternInput.value);
    if (literal.flags !== null) { patternInput.value = literal.pattern; flagsInput.value = literal.flags; schedule(); }
  });

  function setMode(mode) {
    document.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === mode)); });
    document.querySelectorAll("[data-panel]").forEach(function (p) { p.hidden = p.dataset.panel !== mode; });
    if (mode === "explain" && patternInput.value) $("explainInput").value = "/" + patternInput.value + "/" + flagsInput.value;
    showError("");
  }
  document.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.dataset.mode); }); });
  document.querySelectorAll("[data-lang]").forEach(function (b) {
    b.addEventListener("click", function () {
      lang = b.dataset.lang;
      document.querySelectorAll("[data-lang]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      renderCode();
    });
  });

  $("generateForm").addEventListener("submit", function (e) { e.preventDefault(); generate(); });
  $("explainForm").addEventListener("submit", function (e) { e.preventDefault(); explain(); });
  $("descInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!$("generateBtn").disabled) generate(); }
  });

  ["TC kimlik no", "Türk cep telefonu", "E-posta adresi", "Parantez içindeki yazılar", "Sonu .pdf olan dosya adları"].forEach(function (text) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = text;
    b.addEventListener("click", function () { $("descInput").value = text; $("descInput").focus(); });
    $("descChips").appendChild(b);
  });

  $("demoBtn").addEventListener("click", function () {
    $("descInput").value = "Metindeki Türk cep telefonu numaralarını bul; +90 veya 0 ile başlayabilir, boşluklu yazılabilir.";
    useLibrary("cep");
  });
  $("demoExplainBtn").addEventListener("click", function () {
    var x = LIBRARY.find(function (i) { return i.id === "tarih"; });
    useLibrary("tarih");
    $("explainInput").value = "/" + x.pattern + "/" + x.flags;
  });

  $("librarySearch").addEventListener("input", renderLibrary);
  $("libraryList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-id]");
    if (b) useLibrary(b.dataset.id);
  });
  $("savedBox").addEventListener("click", function (e) {
    var use = e.target.closest("[data-saved]"), remove = e.target.closest("[data-remove]");
    var list = savedList();
    if (use) { clearExplanation(); setTester(list[use.dataset.saved].pattern, Core.sanitizeFlags(list[use.dataset.saved].flags)); $("testerCard").scrollIntoView({ behavior: "smooth" }); }
    if (remove) { list.splice(Number(remove.dataset.remove), 1); store(SAVED_KEY, list); renderSaved(); }
  });

  $("saveBtn").addEventListener("click", function () {
    var pattern = patternInput.value, flags = flagsInput.value;
    if (!pattern) { flash(this, "Önce desen yaz"); return; }
    var list = savedList().filter(function (s) { return s.pattern !== pattern || s.flags !== flags; });
    list.unshift({ pattern: pattern, flags: flags });
    store(SAVED_KEY, list.slice(0, 20));
    renderSaved();
    flash(this, "Kaydedildi ✓");
  });
  $("clearBtn").addEventListener("click", function () {
    clearExplanation(); showError("");
    $("descInput").value = "";
    setTester("", "g", "");
  });
  $("copyPatternBtn").addEventListener("click", function () {
    if (patternInput.value) copyWithFeedback(this, patternInput.value); else flash(this, "Önce desen yaz");
  });
  $("copyCodeBtn").addEventListener("click", function () { copyWithFeedback(this, $("codeBox").textContent); });
  $("reportBtn").addEventListener("click", report);

  var saved = load(STATE_KEY, null);
  if (saved && typeof saved.pattern === "string") {
    patternInput.value = saved.pattern;
    flagsInput.value = Core.sanitizeFlags(saved.flags);
    textInput.value = typeof saved.text === "string" ? saved.text : "";
  } else {
    flagsInput.value = "g";
  }
  renderLibrary();
  renderSaved();
  run();
})();
