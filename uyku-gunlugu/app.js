(function () {
  "use strict";
  var KEY = "lab:uyku-gunlugu:records";
  var TARGET_KEY = "lab:uyku-gunlugu:target";
  var CSV_HEADER = ["tarih", "yatis", "kalkis", "dalma_dk", "uyanma", "kafein", "ekran_dk", "kalite", "not"];
  var WINDOW_DAYS = 14;
  var MIN_FOR_AI = 3;
  var $ = function (id) { return document.getElementById(id); };
  var records = load(KEY, []).map(normalize).filter(Boolean);
  var charts = [];
  var lastComment = "";

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v === null || (Array.isArray(fallback) && !Array.isArray(v)) ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { message("dataMsg", "Tarayıcı depolaması kullanılamıyor; kayıtlar sayfa kapanınca silinir. CSV indirmeyi unutma.", true); return false; }
  }
  function message(id, text, isError) {
    $(id).innerHTML = text ? '<div class="alert ' + (isError ? "err" : "info") + '">' + Lab.esc(text) + "</div>" : "";
  }

  /* ---------- date and time helpers ---------- */
  function pad(n) { return String(n).padStart(2, "0"); }
  function isoOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function dayNumber(iso) { var p = iso.split("-"); return Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5; }
  function isoFromDayNumber(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && isoFromDayNumber(dayNumber(s)) === s; }
  function toMinutes(t) { var m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; }
  function clock(min) { var v = ((Math.round(min) % 1440) + 1440) % 1440; return pad(Math.floor(v / 60)) + ":" + pad(v % 60); }
  // Minutes counted from the previous noon, so 23:30 and 00:30 stay one hour apart.
  function fromNoon(min) { return (min - 720 + 1440) % 1440; }
  function hours(min) { var v = Math.round(Math.abs(min)); return Math.floor(v / 60) + " sa " + pad(v % 60) + " dk"; }
  function inBed(r) { return (toMinutes(r.wake) - toMinutes(r.bed) + 1440) % 1440; }
  function duration(r) { return inBed(r) - r.latency; }
  function shortDate(iso) { var p = iso.split("-"); return p[2] + "." + p[1]; }
  function longDate(iso) { var p = iso.split("-"); return p[2] + "." + p[1] + "." + p[0]; }

  /* ---------- validation ---------- */
  function int(v, max) { var n = v === "" || v === undefined || v === null ? 0 : Number(v); return Number.isInteger(n) && n >= 0 && n <= max ? n : null; }
  function normalize(r) {
    if (!r || !isDate(String(r.date))) return null;
    var bed = toMinutes(r.bed), wake = toMinutes(r.wake);
    var latency = int(r.latency, 600), awakenings = int(r.awakenings, 30), caffeine = int(r.caffeine, 20), screen = int(r.screen, 600), quality = int(r.quality, 5);
    if (bed === null || wake === null || latency === null || awakenings === null || caffeine === null || screen === null || !quality) return null;
    var span = (wake - bed + 1440) % 1440;
    if (span < 15 || span > 18 * 60 || latency >= span) return null;
    return { date: r.date, bed: clock(bed), wake: clock(wake), latency: latency, awakenings: awakenings, caffeine: caffeine, screen: screen, quality: quality, note: String(r.note || "").slice(0, 200), demo: !!r.demo };
  }

  /* ---------- statistics ---------- */
  function sorted() { return records.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
  // Records inside the last `days` calendar days, counted back from the newest record.
  function windowed(days) {
    var all = sorted();
    if (!all.length) return [];
    var end = dayNumber(all[all.length - 1].date);
    return all.filter(function (r) { return dayNumber(r.date) > end - days; });
  }
  function mean(a) { return a.reduce(function (s, x) { return s + x; }, 0) / a.length; }
  function deviation(a) { var m = mean(a); return Math.sqrt(mean(a.map(function (x) { return (x - m) * (x - m); }))); }
  function summarize(list, targetHours) {
    var bed = list.map(function (r) { return fromNoon(toMinutes(r.bed)); });
    var wake = list.map(function (r) { return fromNoon(toMinutes(r.wake)); });
    var dur = list.map(duration);
    return {
      count: list.length,
      duration: mean(dur),
      quality: mean(list.map(function (r) { return r.quality; })),
      awakenings: mean(list.map(function (r) { return r.awakenings; })),
      bedMean: mean(bed) + 720,
      bedDev: deviation(bed),
      wakeDev: deviation(wake),
      debt: dur.reduce(function (s, d) { return s + targetHours * 60 - d; }, 0)
    };
  }
  var shownTarget = 8;
  function target() { return shownTarget; }
  function validTarget(v) { var n = Number(v); return n >= 4 && n <= 12 ? n : null; }
  function num(n) { return n.toLocaleString("tr-TR", { maximumFractionDigits: 1 }); }

  /* ---------- rendering ---------- */
  function renderStats() {
    var list = windowed(WINDOW_DAYS);
    $("habits").innerHTML = "";
    if (!list.length) {
      $("stats").innerHTML = "";
      $("statsNote").textContent = "İlk kaydını ekleyince özet burada görünecek.";
      return;
    }
    var s = summarize(list, target());
    var tiles = [
      [hours(s.duration), "Ortalama uyku"],
      [s.debt > 0 ? hours(s.debt) : "Yok", "Uyku borcu"],
      [s.count > 1 ? "±" + Math.round(s.bedDev) + " dk" : "–", "Yatış saati sapması"],
      [num(s.quality) + " / 5", "Ortalama kalite"],
      [clock(s.bedMean), "Ortalama yatış"],
      [num(s.awakenings), "Gecelik uyanma"]
    ];
    $("stats").innerHTML = tiles.map(function (t) { return '<div class="stat"><b>' + t[0] + "</b><span>" + t[1] + "</span></div>"; }).join("");
    var verdict = s.count < 2 ? "" : s.bedDev <= 30 ? " Yatış saatin oldukça düzenli." : s.bedDev <= 60 ? " Yatış saatin biraz değişken." : " Yatış saatin düzensiz.";
    $("statsNote").textContent = "Son kayda göre 14 günlük pencerede " + s.count + " gece." + verdict +
      " Uyku borcu yalnızca kayıtlı gecelerde hedef ile süre farklarının toplamıdır (fazla uyku borçtan düşülür); tahminidir.";
    renderHabits(sorted());
  }

  function renderHabits(all) {
    var lines = [];
    [["Kafein içtiğin", "içmediğin", function (r) { return r.caffeine > 0; }],
     ["30 dakikadan uzun ekrana baktığın", "30 dakika ve altında baktığın", function (r) { return r.screen > 30; }]].forEach(function (h) {
      var yes = all.filter(h[2]), no = all.filter(function (r) { return !h[2](r); });
      if (yes.length < 3 || no.length < 3) return;
      var q = function (r) { return r.quality; };
      lines.push("<li>" + h[0] + " gecelerde ortalama kalite <strong>" + num(mean(yes.map(q))) + "</strong>, " + h[1] + " gecelerde <strong>" + num(mean(no.map(q))) + "</strong>.</li>");
    });
    if (lines.length) $("habits").innerHTML = '<h3>Alışkanlık karşılaştırması</h3><ul class="small">' + lines.join("") + '</ul><p class="muted small">Tüm kayıtlardan hesaplanır; neden-sonuç ilişkisi göstermez.</p>';
  }

  function renderTable() {
    var all = sorted().reverse();
    $("listEmpty").hidden = all.length > 0;
    $("tableWrap").hidden = !all.length;
    $("exportBtn").disabled = !all.length;
    $("demoClearBtn").hidden = !all.some(function (r) { return r.demo; });
    $("rows").innerHTML = all.map(function (r) {
      return "<tr><td>" + longDate(r.date) + (r.demo ? ' <span class="pill">örnek</span>' : "") + "</td><td>" + r.bed + "</td><td>" + r.wake + "</td><td>" + hours(duration(r)) +
        "</td><td>" + r.awakenings + "</td><td>" + r.caffeine + "</td><td>" + r.screen + " dk</td><td>" + r.quality + '/5</td><td class="note" title="' + Lab.esc(r.note) + '">' + Lab.esc(r.note) +
        '</td><td><button type="button" class="link" data-edit="' + r.date + '" aria-label="' + longDate(r.date) + ' kaydını düzenle">Düzenle</button>' +
        '<button type="button" class="link del" data-del="' + r.date + '" aria-label="' + longDate(r.date) + ' kaydını sil">Sil</button></td></tr>';
    }).join("");
  }

  function renderCharts() {
    charts.forEach(function (c) { c.destroy(); });
    charts = [];
    var list = windowed(Number($("range").value));
    var ready = typeof window.Chart === "function";
    $("chartEmpty").hidden = ready && list.length > 0;
    $("charts").hidden = !(ready && list.length);
    if (!ready) { $("chartEmpty").textContent = "Grafik kütüphanesi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile; değerler aşağıdaki tabloda."; return; }
    if (!list.length) return;

    // One slot per calendar day, so missing nights show up as gaps.
    var first = dayNumber(list[0].date), last = dayNumber(list[list.length - 1].date);
    var byDate = {};
    list.forEach(function (r) { byDate[r.date] = r; });
    var labels = [], slots = [];
    for (var d = first; d <= last; d++) { var iso = isoFromDayNumber(d); labels.push(shortDate(iso)); slots.push(byDate[iso] || null); }
    var pick = function (fn) { return slots.map(function (r) { return r ? fn(r) : null; }); };

    var dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var blue = dark ? "#3987e5" : "#2a78d6", orange = dark ? "#d95926" : "#eb6834";
    var muted = dark ? "#94A3B8" : "#64748B", grid = dark ? "#1E293B" : "#E2E8F0";

    function options(y, tooltip, legend) {
      y.grid = { color: grid };
      y.ticks = Object.assign({ color: muted }, y.ticks);
      return {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: !!legend, labels: { color: muted, usePointStyle: true } },
          tooltip: { callbacks: { label: tooltip } }
        },
        scales: { x: { grid: { display: false }, ticks: { color: muted, maxRotation: 0, autoSkipPadding: 12 } }, y: y }
      };
    }
    function line(label, data, color, style) {
      return { type: "line", label: label, data: data, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 4, pointStyle: style || "circle", spanGaps: false };
    }

    var goal = target();
    charts.push(new Chart($("durationChart"), {
      data: {
        labels: labels,
        datasets: [
          { type: "line", label: "Hedef", data: labels.map(function () { return goal; }), borderColor: muted, borderDash: [6, 4], borderWidth: 2, pointRadius: 0 },
          { type: "bar", label: "Uyku", data: pick(function (r) { return duration(r) / 60; }), backgroundColor: blue, borderRadius: 4, maxBarThickness: 28 }
        ]
      },
      options: options({ beginAtZero: true, suggestedMax: 10 }, function (c) { return c.dataset.label + ": " + hours(c.parsed.y * 60); })
    }));
    charts.push(new Chart($("timeChart"), {
      data: { labels: labels, datasets: [
        line("Yatış", pick(function (r) { return fromNoon(toMinutes(r.bed)); }), blue),
        // Wake time is anchored to the bedtime of the same night so it is always later than it.
        line("Kalkış", pick(function (r) { return fromNoon(toMinutes(r.bed)) + inBed(r); }), orange, "rectRot")
      ] },
      options: options({ reverse: true, grace: "8%", ticks: { stepSize: 120, callback: function (v) { return clock(v + 720); } } },
        function (c) { return c.dataset.label + ": " + clock(c.parsed.y + 720); }, true)
    }));
    charts.push(new Chart($("qualityChart"), {
      data: { labels: labels, datasets: [line("Kalite", pick(function (r) { return r.quality; }), blue)] },
      options: options({ min: 0.5, max: 5.5, ticks: { stepSize: 0.5, autoSkip: false, callback: function (v) { return Number.isInteger(v) ? v : ""; } } }, function (c) { return "Kalite: " + c.parsed.y + "/5"; })
    }));
  }

  // Numbers only: no dates, no notes.
  function aiInput() {
    var list = windowed(WINDOW_DAYS);
    if (!list.length) return "";
    var s = summarize(list, target());
    var end = dayNumber(list[list.length - 1].date);
    return [
      "Hedef uyku (saat): " + target(),
      "Kayıtlı gece: " + s.count + " / " + WINDOW_DAYS,
      "Ortalama uyku (dk): " + Math.round(s.duration),
      "Toplam uyku borcu (dk, eksi değer fazla uyku): " + Math.round(s.debt),
      "Yatış saati standart sapması (dk): " + Math.round(s.bedDev),
      "Kalkış saati standart sapması (dk): " + Math.round(s.wakeDev),
      "Ortalama kalite (1-5): " + s.quality.toFixed(1),
      "",
      "gün_farkı;yatış;kalkış;uyku_dk;dalma_dk;uyanma;kafein_bardak;ekran_dk;kalite"
    ].concat(list.map(function (r) {
      return [dayNumber(r.date) - end, r.bed, r.wake, duration(r), r.latency, r.awakenings, r.caffeine, r.screen, r.quality].join(";");
    })).join("\n");
  }

  function render() {
    renderStats();
    renderTable();
    renderCharts();
    $("preview").textContent = aiInput() || "Henüz veri yok.";
  }

  // Data changed: an earlier comment no longer describes it.
  function changed() {
    lastComment = "";
    $("aiResult").innerHTML = ""; $("aiErr").innerHTML = ""; $("copyBtn").hidden = true;
    save(KEY, records);
    render();
  }
  function upsert(r) {
    records = records.filter(function (x) { return x.date !== r.date; });
    records.push(r);
  }

  /* ---------- form ---------- */
  function resetForm() {
    $("entryForm").reset();
    $("date").value = isoOf(new Date());
    $("bed").value = "23:00";
    $("wake").value = "07:00";
    $("formTitle").textContent = "Gece kaydı";
  }
  $("entryForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var checked = document.querySelector('input[name="quality"]:checked');
    var r = normalize({
      date: $("date").value, bed: $("bed").value, wake: $("wake").value, latency: $("latency").value, awakenings: $("awakenings").value,
      caffeine: $("caffeine").value, screen: $("screen").value, quality: checked && checked.value, note: $("note").value.trim()
    });
    var badInput = Array.prototype.some.call(this.querySelectorAll("input"), function (i) { return i.validity.badInput; });
    if (!r || badInput) return message("formMsg", "Kontrol et: tarih ve saatler dolu olmalı, yatakta geçen süre 15 dakika ile 18 saat arasında olmalı, dalma süresi bundan kısa olmalı ve sayılar geçerli tam sayı olmalı.", true);
    if (r.date > isoOf(new Date())) return message("formMsg", "İleri tarihli kayıt eklenemez.", true);
    var existed = records.some(function (x) { return x.date === r.date; });
    upsert(r);
    changed();
    message("formMsg", longDate(r.date) + (existed ? " kaydı güncellendi: " : " kaydedildi: ") + hours(duration(r)) + " uyku.");
  });
  $("resetBtn").addEventListener("click", function () { resetForm(); message("formMsg", ""); });

  $("rows").addEventListener("click", function (e) {
    var edit = e.target.getAttribute("data-edit"), del = e.target.getAttribute("data-del");
    if (edit) {
      var r = records.filter(function (x) { return x.date === edit; })[0];
      ["date", "bed", "wake", "latency", "awakenings", "caffeine", "screen", "note"].forEach(function (k) { $(k).value = r[k]; });
      document.querySelector('input[name="quality"][value="' + r.quality + '"]').checked = true;
      $("formTitle").textContent = longDate(r.date) + " kaydını düzenliyorsun";
      message("formMsg", "");
      $("entryForm").scrollIntoView({ behavior: "smooth" });
      $("bed").focus({ preventScroll: true });
    } else if (del && confirm(longDate(del) + " kaydı silinsin mi?")) {
      records = records.filter(function (x) { return x.date !== del; });
      changed();
    }
  });

  /* ---------- demo data ---------- */
  $("demoBtn").addEventListener("click", function () {
    var beds = ["23:10", "23:30", "00:20", "22:50", "23:40", "01:15", "00:45", "23:00", "23:20", "23:50", "22:45", "00:05", "01:00", "23:15"];
    var wakes = ["07:00", "07:05", "07:00", "06:50", "07:00", "09:10", "09:00", "07:00", "06:55", "07:10", "06:45", "07:00", "08:40", "07:00"];
    var today = dayNumber(isoOf(new Date())), added = 0;
    beds.forEach(function (bed, i) {
      var date = isoFromDayNumber(today - (beds.length - 1 - i));
      if (records.some(function (x) { return x.date === date; })) return;
      var late = bed < "12:00";
      records.push(normalize({ date: date, bed: bed, wake: wakes[i], latency: late ? 30 : 15, awakenings: late ? 2 : i % 2, caffeine: late || i === 4 ? 1 : 0,
        screen: late ? 75 : i % 3 === 0 ? 45 : 20, quality: late ? 2 + (i % 2) : 4 + (i % 4 === 3 ? 1 : 0), demo: true }));
      added++;
    });
    changed();
    message("formMsg", added ? added + " örnek gece eklendi. Kendi kayıtların değiştirilmedi." : "Son 14 günün tamamı zaten dolu.");
  });
  $("demoClearBtn").addEventListener("click", function () {
    records = records.filter(function (r) { return !r.demo; });
    changed();
    message("formMsg", "Örnek veriler silindi.");
  });

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // prevent spreadsheet formula injection
    return /[";,\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(list) {
    return [CSV_HEADER.join(";")].concat(list.map(function (r) {
      return [r.date, r.bed, r.wake, r.latency, r.awakenings, r.caffeine, r.screen, r.quality, r.note].map(csvCell).join(";");
    })).join("\r\n");
  }
  function parseCsv(text) {
    text = text.replace(/^\uFEFF/, "");
    var head = text.split(/\r?\n/)[0];
    var sep = head.indexOf(";") >= 0 ? ";" : ",";
    var rows = [], row = [], cell = "", quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (c === '"' && cell === "") quoted = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ""; }); });
  }
  // Excel may rewrite ISO dates as dd.mm.yyyy when the file is saved again.
  function readDate(s) {
    var m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s.trim());
    return m ? m[3] + "-" + pad(+m[2]) + "-" + pad(+m[1]) : s.trim();
  }
  function fromCsv(text) {
    var rows = parseCsv(text);
    var head = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase(); });
    if (["tarih", "yatis", "kalkis", "kalite"].some(function (h) { return head.indexOf(h) < 0; })) throw new Error("CSV başlığı tanınmadı. Beklenen sütunlar: " + CSV_HEADER.join(", "));
    var good = [], bad = 0;
    rows.forEach(function (row) {
      var get = function (name) { var i = head.indexOf(name); return i < 0 ? "" : (row[i] || "").trim(); };
      var r = normalize({ date: readDate(get("tarih")), bed: get("yatis"), wake: get("kalkis"), latency: get("dalma_dk"), awakenings: get("uyanma"),
        caffeine: get("kafein"), screen: get("ekran_dk"), quality: get("kalite"), note: get("not").replace(/^'(?=[=+\-@\t\r])/, "") });
      if (r) good.push(r); else bad++;
    });
    return { records: good, skipped: bad };
  }
  $("exportBtn").addEventListener("click", function () {
    Lab.download("uyku-gunlugu-" + isoOf(new Date()) + ".csv", "\uFEFF" + toCsv(sorted()), "text/csv;charset=utf-8");
  });
  $("importFile").addEventListener("change", function () {
    var input = this, file = input.files[0];
    if (!file) return;
    if (file.size > 1e6) { input.value = ""; return message("dataMsg", "Dosya çok büyük (en fazla 1 MB).", true); }
    file.text().then(function (text) {
      var res = fromCsv(text);
      if (!res.records.length) throw new Error("Dosyada geçerli kayıt bulunamadı.");
      var clash = res.records.filter(function (r) { return records.some(function (x) { return x.date === r.date; }); }).length;
      if (clash && !confirm(clash + " tarihte zaten kayıt var. CSV'deki değerlerle değiştirilsin mi?")) return;
      res.records.forEach(upsert);
      changed();
      message("dataMsg", res.records.length + " kayıt yüklendi" + (res.skipped ? ", " + res.skipped + " satır geçersiz olduğu için atlandı." : "."));
    }).catch(function (e) { message("dataMsg", e.message || "Dosya okunamadı.", true); })
      .finally(function () { input.value = ""; });
  });
  document.querySelector(".filebtn").tabIndex = 0;
  document.querySelector(".filebtn").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("importFile").click(); }
  });
  $("importFile").tabIndex = -1;

  /* ---------- AI comment ---------- */
  $("aiBtn").addEventListener("click", function () {
    $("aiResult").innerHTML = ""; $("copyBtn").hidden = true; $("aiErr").innerHTML = "";
    if (windowed(WINDOW_DAYS).length < MIN_FOR_AI) return message("aiErr", "Yorum için son 14 günde en az " + MIN_FOR_AI + " gece kaydı gerekiyor.", true);
    var sent = aiInput();
    Lab.busy(this, async function () {
      var text = await Lab.ai("uyku-gunlugu", sent);
      if (!text.trim()) throw new Error("Yapay zekâdan boş yanıt geldi, tekrar dene.");
      if (sent !== aiInput()) return; // data changed while waiting
      lastComment = text;
      $("aiResult").innerHTML = Lab.md(text) + '<p class="muted small">Genel uyku hijyeni önerisidir, tıbbi tanı değildir.</p>';
      $("copyBtn").hidden = false;
    }, $("aiErr"));
  });
  $("copyBtn").addEventListener("click", async function () {
    var btn = this, ok = await Lab.copy(lastComment);
    btn.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
    setTimeout(function () { btn.textContent = "Yorumu kopyala"; }, 1800);
  });

  $("range").addEventListener("change", renderCharts);
  // Re-render while typing: doing it on blur would replace the row buttons mid-click.
  $("target").addEventListener("input", function () {
    var value = validTarget(this.value);
    if (value === null || value === shownTarget) return;
    shownTarget = value;
    save(TARGET_KEY, shownTarget);
    changed();
  });
  $("target").addEventListener("blur", function () {
    if (Number(this.value) === shownTarget) return;
    this.value = shownTarget;
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", renderCharts);

  shownTarget = validTarget(load(TARGET_KEY, 8)) || 8;
  $("target").value = shownTarget;
  $("date").max = isoOf(new Date());
  resetForm();
  render();
})();
