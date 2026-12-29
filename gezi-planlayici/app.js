(function () {
  "use strict";
  var SLUG = "gezi-planlayici";
  var KEY_PLAN = "lab:" + SLUG + ":plan";
  var KEY_FORM = "lab:" + SLUG + ":form";
  var MAX_DAYS = 7;
  var SLOTS = [["sabah", "Sabah"], ["ogle", "Öğle"], ["aksam", "Akşam"]];
  var FIELDS = ["destination", "start", "end", "days", "season", "travelers", "people", "budget", "pace", "extra"];

  var $ = function (id) { return document.getElementById(id); };
  var esc = window.Lab.esc;
  var form = $("trip-form");
  var result = $("result");
  var state = null; // {plan, meta, activeTab}

  function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ } }
  function persist() { save(KEY_PLAN, state); }

  function clamp(n, min, max, fallback) {
    n = parseInt(n, 10);
    return isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
  }
  function formatDate(iso) {
    var p = iso.split("-");
    return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : iso;
  }
  function dayDate(start, index) {
    if (!start) return "";
    var d = new Date(start + "T12:00:00");
    d.setDate(d.getDate() + index);
    return d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
  }
  function tl(n) { return Math.round(n).toLocaleString("tr-TR") + " TL"; }

  /* ---------- form ---------- */
  function readForm() {
    var data = {};
    FIELDS.forEach(function (f) { data[f] = $(f).value.trim(); });
    data.interests = Array.prototype.map.call(document.querySelectorAll("#interests input:checked"), function (c) { return c.value; });
    return data;
  }
  function fillForm(data) {
    FIELDS.forEach(function (f) { if (data[f] !== undefined) $(f).value = data[f]; });
    Array.prototype.forEach.call(document.querySelectorAll("#interests input"), function (c) {
      c.checked = (data.interests || []).indexOf(c.value) > -1;
    });
  }
  function daysBetween(start, end) {
    return Math.round((new Date(end + "T12:00:00") - new Date(start + "T12:00:00")) / 86400000) + 1;
  }
  function syncDays() {
    var s = $("start").value, e = $("end").value;
    if (s && e) {
      var n = daysBetween(s, e);
      if (n >= 1 && n <= MAX_DAYS) $("days").value = n;
    }
  }

  function validate(d) {
    if (d.destination.length < 2) return ["destination", "Gideceğin şehir veya bölgeyi yaz."];
    if (d.start && d.end) {
      var n = daysBetween(d.start, d.end);
      if (n < 1) return ["end", "Dönüş tarihi gidiş tarihinden önce olamaz."];
      if (n > MAX_DAYS) return ["end", "En fazla " + MAX_DAYS + " günlük plan hazırlanabilir. Uzun geziyi bölümlere ayır."];
    }
    var days = Number(d.days);
    if (!(days >= 1 && days <= MAX_DAYS && Math.floor(days) === days)) return ["days", "Gün sayısı 1 ile " + MAX_DAYS + " arasında olmalı."];
    var people = Number(d.people);
    if (!(people >= 1 && people <= 20 && Math.floor(people) === people)) return ["people", "Kişi sayısı 1 ile 20 arasında olmalı."];
    return null;
  }

  function buildInput(d) {
    var lines = [
      "Yer: " + d.destination,
      "Gün sayısı: " + d.days,
      "Gidiş tarihi: " + (d.start ? formatDate(d.start) : "belirtilmedi"),
      "Mevsim: " + (d.start ? "gidiş tarihine göre belirle" : d.season || "belirtilmedi"),
      "Yolcular: " + d.travelers + ", " + d.people + " kişi",
      "Bütçe düzeyi: " + d.budget,
      "Tempo: " + d.pace,
      "İlgi alanları: " + (d.interests.join(", ") || "genel gezi")
    ];
    if (d.extra) lines.push("Ek istekler: " + d.extra);
    return lines.join("\n");
  }

  /* ---------- AI answer → safe plan object ---------- */
  function text(v) { return typeof v === "string" || typeof v === "number" ? String(v).trim() : ""; }
  function list(v) { return Array.isArray(v) ? v : []; }
  function amount(v) {
    var n = typeof v === "number" ? v : Number(String(v || "").replace(/\./g, "").replace(/[^\d]/g, ""));
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  function normalize(raw, days) {
    if (raw && raw.hata) throw new Error(text(raw.hata));
    var gunler = list(raw && raw.gunler).slice(0, days).map(function (g) {
      g = g || {};
      var day = { tema: text(g.tema), bolge: text(g.bolge), ulasim: text(g.ulasim), not: "" };
      SLOTS.forEach(function (s) {
        var x = g[s[0]] || {};
        day[s[0]] = { etkinlik: text(x.etkinlik), aciklama: text(x.aciklama), maliyet: text(x.maliyet) };
      });
      return day;
    });
    var complete = gunler.length === days && gunler.every(function (g) {
      return SLOTS.every(function (s) { return g[s[0]].etkinlik; });
    });
    if (!complete) throw new Error("Yapay zekâ planı eksik döndürdü, tekrar dene.");
    return {
      baslik: text(raw.baslik) || "Gezi planın",
      ozet: text(raw.ozet),
      mevsim: text(raw.mevsim),
      gunler: gunler,
      bavul: list(raw.bavul).map(function (c) {
        return {
          kategori: text(c && c.kategori) || "Diğer",
          esyalar: list(c && c.esyalar).map(text).filter(Boolean).map(function (t) { return { ad: t, ok: false }; })
        };
      }).filter(function (c) { return c.esyalar.length; }),
      butce: list(raw.butce).map(function (b) {
        var a = amount(b && b.min), z = amount(b && b.max);
        var lo = Math.min(a, z || a), hi = Math.max(a, z);
        return { kalem: text(b && b.kalem), min: lo, max: hi, deger: Math.round((lo + hi) / 2) };
      }).filter(function (b) { return b.kalem; }),
      ipuclari: list(raw.ipuclari).map(text).filter(Boolean),
      genelNot: ""
    };
  }

  /* ---------- rendering ---------- */
  function tabList() {
    var tabs = state.plan.gunler.map(function (g, i) { return { id: "day" + i, label: (i + 1) + ". Gün" }; });
    tabs.push({ id: "pack", label: "🎒 Bavul" }, { id: "money", label: "💰 Bütçe" }, { id: "info", label: "📝 Notlar" });
    return tabs;
  }

  function panel(id, html) {
    return '<div class="panel card" role="tabpanel" id="panel-' + id + '" aria-labelledby="tab-' + id + '" tabindex="0"' +
      (state.activeTab === id ? "" : " hidden") + ">" + html + "</div>";
  }

  function noteBox(id, label, value) {
    return '<label for="' + id + '">' + label + '</label><textarea class="note" id="' + id + '" data-note="' + id + '" maxlength="2000">' +
      esc(value) + '</textarea><div class="print-note">' + esc(value) + "</div>";
  }

  function dayPanel(g, i) {
    var date = dayDate(state.meta.start, i);
    var html = "<h3>" + (i + 1) + ". Gün" + (g.tema ? " · " + esc(g.tema) : "") + "</h3>" +
      '<div class="muted small">' + esc([date, g.bolge].filter(Boolean).join(" · ")) + "</div>";
    SLOTS.forEach(function (s) {
      var x = g[s[0]];
      html += '<div class="slot"><h4>' + s[1] + "</h4><strong>" + esc(x.etkinlik) + "</strong><p>" + esc(x.aciklama) + "</p>" +
        (x.maliyet ? '<span class="pill">Maliyet: ' + esc(x.maliyet) + "</span>" : "") + "</div>";
    });
    if (g.ulasim) html += '<div class="transport">🚌 <strong>Ulaşım:</strong> ' + esc(g.ulasim) + "</div>";
    return panel("day" + i, html + noteBox("note-" + i, (i + 1) + ". gün notların", g.not));
  }

  function packPanel() {
    var html = "<h3>Bavul listesi</h3><div class='muted small' id='pack-count'></div><progress id='pack-bar' max='1' value='0' aria-label='Hazırlanan eşya oranı'></progress><div class='pack'>";
    state.plan.bavul.forEach(function (c, ci) {
      html += "<div><h4>" + esc(c.kategori) + "</h4><ul>" + c.esyalar.map(function (it, ii) {
        var ref = ci + ":" + ii;
        return '<li><label><input type="checkbox" data-item="' + ref + '"' + (it.ok ? " checked" : "") + "><span>" + esc(it.ad) + "</span></label>" +
          (it.eklenen ? '<button type="button" class="remove" data-remove="' + ref + '" aria-label="' + esc(it.ad) + ' eşyasını sil">×</button>' : "") + "</li>";
      }).join("") + "</ul></div>";
    });
    html += "</div><form class='add' id='add-form'><input id='add-item' maxlength='60' placeholder='Kendi eşyanı ekle' aria-label='Kendi eşyanı ekle'><button class='btn ghost' type='submit'>Ekle</button></form>";
    return panel("pack", html);
  }

  function budgetTotals() {
    return state.plan.butce.reduce(function (t, b) {
      t.min += b.min; t.max += b.max; t.value += b.deger; return t;
    }, { min: 0, max: 0, value: 0 });
  }

  function moneyPanel() {
    var t = budgetTotals();
    var html = "<h3>Tahmini bütçe</h3><p class='muted small'>Tutarlar grubun tamamı içindir ve şehirler arası ulaşım hariçtir. Yapay zekânın kaba tahminidir; güncel fiyatlarla değiştirebilirsin.</p>";
    if (!state.plan.butce.length) html += "<p>Bütçe tahmini üretilemedi.</p>";
    state.plan.butce.forEach(function (b, i) {
      html += '<div class="money"><label for="money-' + i + '">' + esc(b.kalem) + '<div class="muted small">Tahmin: ' + tl(b.min) + " – " + tl(b.max) +
        '</div></label><input id="money-' + i + '" type="number" min="0" step="100" inputmode="numeric" data-money="' + i + '" value="' + b.deger + '"></div>';
    });
    html += '<div class="total">Toplam: <span id="total">' + tl(t.value) + "</span></div>" +
      '<div class="muted small">Tahmin aralığı: ' + tl(t.min) + " – " + tl(t.max) + " · Kişi başı: <span id='per-person'>" + tl(t.value / state.meta.people) + "</span></div>";
    return panel("money", html);
  }

  function infoPanel() {
    var tips = state.plan.ipuclari.length ? "<ul>" + state.plan.ipuclari.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "";
    return panel("info", "<h3>İpuçları ve notlar</h3>" + tips + noteBox("note-general", "Genel notların (rezervasyon kodu, adres, telefon…)", state.plan.genelNot));
  }

  function metaLine() {
    var m = state.meta;
    return [m.destination, m.days + " gün", m.start ? formatDate(m.start) : "", m.travelers + " (" + m.people + " kişi)", "Bütçe: " + m.budget, "Tempo: " + m.pace]
      .filter(Boolean).join(" · ");
  }

  function render() {
    var p = state.plan;
    var tabs = tabList();
    if (!tabs.some(function (t) { return t.id === state.activeTab; })) state.activeTab = "day0";
    result.innerHTML =
      '<div class="card summary"><h2>' + esc(p.baslik) + '</h2><div class="muted small">' + esc(metaLine()) + "</div><p>" + esc(p.ozet) + "</p>" +
      (p.mevsim ? '<span class="pill">🌤️ ' + esc(p.mevsim) + "</span>" : "") +
      '<div class="alert info">Açılış saatleri, fiyatlar ve seferler değişebilir; gitmeden önce doğrula.</div>' +
      '<div class="row toolbar actions"><button type="button" class="btn" data-action="md">⬇️ .md indir</button>' +
      '<button type="button" class="btn ghost" data-action="copy">Kopyala</button>' +
      '<button type="button" class="btn ghost" data-action="print">🖨️ Yazdır / PDF</button>' +
      '<button type="button" class="btn ghost" data-action="clear">Planı sil</button></div></div>' +
      '<div class="tabs" role="tablist" aria-label="Plan bölümleri">' + tabs.map(function (t) {
        var on = t.id === state.activeTab;
        return '<button type="button" class="tab" role="tab" id="tab-' + t.id + '" data-tab="' + t.id + '" aria-controls="panel-' + t.id +
          '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '">' + t.label + "</button>";
      }).join("") + "</div>" +
      p.gunler.map(dayPanel).join("") + packPanel() + moneyPanel() + infoPanel();
    updatePackCount();
  }

  function selectTab(id, focus) {
    state.activeTab = id;
    result.querySelectorAll('[role="tab"]').forEach(function (t) {
      var on = t.dataset.tab === id;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    result.querySelectorAll('[role="tabpanel"]').forEach(function (el) { el.hidden = el.id !== "panel-" + id; });
    persist();
  }

  function updatePackCount() {
    var total = 0, done = 0;
    state.plan.bavul.forEach(function (c) { c.esyalar.forEach(function (i) { total++; if (i.ok) done++; }); });
    $("pack-count").textContent = done + " / " + total + " eşya hazır";
    $("pack-bar").value = total ? done / total : 0;
  }

  /* ---------- export ---------- */
  function toMarkdown() {
    var p = state.plan, t = budgetTotals();
    var out = ["# " + p.baslik, "", metaLine(), "", p.ozet, ""];
    if (p.mevsim) out.push("Mevsim: " + p.mevsim, "");
    p.gunler.forEach(function (g, i) {
      var date = dayDate(state.meta.start, i);
      out.push("## " + (i + 1) + ". Gün" + (g.tema ? " · " + g.tema : ""), "");
      if (date || g.bolge) out.push("_" + [date, g.bolge].filter(Boolean).join(" · ") + "_", "");
      SLOTS.forEach(function (s) {
        var x = g[s[0]];
        out.push("- **" + s[1] + ":** " + x.etkinlik + (x.aciklama ? ". " + x.aciklama : "") + (x.maliyet ? " (maliyet: " + x.maliyet + ")" : ""));
      });
      if (g.ulasim) out.push("- **Ulaşım:** " + g.ulasim);
      if (g.not.trim()) out.push("", "**Notum:** " + g.not.trim());
      out.push("");
    });
    out.push("## Bavul listesi", "");
    p.bavul.forEach(function (c) {
      out.push("### " + c.kategori, "");
      c.esyalar.forEach(function (i) { out.push("- [" + (i.ok ? "x" : " ") + "] " + i.ad); });
      out.push("");
    });
    out.push("## Tahmini bütçe (grup toplamı, şehirler arası ulaşım hariç)", "", "| Kalem | Tutar |", "|---|---|");
    p.butce.forEach(function (b) { out.push("| " + b.kalem.replace(/\|/g, "/") + " | " + tl(b.deger) + " |"); });
    out.push("| **Toplam** | **" + tl(t.value) + "** |", "");
    if (p.ipuclari.length) out.push("## İpuçları", "", p.ipuclari.map(function (x) { return "- " + x; }).join("\n"), "");
    if (p.genelNot.trim()) out.push("## Notlarım", "", p.genelNot.trim(), "");
    out.push("---", "Yapay zekâ ile hazırlandı. Açılış saatlerini, fiyatları ve seferleri resmi kaynaklardan doğrulayın.");
    return out.join("\n");
  }

  function fileName() {
    var map = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u" };
    var s = state.meta.destination.toLocaleLowerCase("tr-TR").replace(/[çğıöşü]/g, function (c) { return map[c]; })
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return (s || "gezi") + "-plani.md";
  }

  /* ---------- events ---------- */
  form.addEventListener("input", function (e) {
    if (e.target.id === "start" || e.target.id === "end") syncDays();
    if (e.target.id === "days") $("end").value = "";
    e.target.removeAttribute("aria-invalid");
    save(KEY_FORM, readForm());
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var data = readForm();
    var bad = validate(data);
    if (bad) {
      $("error").innerHTML = '<div class="alert err">' + esc(bad[1]) + "</div>";
      $(bad[0]).setAttribute("aria-invalid", "true");
      $(bad[0]).focus();
      return;
    }
    var edited = state && (state.plan.genelNot || state.plan.gunler.some(function (g) { return g.not; }) ||
      state.plan.bavul.some(function (c) { return c.esyalar.some(function (i) { return i.ok || i.eklenen; }); }));
    if (edited && !confirm("Yeni plan, mevcut planın notlarını ve işaretlerini silecek. Devam edilsin mi?")) return;
    save(KEY_FORM, data);
    $("status").textContent = "Plan hazırlanıyor, bu işlem bir dakikaya kadar sürebilir.";
    window.Lab.busy($("submit"), async function () {
      var days = clamp(data.days, 1, MAX_DAYS, 3);
      var raw = await window.Lab.aiJSON(SLUG, buildInput(data));
      var plan = normalize(raw, days);
      data.days = days;
      data.people = clamp(data.people, 1, 20, 1);
      state = { plan: plan, meta: data, activeTab: "day0" };
      persist();
      render();
      $("status").textContent = "Plan hazır.";
      result.scrollIntoView({ behavior: "smooth", block: "start" });
    }, $("error")).then(function () {
      if ($("error").textContent) $("status").textContent = "";
    });
  });

  $("sample").addEventListener("click", function () {
    var start = new Date();
    start.setDate(start.getDate() + 14);
    var end = new Date(start);
    end.setDate(end.getDate() + 2);
    var iso = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    fillForm({
      destination: "Eskişehir", start: iso(start), end: iso(end), days: 3, season: "", travelers: "Çocuklu aile", people: 3,
      budget: "Orta", pace: "Sakin", extra: "Araç yok, toplu taşıma kullanacağız. 6 yaşında bir çocuk var.",
      interests: ["Tarih ve müze", "Çocuk etkinlikleri", "Bilim ve teknoloji", "Yeme içme"]
    });
    $("error").innerHTML = "";
    save(KEY_FORM, readForm());
    $("submit").focus();
  });

  result.addEventListener("click", async function (e) {
    var el = e.target.closest("button");
    if (!el) return;
    if (el.dataset.tab) selectTab(el.dataset.tab);
    else if (el.dataset.remove) {
      var ref = el.dataset.remove.split(":");
      state.plan.bavul[ref[0]].esyalar.splice(ref[1], 1);
      if (!state.plan.bavul[ref[0]].esyalar.length) state.plan.bavul.splice(ref[0], 1);
      persist(); render(); $("add-item").focus();
    } else if (el.dataset.action === "md") window.Lab.download(fileName(), toMarkdown(), "text/markdown;charset=utf-8");
    else if (el.dataset.action === "copy") {
      var ok = await window.Lab.copy(toMarkdown());
      el.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
      setTimeout(function () { el.textContent = "Kopyala"; }, 1800);
    } else if (el.dataset.action === "print") window.print();
    else if (el.dataset.action === "clear" && confirm("Kayıtlı plan, notlar ve bavul listesi silinsin mi?")) {
      state = null;
      result.innerHTML = "";
      try { localStorage.removeItem(KEY_PLAN); } catch (err) { /* storage unavailable */ }
      $("destination").focus();
    }
  });

  result.addEventListener("keydown", function (e) {
    if (!e.target.dataset.tab) return;
    var ids = tabList().map(function (t) { return t.id; });
    var i = ids.indexOf(e.target.dataset.tab);
    var next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    selectTab(ids[(next + ids.length) % ids.length], true);
  });

  result.addEventListener("input", function (e) {
    var t = e.target;
    if (t.dataset.note) {
      if (t.dataset.note === "note-general") state.plan.genelNot = t.value;
      else state.plan.gunler[Number(t.dataset.note.split("-")[1])].not = t.value;
      t.nextElementSibling.textContent = t.value;
    } else if (t.dataset.item) {
      var ref = t.dataset.item.split(":");
      state.plan.bavul[ref[0]].esyalar[ref[1]].ok = t.checked;
      updatePackCount();
    } else if (t.dataset.money) {
      state.plan.butce[Number(t.dataset.money)].deger = Math.max(0, Number(t.value) || 0);
      var sum = budgetTotals().value;
      $("total").textContent = tl(sum);
      $("per-person").textContent = tl(sum / state.meta.people);
    } else return;
    persist();
  });

  result.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("add-item").value.trim();
    if (!name) return;
    var cat = state.plan.bavul.filter(function (c) { return c.kategori === "Eklediklerim"; })[0];
    if (!cat) state.plan.bavul.push(cat = { kategori: "Eklediklerim", esyalar: [] });
    cat.esyalar.push({ ad: name, ok: false, eklenen: true });
    persist(); render(); $("add-item").focus();
  });

  /* ---------- restore ---------- */
  var savedForm = load(KEY_FORM);
  if (savedForm) fillForm(savedForm);
  var saved = load(KEY_PLAN);
  if (saved && saved.plan && Array.isArray(saved.plan.gunler) && saved.meta) {
    state = saved;
    try { render(); } catch (e) { state = null; result.innerHTML = ""; }
  }
})();
