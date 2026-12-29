(function () {
  "use strict";

  var SLUG = "profil-kocu";
  var KEYS = { draft: "lab:" + SLUG + ":draft", result: "lab:" + SLUG + ":result" };
  var FIELDS = ["role", "lang", "headline", "about", "experience"];
  var LIMITS = { headline: 220, about: 2600, experience: 3500 };
  var SCORES = [
    { key: "baslik", label: "Başlık", weight: 0.2 },
    { key: "hakkinda", label: "Hakkında", weight: 0.3 },
    { key: "deneyim", label: "Deneyim", weight: 0.3 },
    { key: "anahtarKelime", label: "Anahtar kelime uyumu", weight: 0.2 }
  ];
  var SAMPLE = {
    role: "Dijital Pazarlama Uzmanı",
    lang: "Türkçe",
    headline: "Pazarlama elemanı | Yeni fırsatlara açık",
    about: "İletişim fakültesi mezunuyum. 3 yıldır pazarlama alanında çalışıyorum. Sosyal medya ile ilgileniyorum, çalışkan ve takım oyununa yatkın biriyim. Kendimi geliştirmek istiyorum.",
    experience: "Şirketin Instagram hesabını yönettim\nReklam kampanyalarında görev aldım\nAylık raporlar hazırladım\nE-posta bülteni gönderdim"
  };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return window.Lab.esc(s); };
  var state = null; // { source, data, checked }
  var copyTexts = [];

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function save(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* storage may be unavailable */ }
  }

  function readForm() {
    var v = {};
    FIELDS.forEach(function (f) { v[f] = $(f).value.trim(); });
    return v;
  }
  function fillForm(v) {
    FIELDS.forEach(function (f) { if (v && typeof v[f] === "string") $(f).value = v[f]; });
    updateCounts();
  }
  function updateCounts() {
    Object.keys(LIMITS).forEach(function (f) {
      $(f + "Count").textContent = $(f).value.length + " / " + LIMITS[f];
    });
  }

  function experienceLines(text) {
    return text.split(/\r?\n/).map(function (l) { return l.replace(/^\s*[-*•·]\s*/, "").trim(); }).filter(Boolean);
  }

  function buildInput(v) {
    var lines = experienceLines(v.experience).map(function (l, i) { return (i + 1) + ". " + l; });
    return [
      "Çıktı dili: " + v.lang,
      "Hedef rol: " + v.role,
      "",
      "### MEVCUT BAŞLIK",
      v.headline || "(boş)",
      "",
      "### HAKKINDA",
      v.about || "(boş)",
      "",
      "### DENEYİM MADDELERİ",
      lines.join("\n") || "(boş)"
    ].join("\n");
  }

  /* ---------- AI response normalisation ---------- */
  function str(x) { return typeof x === "string" ? x.trim() : ""; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function clamp(n) { n = Math.round(Number(n)); return isFinite(n) ? Math.max(0, Math.min(100, n)) : 0; }

  function normalize(raw, source) {
    if (str(raw.reddedildi)) throw new Error(str(raw.reddedildi));
    var sub = raw.altSkorlar || {};
    var filled = { baslik: !!source.headline, hakkinda: !!source.about, deneyim: !!source.experience, anahtarKelime: true };
    var scores = {};
    var total = 0;
    SCORES.forEach(function (s) {
      scores[s.key] = filled[s.key] ? clamp(sub[s.key]) : 0;
      total += scores[s.key] * s.weight;
    });
    var data = {
      total: Math.round(total),
      scores: scores,
      summary: str(raw.ozet),
      headlines: arr(raw.basliklar).map(function (h) {
        return { text: str(h && h.metin !== undefined ? h.metin : h), why: str(h && h.neden) };
      }).filter(function (h) { return h.text; }).slice(0, 3),
      about: str(raw.hakkinda),
      experiences: arr(raw.deneyimler).map(function (d) {
        return { before: str(d && d.once), after: str(d && d.sonra) };
      }).filter(function (d) { return d.after; }),
      keywords: arr(raw.anahtarKelimeler).map(function (k) {
        return { word: str(k && k.kelime !== undefined ? k.kelime : k), why: str(k && k.neden) };
      }).filter(function (k) { return k.word; }),
      checklist: arr(raw.kontrolListesi).map(str).filter(Boolean)
    };
    if (!data.headlines.length || !data.about) throw new Error("Yapay zekânın yanıtı eksik geldi, tekrar dene.");
    return data;
  }

  /* ---------- rendering ---------- */
  // Highlights [..] placeholders that the user has to fill in with real figures.
  function marked(text) { return esc(text).replace(/\[[^\]\n]{1,40}\]/g, "<mark>$&</mark>"); }

  function copyBtn(text, label, what) {
    copyTexts.push(text);
    return '<button type="button" class="btn ghost small-btn" data-copy="' + (copyTexts.length - 1) + '" aria-label="' + esc(what) + '">' + esc(label) + "</button>";
  }

  function trLower(s) { return s.toLocaleLowerCase("tr-TR"); }

  function compare(beforeHtml, afterHtml) {
    return '<div class="compare"><div class="col"><span class="tag">Önce</span>' + beforeHtml +
      '</div><div class="col after"><span class="tag">Sonra</span>' + afterHtml + "</div></div>";
  }
  function orEmpty(t) { return t ? "<p>" + esc(t) + "</p>" : '<p class="muted">Bu bölüm boştu.</p>'; }

  function head(title, extra) {
    return '<div class="sec-head"><h2>' + esc(title) + "</h2>" + (extra || "") + "</div>";
  }

  function render() {
    var box = $("result");
    copyTexts = [];
    if (!state) { box.innerHTML = ""; $("empty").hidden = false; return; }
    $("empty").hidden = true;
    var d = state.data, src = state.source;
    var profileText = trLower([src.headline, src.about, src.experience].join(" \n "));
    var verdict = d.total >= 80 ? "Güçlü bir profil" : d.total >= 60 ? "İyi, biraz daha parlatılabilir" : d.total >= 40 ? "Geliştirilmeli" : "Baştan ele alınmalı";

    var html = '<section class="card score-card" aria-label="Profil puanı">' +
      '<div class="ring" style="--p:' + d.total + '"><div><b>' + d.total + "</b><span>/ 100</span></div></div>" +
      '<div class="bars"><h2>Mevcut profil puanın: ' + esc(verdict) + "</h2>" +
      '<p class="muted small">Hedef rol: ' + esc(src.role) + (d.summary ? " · " + esc(d.summary) : "") + "</p>" +
      SCORES.map(function (s) {
        var n = d.scores[s.key];
        return '<div class="bar"><div><span>' + s.label + "</span><span>" + n + '/100</span></div><progress max="100" value="' + n + '" aria-label="' + s.label + " puanı\"></progress></div>";
      }).join("") + "</div></section>";

    var allText = d.experiences.map(function (e) { return "• " + e.after; }).join("\n");
    if (/\[[^\]\n]{1,40}\]/.test(d.about + allText + d.headlines.map(function (h) { return h.text; }).join(" "))) {
      html += '<p class="alert info">Köşeli parantezli <mark>[…]</mark> alanları gerçek rakamlarınla doldur. Emin olmadığın bir sonucu yazma, o kısmı sil.</p>';
    }

    html += '<section class="card">' + head("Başlık") + compare(
      orEmpty(src.headline),
      d.headlines.map(function (h, i) {
        return '<div class="option"><div><p><strong>' + marked(h.text) + "</strong></p>" +
          (h.why ? '<p class="small muted">' + esc(h.why) + "</p>" : "") + "</div>" +
          copyBtn(h.text, "Kopyala", (i + 1) + ". başlık önerisini kopyala") + "</div>";
      }).join("")
    ) + "</section>";

    html += '<section class="card">' + head("Hakkında", copyBtn(d.about, "Kopyala", "Yeni hakkında metnini kopyala")) +
      compare(orEmpty(src.about), "<p>" + marked(d.about) + "</p>") + "</section>";

    if (d.experiences.length) {
      html += '<section class="card">' + head("Deneyim maddeleri", copyBtn(allText, "Tümünü kopyala", "Tüm deneyim maddelerini kopyala")) +
        d.experiences.map(function (e, i) {
          return '<div class="pair">' + compare(orEmpty(e.before),
            "<p>" + marked(e.after) + "</p>" + copyBtn(e.after, "Kopyala", (i + 1) + ". deneyim maddesini kopyala")) + "</div>";
        }).join("") + "</section>";
    }

    if (d.keywords.length) {
      html += '<section class="card">' + head("Anahtar kelimeler", copyBtn(d.keywords.map(function (k) { return k.word; }).join(", "), "Kopyala", "Anahtar kelimeleri kopyala")) +
        '<ul class="chips">' + d.keywords.map(function (k) {
          var found = profileText.indexOf(trLower(k.word)) !== -1;
          return "<li><strong>" + esc(k.word) + "</strong><br>" +
            (found ? '<span class="found">✓ Profilinde var</span>' : '<span class="missing">+ Eklenebilir</span>') +
            (k.why ? '<br><span class="small muted">' + esc(k.why) + "</span>" : "") + "</li>";
        }).join("") + '</ul><p class="small muted">Yalnızca gerçekten sahip olduğun becerileri ekle.</p></section>';
    }

    if (d.checklist.length) {
      html += '<section class="card check">' + head("Yapılacaklar listesi", '<span class="pill" id="progress"></span>') +
        d.checklist.map(function (item, i) {
          return '<label><input type="checkbox" data-check="' + i + '"' + (state.checked[i] ? " checked" : "") + "><span>" + esc(item) + "</span></label>";
        }).join("") + "</section>";
    }

    html += '<div class="row no-print"><button type="button" class="btn" id="downloadBtn">Raporu indir (.md)</button>' +
      '<button type="button" class="btn ghost" id="printBtn">Yazdır / PDF</button></div>';

    box.innerHTML = html;
    updateProgress();
  }

  function updateProgress() {
    var el = $("progress");
    if (!el || !state) return;
    var done = state.data.checklist.filter(function (_, i) { return state.checked[i]; }).length;
    el.textContent = done + " / " + state.data.checklist.length + " tamamlandı";
  }

  function report() {
    var d = state.data, src = state.source;
    var out = ["# Profil Koçu Raporu", "", "Hedef rol: " + src.role, "Mevcut profil puanı: " + d.total + "/100"];
    SCORES.forEach(function (s) { out.push("- " + s.label + ": " + d.scores[s.key] + "/100"); });
    if (d.summary) out.push("", d.summary);
    out.push("", "## Başlık", "", "Önce: " + (src.headline || "(boş)"), "");
    d.headlines.forEach(function (h, i) { out.push((i + 1) + ". " + h.text); });
    out.push("", "## Hakkında", "", "### Önce", src.about || "(boş)", "", "### Sonra", d.about);
    out.push("", "## Deneyim maddeleri", "");
    d.experiences.forEach(function (e) { out.push("- Önce: " + (e.before || "(boş)"), "  Sonra: " + e.after); });
    out.push("", "## Anahtar kelimeler", "", d.keywords.map(function (k) { return k.word; }).join(", "));
    out.push("", "## Yapılacaklar", "");
    d.checklist.forEach(function (c, i) { out.push("- [" + (state.checked[i] ? "x" : " ") + "] " + c); });
    return out.join("\n") + "\n";
  }

  /* ---------- events ---------- */
  fillForm(load(KEYS.draft));
  updateCounts();
  var saved = load(KEYS.result);
  if (saved && saved.data && saved.source) {
    state = saved;
    state.checked = state.checked || {};
    try { render(); } catch (e) { state = null; save(KEYS.result, null); render(); }
  }

  $("form").addEventListener("input", function () { updateCounts(); save(KEYS.draft, readForm()); });

  $("sampleBtn").addEventListener("click", function () {
    fillForm(SAMPLE);
    save(KEYS.draft, readForm());
    $("error").innerHTML = "";
    $("status").textContent = "Örnek profil dolduruldu.";
  });

  $("clearBtn").addEventListener("click", function () {
    var v = readForm();
    if ((v.headline || v.about || v.experience || state) && !confirm("Form ve son analiz silinsin mi?")) return;
    $("form").reset();
    state = null;
    save(KEYS.draft, null);
    save(KEYS.result, null);
    $("error").innerHTML = "";
    updateCounts();
    render();
  });

  $("form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var source = readForm();
    var problem = "";
    var focus = null;
    if (!source.role) { problem = "Hedef rolünü yaz."; focus = "role"; }
    else if ((source.headline + source.about + source.experience).length < 30) {
      problem = "Analiz için başlık, hakkında veya deneyim alanlarına en az 30 karakterlik metin ekle."; focus = "headline";
    }
    if (problem) {
      $("error").innerHTML = '<div class="alert err">' + esc(problem) + "</div>";
      $(focus).focus();
      return;
    }
    var controls = [$("sampleBtn"), $("clearBtn")];
    controls.forEach(function (b) { b.disabled = true; });
    $("loading").hidden = false;
    $("empty").hidden = true;
    $("result").hidden = true;
    $("status").textContent = "Profilin inceleniyor.";
    window.Lab.busy($("submitBtn"), async function () {
      var raw = await window.Lab.aiJSON(SLUG, buildInput(source));
      state = { source: source, data: normalize(raw, source), checked: {} };
      save(KEYS.result, state);
      return true;
    }, $("error")).then(function (ok) {
      controls.forEach(function (b) { b.disabled = false; });
      $("loading").hidden = true;
      $("result").hidden = false;
      render();
      $("status").textContent = ok ? "Analiz hazır. Puanın " + state.data.total + " / 100." : "";
      if (ok) $("result").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  $("result").addEventListener("click", async function (ev) {
    var btn = ev.target.closest("button");
    if (!btn) return;
    if (btn.id === "downloadBtn") { window.Lab.download("profil-raporu.md", report(), "text/markdown;charset=utf-8"); return; }
    if (btn.id === "printBtn") { window.print(); return; }
    if (btn.dataset.copy === undefined) return;
    var ok = await window.Lab.copy(copyTexts[Number(btn.dataset.copy)]);
    var label = btn.dataset.label || (btn.dataset.label = btn.textContent);
    btn.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
    $("status").textContent = btn.textContent;
    setTimeout(function () { btn.textContent = label; }, 1600);
  });

  $("result").addEventListener("change", function (ev) {
    var i = ev.target.dataset.check;
    if (i === undefined || !state) return;
    state.checked[i] = ev.target.checked;
    save(KEYS.result, state);
    updateProgress();
  });
})();
