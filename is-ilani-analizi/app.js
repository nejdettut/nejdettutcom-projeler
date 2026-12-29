(function () {
  "use strict";
  var SLUG = "is-ilani-analizi";
  var LIST_KEY = "lab:" + SLUG + ":list";
  var DRAFT_KEY = "lab:" + SLUG + ":draft";
  var MAX_SAVED = 20;
  var FIELDS = ["title", "company", "ad", "skills", "experience"];
  var esc = Lab.esc;
  var $ = function (id) { return document.getElementById(id); };

  var STATUS = {
    var: { label: "Var", icon: "✓", cls: "good", weight: 1 },
    kismen: { label: "Kısmen", icon: "◐", cls: "mid", weight: 0.5 },
    yok: { label: "Yok", icon: "✕", cls: "bad", weight: 0 }
  };
  var LEVEL = { yuksek: { label: "Yüksek risk", cls: "bad" }, orta: { label: "Dikkat", cls: "mid" }, dusuk: { label: "Düşük", cls: "info" } };

  var SAMPLE = {
    title: "Junior Front-End Geliştirici",
    company: "Örnek Yazılım A.Ş.",
    ad: "Dinamik ve genç ekibimize Junior Front-End Geliştirici arıyoruz.\n\nGörevler:\n- React ile web arayüzleri geliştirmek\n- REST API entegrasyonu yapmak\n- Tasarımcılarla birlikte çalışmak, kod incelemelerine katılmak\n\nAranan nitelikler:\n- HTML, CSS, JavaScript bilgisi (zorunlu)\n- En az 2 yıl React deneyimi (zorunlu)\n- Git kullanımı\n- Tercihen TypeScript ve test yazma deneyimi\n- İyi derecede İngilizce\n- Yoğun tempoya ayak uydurabilecek, esnek çalışma saatlerine uyumlu\n- Gerektiğinde hafta sonu çalışabilecek\n\nSunduklarımız: Aile ortamı, kariyer fırsatı, performansa göre ücret.\nÇalışma şekli: Ankara, ofisten.",
    skills: "HTML, CSS, JavaScript, React (temel, 6 ay), Git ve GitHub, İngilizce B1, ekip çalışması, hızlı öğrenme",
    experience: "Bilgisayar programcılığı ön lisans mezunu. 4 ay web stajı. İki kişisel proje: React ile yapılacaklar uygulaması ve hava durumu sitesi."
  };

  var current = null;

  function readStore(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function loadList() {
    var list = readStore(LIST_KEY, []);
    if (!Array.isArray(list)) return [];
    return list.filter(function (r) { return r && r.id && r.data; }).map(function (r) {
      try { r.data = normalize(r.data); return r; } catch (e) { return null; }
    }).filter(Boolean);
  }

  /* ---------- AI answer → safe, predictable shape ---------- */
  function str(v) { return typeof v === "string" || typeof v === "number" ? String(v).trim() : ""; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function strings(v) { return arr(v).map(str).filter(Boolean); }
  function key(v, map, fallback) {
    var k = str(v).toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o");
    return Object.prototype.hasOwnProperty.call(map, k) ? k : fallback;
  }
  function objects(v, shape) {
    return arr(v).map(function (x) {
      if (typeof x === "string") { var o = {}; o[shape[0]] = x; x = o; }
      var out = {};
      shape.forEach(function (f) { out[f] = str(x && x[f]); });
      return out;
    }).filter(function (o) { return o[shape[0]]; });
  }
  function normalize(raw) {
    raw = raw || {};
    if (raw.hata) throw new Error(str(raw.hata));
    var table = objects(raw.eslesme, ["beceri", "tur", "durum", "aciklama"]).map(function (m) {
      m.tur = /tercih/i.test(m.tur) ? "tercih" : "zorunlu";
      m.durum = key(m.durum, STATUS, "yok");
      return m;
    });
    var score = parseFloat(str(raw.puan));
    if (!isFinite(score)) {
      var total = 0, got = 0;
      table.forEach(function (m) { var w = m.tur === "zorunlu" ? 2 : 1; total += w; got += w * STATUS[m.durum].weight; });
      score = total ? got / total * 100 : NaN;
    }
    var data = {
      pozisyon: str(raw.pozisyon),
      ozet: str(raw.ozet),
      puan: isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0,
      puanGerekcesi: str(raw.puanGerekcesi),
      zorunlu: strings(raw.zorunlu),
      tercih: strings(raw.tercih),
      gizliBeklentiler: objects(raw.gizliBeklentiler, ["ifade", "anlam"]),
      uyarilar: objects(raw.uyarilar, ["baslik", "kanit", "seviye"]).map(function (u) { u.seviye = key(u.seviye, LEVEL, "orta"); return u; }),
      eslesme: table,
      eksikler: objects(raw.eksikler, ["beceri", "oneri", "sure"]),
      mulakat: objects(raw.mulakat, ["soru", "ipucu"]),
      isvereneSorular: strings(raw.isvereneSorular)
    };
    if (!data.ozet && !data.eslesme.length) throw new Error("Yapay zekâ eksik bir yanıt döndürdü, tekrar dene.");
    return data;
  }

  function verdict(score) {
    if (score >= 75) return { cls: "good", text: "Güçlü uyum: başvurmaya değer." };
    if (score >= 50) return { cls: "mid", text: "Orta uyum: eksiklerini kapatarak veya vurgulayarak başvurabilirsin." };
    return { cls: "bad", text: "Zayıf uyum: önce temel eksiklere çalışman iyi olur." };
  }
  function mustStats(d) {
    var must = d.eslesme.filter(function (m) { return m.tur === "zorunlu"; });
    return { total: must.length, have: must.filter(function (m) { return m.durum === "var"; }).length };
  }
  function recordName(r) { return r.title || r.data.pozisyon || "Adsız ilan"; }

  /* ---------- rendering ---------- */
  function gauge(score) {
    var v = verdict(score);
    return '<svg class="gauge ' + v.cls + '" viewBox="0 0 200 120" role="img" aria-label="Uygunluk puanı 100 üzerinden ' + score + '">' +
      '<path d="M18 104 A82 82 0 0 1 182 104" fill="none" stroke="var(--line)" stroke-width="18" stroke-linecap="round"/>' +
      (score ? '<path d="M18 104 A82 82 0 0 1 182 104" pathLength="100" fill="none" style="stroke:var(--c)" stroke-width="18" stroke-linecap="round" stroke-dasharray="' + score + ' 200"/>' : "") +
      '<text x="100" y="92" text-anchor="middle" font-size="44" font-weight="800">' + score + '</text>' +
      '<text x="100" y="114" text-anchor="middle" font-size="12">/ 100</text></svg>';
  }
  function card(title, body) { return body ? '<div class="card"><h3>' + title + "</h3>" + body + "</div>" : ""; }
  function list(tag, items) { return items.length ? "<" + tag + ' class="plain">' + items.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</" + tag + ">" : ""; }

  /* Chip colour follows the match table; a skill missing from the table stays neutral. */
  function chips(names, table) {
    if (!names.length) return '<p class="muted small">Belirtilmemiş.</p>';
    var low = function (s) { return s.toLocaleLowerCase("tr"); };
    return '<ul class="chips">' + names.map(function (n) {
      var hit = table.filter(function (m) { return low(m.beceri) === low(n); })[0];
      var s = hit ? STATUS[hit.durum] : { icon: "•", cls: "info", label: "Belirsiz" };
      return '<li class="chip ' + s.cls + '"><span aria-hidden="true">' + s.icon + "</span>" + esc(n) + '<span class="sr-only"> (' + s.label + ")</span></li>";
    }).join("") + "</ul>";
  }

  function render(record) {
    current = record;
    var d = record.data, v = verdict(d.puan), m = mustStats(d);
    var html = '<div class="stack">';
    html += '<div class="card"><div class="score">' + gauge(d.puan) + '<div class="score-info">' +
      "<h2>" + esc(recordName(record)) + "</h2>" +
      (record.company ? '<p class="muted small">' + esc(record.company) + "</p>" : "") +
      '<p><span class="chip ' + v.cls + '">' + v.text + "</span></p>" +
      "<p>" + esc(d.puanGerekcesi) + "</p>" +
      '<div class="stats"><span class="pill">Zorunlu becerilerde tam eşleşme: ' + m.have + "/" + m.total + "</span>" +
      '<span class="pill">Uyarı işareti: ' + d.uyarilar.length + "</span></div></div></div>" +
      '<div class="row no-print" style="margin-top:16px">' +
      '<button type="button" class="btn ghost sm" data-act="copy">Raporu kopyala</button>' +
      '<button type="button" class="btn ghost sm" data-act="md">.md indir</button>' +
      '<button type="button" class="btn ghost sm" data-act="csv">Tabloyu .csv indir</button>' +
      '<button type="button" class="btn ghost sm" data-act="print">Yazdır / PDF</button></div></div>';

    html += card("Rolün özeti", d.ozet ? "<p>" + esc(d.ozet) + "</p>" : "");

    html += '<div class="card"><h3>Aranan beceriler</h3><p class="small muted legend">✓ sende var · ◐ kısmen · ✕ eksik</p>' +
      '<div class="grid grid-2"><div><h3>Olmazsa olmaz</h3>' + chips(d.zorunlu, d.eslesme) + "</div>" +
      "<div><h3>Olsa iyi olur</h3>" + chips(d.tercih, d.eslesme) + "</div></div></div>";

    if (d.eslesme.length) {
      html += card("Beceri eşleştirme tablosu", '<div class="table-wrap"><table class="match"><thead><tr><th>Beceri</th><th>Tür</th><th>Durum</th><th>Açıklama</th></tr></thead><tbody>' +
        d.eslesme.map(function (r) {
          var s = STATUS[r.durum];
          return '<tr><td data-label="Beceri"><strong>' + esc(r.beceri) + '</strong></td><td data-label="Tür">' + (r.tur === "zorunlu" ? "Zorunlu" : "Tercih") +
            '</td><td data-label="Durum"><span class="chip ' + s.cls + '">' + s.icon + " " + s.label + '</span></td><td data-label="Açıklama">' + esc(r.aciklama) + "</td></tr>";
        }).join("") + "</tbody></table></div>");
    }

    html += card("Uyarı işaretleri", d.uyarilar.length
      ? '<ul class="items">' + d.uyarilar.map(function (u) {
          var l = LEVEL[u.seviye];
          return '<li class="flag ' + l.cls + '"><strong>' + esc(u.baslik) + '</strong><span class="chip ' + l.cls + '">' + l.label + '</span><div class="small">' + esc(u.kanit) + "</div></li>";
        }).join("") + '</ul><p class="small muted">Bunlar ilan metninden yapılan yorumlardır, kesin hüküm değildir. Görüşmede netleştir.</p>'
      : '<p class="muted">İlan metninde belirgin bir uyarı işareti bulunmadı.</p>');

    html += card("Satır arasındaki beklentiler", d.gizliBeklentiler.length
      ? '<ul class="items">' + d.gizliBeklentiler.map(function (g) { return "<li><strong>“" + esc(g.ifade) + "”</strong>" + esc(g.anlam) + "</li>"; }).join("") + "</ul>" : "");

    html += card("Eksiklerin ve nasıl kapatırsın", d.eksikler.length
      ? '<ul class="items">' + d.eksikler.map(function (g) {
          return "<li><strong>" + esc(g.beceri) + "</strong>" + esc(g.oneri) + (g.sure ? '<div><span class="pill">Tahmini süre: ' + esc(g.sure) + "</span></div>" : "") + "</li>";
        }).join("") + "</ul>" : "");

    html += card("Gelebilecek mülakat soruları", d.mulakat.map(function (q, i) {
      return "<details><summary>" + (i + 1) + ". " + esc(q.soru) + '</summary><p class="small">' + esc(q.ipucu || "Kendi deneyiminden somut bir örnekle yanıtla.") + "</p></details>";
    }).join(""));

    html += card("Sen işverene ne sormalısın?", list("ul", d.isvereneSorular));
    $("result").innerHTML = html + "</div>";
  }

  /* ---------- export ---------- */
  function toMarkdown(r) {
    var d = r.data, out = ["# İş İlanı Analizi: " + recordName(r)];
    if (r.company) out.push("Şirket: " + r.company);
    out.push("", "**Uygunluk puanı: " + d.puan + "/100**", d.puanGerekcesi, "", "## Rolün özeti", d.ozet);
    function section(title, lines) { if (lines.length) out.push.apply(out, ["", "## " + title].concat(lines)); }
    var bullet = function (s) { return "- " + s; };
    section("Olmazsa olmaz beceriler", d.zorunlu.map(bullet));
    section("Olsa iyi olur", d.tercih.map(bullet));
    section("Beceri eşleştirme", d.eslesme.map(function (m) { return "- " + m.beceri + " (" + (m.tur === "zorunlu" ? "zorunlu" : "tercih") + "): " + STATUS[m.durum].label + (m.aciklama ? " — " + m.aciklama : ""); }));
    section("Uyarı işaretleri", d.uyarilar.map(function (u) { return "- [" + LEVEL[u.seviye].label + "] " + u.baslik + ": " + u.kanit; }));
    section("Satır arasındaki beklentiler", d.gizliBeklentiler.map(function (g) { return "- \"" + g.ifade + "\": " + g.anlam; }));
    section("Eksikler ve öneriler", d.eksikler.map(function (g) { return "- " + g.beceri + ": " + g.oneri + (g.sure ? " (" + g.sure + ")" : ""); }));
    section("Mülakat soruları", d.mulakat.map(function (q, i) { return (i + 1) + ". " + q.soru + (q.ipucu ? " — İpucu: " + q.ipucu : ""); }));
    section("İşverene sorulacaklar", d.isvereneSorular.map(bullet));
    return out.join("\n") + "\n";
  }
  /* Semicolon + BOM so Turkish Excel opens it correctly; formula-like cells are neutralised. */
  function toCsv(r) {
    var cell = function (v) { v = String(v); if (/^\s*[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var rows = [["Beceri", "Tür", "Durum", "Açıklama"]].concat(r.data.eslesme.map(function (m) {
      return [m.beceri, m.tur === "zorunlu" ? "Zorunlu" : "Tercih", STATUS[m.durum].label, m.aciklama];
    }));
    return "\uFEFF" + rows.map(function (row) { return row.map(cell).join(";"); }).join("\r\n");
  }

  $("result").addEventListener("click", async function (e) {
    var btn = e.target.closest("button[data-act]");
    if (!btn || !current) return;
    var act = btn.getAttribute("data-act");
    if (act === "copy") {
      var ok = await Lab.copy(toMarkdown(current));
      btn.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
      setTimeout(function () { btn.textContent = "Raporu kopyala"; }, 1800);
    } else if (act === "md") Lab.download("ilan-analizi.md", toMarkdown(current), "text/markdown;charset=utf-8");
    else if (act === "csv") Lab.download("beceri-eslesme.csv", toCsv(current), "text/csv;charset=utf-8");
    else window.print();
  });

  window.addEventListener("beforeprint", function () {
    Array.prototype.forEach.call(document.querySelectorAll("#result details"), function (d) { d.open = true; });
  });

  /* ---------- saved ads and comparison ---------- */
  function selectedIds() {
    return Array.prototype.map.call(document.querySelectorAll("#savedList input:checked"), function (c) { return c.value; });
  }
  function updateCompareBtn() {
    var n = selectedIds().length;
    $("compareBtn").disabled = n < 2 || n > 4;
    $("compareBtn").textContent = n ? "Karşılaştır (" + n + ")" : "Karşılaştır";
  }
  function renderSaved(records) {
    records = records || loadList();
    $("compare").innerHTML = "";
    $("savedList").innerHTML = records.length ? records.map(function (r) {
      var v = verdict(r.data.puan), name = esc(recordName(r)), id = esc(r.id);
      return '<li><input type="checkbox" value="' + id + '" id="c-' + id + '"><div class="name"><label for="c-' + id + '">' + name + "</label>" +
        '<div class="small muted">' + (r.company ? esc(r.company) + " · " : "") + new Date(r.date).toLocaleDateString("tr-TR") + "</div></div>" +
        '<span class="chip ' + v.cls + '">' + r.data.puan + "/100</span>" +
        '<button type="button" class="btn ghost sm" data-open="' + id + '" aria-label="' + name + ' analizini aç">Aç</button>' +
        '<button type="button" class="btn ghost sm" data-del="' + id + '" aria-label="' + name + ' analizini sil">Sil</button></li>';
    }).join("") : '<li class="empty">Henüz kayıtlı ilan yok. İlk analizin burada görünecek.</li>';
    updateCompareBtn();
  }

  function renderCompare() {
    var ids = selectedIds();
    var records = loadList().filter(function (r) { return ids.indexOf(r.id) > -1; });
    if (records.length < 2) return;
    records.sort(function (a, b) { return b.data.puan - a.data.puan; });
    function row(label, fn) { return '<tr><th scope="row">' + label + "</th>" + records.map(function (r) { return "<td>" + fn(r.data) + "</td>"; }).join("") + "</tr>"; }
    var joined = function (a) { return a.length ? a.map(esc).join(", ") : "—"; };
    $("compare").innerHTML = '<div class="table-wrap" tabindex="0" role="region" aria-label="İlan karşılaştırma"><table class="match cmp"><tbody>' +
      '<tr><th scope="row">İlan</th>' + records.map(function (r) { return "<td><strong>" + esc(recordName(r)) + '</strong><div class="small muted">' + esc(r.company) + "</div></td>"; }).join("") + "</tr>" +
      row("Puan", function (d) { return '<span class="chip ' + verdict(d.puan).cls + '">' + d.puan + "/100</span>"; }) +
      row("Zorunlu eşleşme", function (d) { var m = mustStats(d); return m.have + "/" + m.total; }) +
      row("Uyarılar", function (d) { return joined(d.uyarilar.map(function (u) { return u.baslik; })); }) +
      row("Eksikler", function (d) { return joined(d.eksikler.map(function (g) { return g.beceri; })); }) +
      "</tbody></table></div>";
  }

  $("savedList").addEventListener("change", function () { $("compare").innerHTML = ""; updateCompareBtn(); });
  $("savedList").addEventListener("click", function (e) {
    var open = e.target.closest("[data-open]"), del = e.target.closest("[data-del]");
    if (open) {
      var r = loadList().filter(function (x) { return x.id === open.getAttribute("data-open"); })[0];
      if (r) { render(r); $("result").scrollIntoView({ behavior: "smooth" }); $("result").focus({ preventScroll: true }); }
    } else if (del && confirm("Bu analiz silinsin mi?")) {
      var id = del.getAttribute("data-del");
      var rest = loadList().filter(function (x) { return x.id !== id; });
      writeStore(LIST_KEY, rest);
      if (current && current.id === id) { current = null; $("result").innerHTML = ""; }
      renderSaved(rest);
    }
  });
  $("compareBtn").addEventListener("click", renderCompare);

  /* ---------- form ---------- */
  function values() {
    var o = {};
    FIELDS.forEach(function (f) { o[f] = $(f).value.trim(); });
    return o;
  }
  function updateCounts() {
    ["ad", "skills", "experience"].forEach(function (f) { $(f + "Count").textContent = $(f).value.length + "/" + $(f).maxLength; });
  }
  function fill(o) {
    FIELDS.forEach(function (f) { $(f).value = str(o[f]).slice(0, $(f).maxLength > 0 ? $(f).maxLength : 200); });
    updateCounts();
  }
  function buildInput(o) {
    return ["Pozisyon: " + (o.title || "Belirtilmedi"), "Şirket: " + (o.company || "Belirtilmedi"),
      "", "=== İŞ İLANI ===", o.ad, "", "=== ADAYIN BECERİLERİ ===", o.skills,
      "", "=== ADAYIN DENEYİMİ VE EĞİTİMİ ===", o.experience || "Belirtilmedi"].join("\n");
  }
  function showError(message) { $("error").innerHTML = '<div class="alert err">' + esc(message) + "</div>"; }

  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    if ($("analyzeBtn").disabled) return;
    var o = values();
    if (o.ad.length < 80) { showError("İlan metni çok kısa. Lütfen ilanın tamamını yapıştır (en az 80 karakter)."); $("ad").focus(); return; }
    if (o.skills.length < 3) { showError("En az bir becerini yaz."); $("skills").focus(); return; }
    Lab.busy($("analyzeBtn"), async function () {
      $("loading").hidden = false;
      $("result").innerHTML = "";
      current = null;
      $("status").textContent = "Analiz yapılıyor.";
      try {
        var data = normalize(await Lab.aiJSON(SLUG, buildInput(o)));
        var record = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: new Date().toISOString(), title: o.title, company: o.company, data: data };
        var all = [record].concat(loadList()).slice(0, MAX_SAVED);
        var saved = writeStore(LIST_KEY, all);
        render(record);
        if (saved) renderSaved(all);
        else showError("Analiz hazır ancak tarayıcı depolaması kapalı veya dolu olduğu için kaydedilemedi.");
        $("status").textContent = "Analiz hazır. Uygunluk puanı " + data.puan + ".";
        $("result").scrollIntoView({ behavior: "smooth" });
      } catch (err) {
        $("status").textContent = "";
        throw err;
      } finally {
        $("loading").hidden = true;
      }
    }, $("error"));
  });
  $("form").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("form").requestSubmit(); }
  });
  $("form").addEventListener("input", function () { updateCounts(); writeStore(DRAFT_KEY, values()); });
  function hasInput() { return FIELDS.some(function (f) { return $(f).value.trim(); }); }
  $("sampleBtn").addEventListener("click", function () {
    if (hasInput() && !confirm("Yazdıkların örnek metinle değiştirilsin mi?")) return;
    fill(SAMPLE); writeStore(DRAFT_KEY, values()); $("error").innerHTML = "";
  });
  $("clearBtn").addEventListener("click", function () {
    if (hasInput() && !confirm("Form temizlensin mi?")) return;
    fill({}); writeStore(DRAFT_KEY, values()); $("error").innerHTML = ""; $("ad").focus();
  });

  fill(readStore(DRAFT_KEY, {}) || {});
  renderSaved();
})();
