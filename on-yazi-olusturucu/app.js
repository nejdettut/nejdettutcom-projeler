(function () {
  "use strict";

  var SLUG = "on-yazi-olusturucu";
  var KEY = "lab:" + SLUG + ":";
  var MAX_DRAFTS = 20;
  var MAX_VERSIONS = 5;
  var FIELDS = ["fullName", "company", "position", "jobAd", "cv"];
  var RADIOS = ["tone", "language", "length"];
  var TONES = {
    resmi: "Resmi (kurumsal, saygılı)",
    samimi: "Samimi (sıcak ama profesyonel)",
    ozguvenli: "Özgüvenli (net, iddialı, abartısız)",
  };
  var LANGUAGES = { tr: "Türkçe", en: "İngilizce" };
  var LENGTHS = {
    kisa: "Kısa (yaklaşık 120-160 kelime)",
    orta: "Orta (yaklaşık 200-280 kelime)",
    uzun: "Uzun (yaklaşık 320-400 kelime)",
  };
  var SAMPLE = {
    fullName: "Elif Yılmaz",
    company: "Örnek Yazılım A.Ş.",
    position: "Dijital Pazarlama Uzmanı",
    jobAd:
      "Büyüyen ekibimize Dijital Pazarlama Uzmanı arıyoruz.\n\nGörevler:\n- Sosyal medya hesaplarının içerik planını hazırlamak ve yönetmek\n- Google Ads ve Meta reklam kampanyalarını yürütmek\n- Aylık performans raporları hazırlamak\n\nAranan nitelikler:\n- Üniversitelerin ilgili bölümlerinden mezun\n- En az 2 yıl dijital pazarlama deneyimi\n- Google Analytics bilgisi\n- İyi derecede İngilizce\n- SEO konusunda deneyim tercih sebebidir",
    cv:
      "- Anadolu Üniversitesi, Halkla İlişkiler ve Tanıtım (2021)\n- 3 yıl bir e-ticaret firmasında sosyal medya sorumlusu\n- Instagram takipçisini 8 binden 45 bine çıkardım\n- Meta reklam kampanyaları yönettim, aylık raporlar hazırladım\n- Google Analytics sertifikam var\n- İngilizce B2",
  };

  function $(id) { return document.getElementById(id); }

  function load(name, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(KEY + name));
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }

  function store(name, value) {
    try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  // current = { versions: [{letter, matched, missing, tips, meta}], index, draftId }
  var current = null;
  var running = false;

  // ---------- form ----------
  function radio(name) { return document.querySelector('input[name="' + name + '"]:checked').value; }

  function readForm() {
    var f = {};
    FIELDS.forEach(function (id) { f[id] = $(id).value; });
    RADIOS.forEach(function (n) { f[n] = radio(n); });
    return f;
  }

  function writeForm(f) {
    FIELDS.forEach(function (id) { if (typeof f[id] === "string") $(id).value = f[id]; });
    RADIOS.forEach(function (n) {
      var el = document.querySelector('input[name="' + n + '"][value="' + String(f[n]).replace(/[^a-z]/g, "") + '"]');
      if (el) el.checked = true;
    });
    updateCounts();
  }

  function updateCounts() {
    ["jobAd", "cv"].forEach(function (id) {
      $(id + "Count").textContent = $(id).value.length + " / " + $(id).maxLength + " karakter";
    });
  }

  function buildInput(f, previous) {
    var lines = [
      "Ton: " + TONES[f.tone],
      "Mektup dili: " + LANGUAGES[f.language],
      "Uzunluk: " + LENGTHS[f.length],
      "Aday adı: " + (f.fullName.trim() || "(belirtilmedi)"),
      "Şirket: " + (f.company.trim() || "(belirtilmedi)"),
      "Pozisyon: " + (f.position.trim() || "(belirtilmedi)"),
    ];
    if (previous) {
      lines.push(
        "İstek: Öncekinden belirgin biçimde farklı yeni bir sürüm yaz; farklı bir açılış ve kurgu kullan.",
        "Önceki sürümün başlangıcı: " + previous.replace(/\s+/g, " ").slice(0, 300)
      );
    }
    lines.push("", "=== İŞ İLANI ===", f.jobAd.trim(), "", "=== DENEYİM NOTLARI ===", f.cv.trim());
    return lines.join("\n");
  }

  // ---------- AI response ----------
  function strings(list) {
    return (Array.isArray(list) ? list : [])
      .map(function (x) { return typeof x === "string" ? x.trim() : ""; })
      .filter(Boolean);
  }

  function normalize(data) {
    var letter = typeof data.letter === "string" ? data.letter.replace(/\r\n/g, "\n").trim() : "";
    var matched = (Array.isArray(data.matchedRequirements) ? data.matchedRequirements : [])
      .map(function (m) {
        if (typeof m === "string") return { requirement: m.trim(), quote: "" };
        return { requirement: String((m && m.requirement) || "").trim(), quote: String((m && m.quote) || "").trim() };
      })
      .filter(function (m) { return m.requirement; });
    return { letter: letter, matched: matched, missing: strings(data.missingRequirements), tips: strings(data.tips) };
  }

  function generate(button, errorBox, isVariant) {
    if (running) return;
    var f = readForm();
    $("formError").innerHTML = "";
    $("resultError").innerHTML = "";
    var missingField = f.jobAd.trim().length < 40 ? "jobAd" : f.cv.trim().length < 20 ? "cv" : null;
    if (missingField) {
      var msg = missingField === "jobAd"
        ? "Lütfen iş ilanı metnini yapıştır (en az 40 karakter)."
        : "Lütfen deneyimini birkaç maddeyle yaz (en az 20 karakter).";
      errorBox.innerHTML = '<div class="alert err">' + Lab.esc(msg) + "</div>";
      $(missingField).focus();
      return;
    }
    var previous = isVariant && current ? current.versions[current.index].letter : "";
    running = true;
    $("generateBtn").disabled = true;
    $("variantBtn").disabled = true;
    if (!isVariant) {
      $("empty").hidden = true;
      $("result").hidden = true;
      $("loading").hidden = false;
    }
    $("status").textContent = "Ön yazı hazırlanıyor.";

    Lab.busy(button, async function () {
      var version = normalize(await Lab.aiJSON(SLUG, buildInput(f, previous)));
      if (!version.letter) {
        throw new Error(version.tips[0] || "Ön yazı üretilemedi. İlan ve deneyim alanlarını kontrol edip tekrar dene.");
      }
      version.meta = { company: f.company.trim(), position: f.position.trim(), fullName: f.fullName.trim(), language: f.language };
      if (isVariant && current) {
        current.versions.push(version);
        if (current.versions.length > MAX_VERSIONS) current.versions.shift();
        current.index = current.versions.length - 1;
      } else {
        current = { versions: [version], index: 0, draftId: null };
      }
      store("current", current);
      render();
      $("status").textContent = "Ön yazı hazır.";
      $("resultTitle").focus();
    }, errorBox).then(function () {
      running = false;
      $("generateBtn").disabled = false;
      $("variantBtn").disabled = false;
      $("loading").hidden = true;
      $("result").hidden = !current;
      $("empty").hidden = !!current;
    });
  }

  // ---------- result ----------
  function selectQuote(quote) {
    var area = $("letter");
    var at = area.value.indexOf(quote);
    if (at < 0) {
      $("matchHint").textContent = "Bu şartın cümlesi metinde bulunamadı (metni düzenlemiş olabilirsin).";
      return;
    }
    $("matchHint").textContent = "İlgili cümle mektupta seçildi.";
    area.focus();
    area.setSelectionRange(at, at + quote.length);
    // Scroll the page to the letter; the textarea grows to its content.
    area.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function fitLetter() {
    var area = $("letter");
    var y = window.scrollY;
    area.style.height = "auto";
    area.style.height = area.scrollHeight + 4 + "px";
    window.scrollTo(window.scrollX, y);
  }

  function updateStats() {
    var text = $("letter").value.trim();
    var words = text ? text.split(/\s+/).length : 0;
    var blanks = (text.match(/\[[^\]\n]+\]/g) || []).length;
    $("letterStats").textContent = words + " kelime · " + $("letter").value.length + " karakter" +
      (blanks ? " · Doldurman gereken " + blanks + " köşeli parantezli alan var" : "");
  }

  function listItems(ul, items, make, emptyText) {
    ul.innerHTML = "";
    if (!items.length) {
      var li = document.createElement("li");
      li.className = "muted";
      li.textContent = emptyText;
      ul.appendChild(li);
      return;
    }
    items.forEach(function (item) {
      var li = document.createElement("li");
      li.appendChild(make(item));
      ul.appendChild(li);
    });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function render() {
    var v = current.versions[current.index];
    $("result").hidden = false;
    $("empty").hidden = true;
    $("letter").value = v.letter;
    $("matchHint").textContent = "Bir şarta tıkla, mektupta karşılığı olan cümle seçilsin.";

    listItems($("matched"), v.matched, function (m) {
      if (!m.quote || v.letter.indexOf(m.quote) < 0) return el("span", "item", "✓ " + m.requirement);
      var b = el("button", "item", "✓ " + m.requirement);
      b.type = "button";
      b.addEventListener("click", function () { selectQuote(m.quote); });
      return b;
    }, "Eşleşen şart bulunamadı.");
    listItems($("missing"), v.missing, function (m) { return el("span", "item miss", "! " + m); }, "Eksik şart görünmüyor.");
    listItems($("tips"), v.tips, function (t) { return el("span", "", t); }, "Ek ipucu yok.");

    var total = v.matched.length + v.missing.length;
    var percent = total ? Math.round((v.matched.length / total) * 100) : 0;
    $("score").innerHTML = total
      ? "<strong>" + v.matched.length + " / " + total + '</strong> <span class="muted small">şart karşılanıyor (yapay zekâ tahmini)</span>' +
        '<div class="meter" aria-hidden="true"><i style="width:' + percent + '%"></i></div>'
      : "";

    var versions = $("versions");
    versions.innerHTML = "";
    if (current.versions.length > 1) {
      current.versions.forEach(function (_, i) {
        var b = el("button", "btn ghost", "Sürüm " + (i + 1));
        b.type = "button";
        b.setAttribute("aria-pressed", String(i === current.index));
        b.addEventListener("click", function () {
          current.index = i;
          store("current", current);
          render();
        });
        versions.appendChild(b);
      });
    }
    fitLetter();
    updateStats();
  }

  // ---------- export ----------
  function fileName(ext) {
    var meta = current.versions[current.index].meta || {};
    var map = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
    var base = (meta.company || meta.position || "")
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşü]/g, function (c) { return map[c]; })
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
    return "on-yazi" + (base ? "-" + base : "") + "." + ext;
  }

  function wordHtml(text, language) {
    var body = text.split(/\n{2,}/).map(function (p) {
      return "<p>" + Lab.esc(p).replace(/\n/g, "<br>") + "</p>";
    }).join("\n");
    return '\ufeff<!doctype html>\n<html lang="' + (language === "en" ? "en" : "tr") + '"><head><meta charset="utf-8">' +
      "<title>" + (language === "en" ? "Cover Letter" : "Ön Yazı") + "</title>" +
      "<style>@page{size:A4;margin:2.5cm}body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#000}p{margin:0 0 10pt}</style>" +
      "</head><body>\n" + body + "\n</body></html>";
  }

  function flash(button, text) {
    if (button.dataset.label) return;
    button.dataset.label = button.textContent;
    button.textContent = text;
    $("status").textContent = text;
    setTimeout(function () {
      button.textContent = button.dataset.label;
      delete button.dataset.label;
    }, 1600);
  }

  // ---------- drafts ----------
  function getDrafts() {
    var list = load("drafts", []);
    return Array.isArray(list) ? list.filter(function (d) { return d && d.id && d.version && typeof d.version.letter === "string"; }) : [];
  }

  function saveDraft() {
    var v = current.versions[current.index];
    var list = getDrafts();
    var id = current.draftId || String(Date.now()) + Math.random().toString(36).slice(2, 6);
    var draft = { id: id, savedAt: new Date().toISOString(), version: v, form: readForm() };
    list = [draft].concat(list.filter(function (d) { return d.id !== id; })).slice(0, MAX_DRAFTS);
    if (!store("drafts", list)) {
      $("resultError").innerHTML = '<div class="alert err">Taslak kaydedilemedi: tarayıcı depolaması kapalı veya dolu.</div>';
      return;
    }
    current.draftId = id;
    store("current", current);
    renderDrafts();
    flash($("saveBtn"), "Kaydedildi ✓");
  }

  function renderDrafts() {
    var ul = $("drafts");
    var list = getDrafts();
    ul.innerHTML = "";
    if (!list.length) {
      var li = el("li", "muted small", "Henüz kayıtlı taslak yok.");
      ul.appendChild(li);
      return;
    }
    list.forEach(function (d) {
      var meta = d.version.meta || {};
      var title = [meta.position, meta.company].filter(Boolean).join(" · ") || d.version.letter.slice(0, 50) + "…";
      var li = el("li");
      var info = el("div", "info");
      info.appendChild(el("strong", "", title));
      info.appendChild(el("div", "muted small", new Date(d.savedAt).toLocaleString("tr-TR") + " · " + (LANGUAGES[meta.language] || "")));
      var actions = el("div", "row");
      var open = el("button", "btn ghost sm", "Aç");
      open.type = "button";
      open.setAttribute("aria-label", title + " taslağını aç");
      open.addEventListener("click", function () {
        if (running) return;
        if (d.form) { writeForm(d.form); store("form", d.form); }
        current = { versions: [d.version], index: 0, draftId: d.id };
        store("current", current);
        render();
        $("resultTitle").focus();
      });
      var remove = el("button", "btn ghost sm", "Sil");
      remove.type = "button";
      remove.setAttribute("aria-label", title + " taslağını sil");
      remove.addEventListener("click", function () {
        if (!confirm("Bu taslak silinsin mi?")) return;
        store("drafts", getDrafts().filter(function (x) { return x.id !== d.id; }));
        if (current && current.draftId === d.id) { current.draftId = null; store("current", current); }
        renderDrafts();
      });
      actions.appendChild(open);
      actions.appendChild(remove);
      li.appendChild(info);
      li.appendChild(actions);
      ul.appendChild(li);
    });
  }

  // ---------- events ----------
  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    generate($("generateBtn"), $("formError"), false);
  });
  $("form").addEventListener("input", function () {
    updateCounts();
    store("form", readForm());
  });
  $("sampleBtn").addEventListener("click", function () {
    if (($("jobAd").value.trim() || $("cv").value.trim()) && !confirm("Yazdıkların örnek verilerle değiştirilsin mi?")) return;
    writeForm(SAMPLE);
    store("form", readForm());
    $("formError").innerHTML = "";
  });
  $("clearBtn").addEventListener("click", function () {
    if (running || !confirm("Form ve ekrandaki ön yazı temizlensin mi? Kayıtlı taslaklar silinmez.")) return;
    FIELDS.forEach(function (id) { $(id).value = ""; });
    updateCounts();
    current = null;
    store("form", readForm());
    store("current", null);
    $("result").hidden = true;
    $("empty").hidden = false;
    $("formError").innerHTML = "";
  });
  $("letter").addEventListener("input", function () {
    current.versions[current.index].letter = $("letter").value;
    store("current", current);
    fitLetter();
    updateStats();
  });
  $("copyBtn").addEventListener("click", async function () {
    var ok = await Lab.copy($("letter").value);
    if (!ok) $("letter").select();
    flash($("copyBtn"), ok ? "Kopyalandı ✓" : "Seçildi, Ctrl+C yap");
  });
  $("txtBtn").addEventListener("click", function () {
    Lab.download(fileName("txt"), "\ufeff" + $("letter").value);
  });
  $("htmlBtn").addEventListener("click", function () {
    var meta = current.versions[current.index].meta || {};
    Lab.download(fileName("html"), wordHtml($("letter").value, meta.language), "text/html;charset=utf-8");
  });
  $("printBtn").addEventListener("click", function () { window.print(); });
  window.addEventListener("beforeprint", function () { $("printArea").textContent = $("letter").value; });
  $("saveBtn").addEventListener("click", saveDraft);
  $("variantBtn").addEventListener("click", function () { generate($("variantBtn"), $("resultError"), true); });
  window.addEventListener("resize", function () { if (current) fitLetter(); });

  // ---------- init ----------
  var savedForm = load("form", null);
  if (savedForm) writeForm(savedForm); else updateCounts();
  var saved = load("current", null);
  if (saved && Array.isArray(saved.versions) && saved.versions[saved.index]) {
    current = saved;
    render();
  }
  renderDrafts();
})();
