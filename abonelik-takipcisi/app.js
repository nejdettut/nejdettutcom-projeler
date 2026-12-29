// Abonelik ve Fatura Takipçisi — nejdettut.com Projeler Lab
(function () {
  "use strict";

  var STORE_KEY = "lab:abonelik-takipcisi:v1";
  var CATEGORIES = ["Eğlence", "Müzik", "Yazılım ve bulut", "Eğitim", "Spor ve sağlık", "Telefon ve internet", "Ev faturaları", "Sigorta", "Diğer"];
  var CYCLES = { weekly: "Haftalık", monthly: "Aylık", yearly: "Yıllık" };
  var KINDS = { subscription: "Abonelik", bill: "Fatura" };
  var PER_YEAR = { weekly: 52, monthly: 12, yearly: 1 };
  var DAY = 86400000;
  var CSV_HEAD = ["ad", "tur", "kategori", "tutar", "para_birimi", "siklik", "sonraki_odeme", "odeme_gunu", "otomatik", "kullanmiyorum"];

  /* ---------- pure helpers (date strings are YYYY-MM-DD) ---------- */

  function pad(n) { return String(n).padStart(2, "0"); }
  function toTime(iso) { var p = iso.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function toIso(t) { var d = new Date(t); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= "2000-01-01" && s <= "2100-12-31" && toIso(toTime(s)) === s; }
  function addDays(iso, n) { return toIso(toTime(iso) + n * DAY); }
  function diffDays(a, b) { return Math.round((toTime(b) - toTime(a)) / DAY); }

  /** k-th occurrence after item.date; monthly/yearly keep the original day of month, clamped to month end. */
  function occurrence(item, k) {
    if (item.cycle === "weekly") return addDays(item.date, 7 * k);
    var p = item.date.split("-");
    var months = +p[1] - 1 + k * (item.cycle === "yearly" ? 12 : 1);
    var y = +p[0] + Math.floor(months / 12), m = ((months % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + "-" + pad(m + 1) + "-" + pad(Math.min(item.day || +p[2], last));
  }

  function firstIndexFrom(item, from) {
    var k = 0;
    while (occurrence(item, k) < from) k++;
    return k;
  }

  /** Auto-renewing items roll forward; manual ones stay (and become overdue) until marked paid. */
  function nextDate(item, today) {
    return item.autoRenew ? occurrence(item, firstIndexFrom(item, today)) : item.date;
  }

  /** Payments due from today through today+days. Overdue manual items are listed separately (on their old date). */
  function upcoming(items, today, days) {
    var end = addDays(today, days), out = [];
    items.forEach(function (item) {
      if (!item.autoRenew && item.date < today) out.push({ date: item.date, item: item, overdue: true });
      for (var k = firstIndexFrom(item, today), d = occurrence(item, k); d <= end; d = occurrence(item, ++k)) {
        out.push({ date: d, item: item, overdue: false });
      }
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.item.name.localeCompare(b.item.name, "tr"); });
  }

  /** "1.234,56", "1234.56", "149,9" → number; NaN if invalid. */
  function parseAmount(s) {
    s = String(s == null ? "" : s).replace(/[\s₺$€]/g, "");
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  /** Amount in TL, or null when the exchange rate has not been entered. */
  function toTry(item, rates) {
    if (item.currency === "TRY") return item.amount;
    var r = rates[item.currency];
    return r > 0 ? item.amount * r : null;
  }

  function yearly(item, rates) {
    var v = toTry(item, rates);
    return v === null ? null : v * PER_YEAR[item.cycle];
  }

  function totals(items, rates) {
    var t = { yearly: 0, monthly: 0, saving: 0, unused: 0, missing: [], byCategory: {} };
    items.forEach(function (item) {
      if (item.unused) t.unused++;
      var y = yearly(item, rates);
      if (y === null) { if (t.missing.indexOf(item.currency) < 0) t.missing.push(item.currency); return; }
      t.yearly += y;
      if (item.unused) t.saving += y;
      t.byCategory[item.category] = (t.byCategory[item.category] || 0) + y / 12;
    });
    t.monthly = t.yearly / 12;
    return t;
  }

  /** Validate and normalise a record from the form or a backup file. Returns null if unusable. */
  function clean(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = String(raw.name || "").trim().slice(0, 60);
    var amount = typeof raw.amount === "number" ? raw.amount : parseAmount(raw.amount);
    if (!name || !(amount > 0) || amount > 1e9 || !isDate(String(raw.date))) return null;
    var dom = +String(raw.date).slice(8);
    var day = Math.floor(+raw.day);
    return {
      id: /^[\w-]{1,40}$/.test(raw.id) ? String(raw.id) : Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      name: name,
      kind: KINDS.hasOwnProperty(raw.kind) ? raw.kind : "subscription",
      category: CATEGORIES.indexOf(raw.category) >= 0 ? raw.category : "Diğer",
      amount: Math.round(amount * 100) / 100,
      currency: ["TRY", "USD", "EUR"].indexOf(raw.currency) >= 0 ? raw.currency : "TRY",
      cycle: PER_YEAR.hasOwnProperty(raw.cycle) ? raw.cycle : "monthly",
      date: String(raw.date),
      day: day >= dom && day <= 31 ? day : dom,
      autoRenew: raw.autoRenew !== false,
      unused: raw.unused === true
    };
  }

  /* ---------- ICS ---------- */

  function icsText(s) { return String(s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([;,])/g, "\\$1"); }

  /** RFC 5545: lines are folded at 75 octets without splitting a UTF-8 character. */
  function fold(line) {
    var out = "", size = 0;
    Array.from(line).forEach(function (ch) {
      var n = new TextEncoder().encode(ch).length;
      if (size + n > 75) { out += "\r\n "; size = 1; }
      out += ch; size += n;
    });
    return out;
  }

  function rrule(item) {
    if (item.cycle === "weekly") return "FREQ=WEEKLY";
    var month = +item.date.slice(5, 7);
    var day = item.day || +item.date.slice(8);
    var rule = item.cycle === "yearly" ? "FREQ=YEARLY;BYMONTH=" + month : "FREQ=MONTHLY";
    if (day <= 28) return rule + ";BYMONTHDAY=" + day;
    var days = [];
    for (var d = 28; d <= day; d++) days.push(d);
    return rule + ";BYMONTHDAY=" + days.join(",") + ";BYSETPOS=-1";
  }

  function buildIcs(items, today, remindDays, now) {
    var stamp = (now || new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    var trigger = remindDays === 0 ? "PT9H" : "-P" + (remindDays > 1 ? (remindDays - 1) + "D" : "") + "T15H";
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nejdettut.com//Abonelik Takipcisi//TR", "CALSCALE:GREGORIAN"];
    items.forEach(function (item) {
      var start = nextDate(item, today);
      var title = "Ödeme: " + item.name + " (" + formatMoney(item.amount, item.currency) + ")";
      lines.push("BEGIN:VEVENT", "UID:" + item.id + "@lab.nejdettut.com", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + start.replace(/-/g, ""), "DTEND;VALUE=DATE:" + addDays(start, 1).replace(/-/g, ""),
        "RRULE:" + rrule(item), "SUMMARY:" + icsText(title),
        "DESCRIPTION:" + icsText(KINDS[item.kind] + " · " + item.category + " · " + CYCLES[item.cycle]), "TRANSP:TRANSPARENT",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(title), "TRIGGER:" + trigger, "END:VALARM", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  /* ---------- CSV (semicolon separated, opens directly in Turkish Excel) ---------- */

  function csvCell(v) {
    v = String(v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // spreadsheet formula injection guard
    return /[";,\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function buildCsv(items) {
    var rows = items.map(function (i) {
      return [i.name, KINDS[i.kind], i.category, i.amount.toFixed(2).replace(".", ","), i.currency, CYCLES[i.cycle],
        i.date, i.day, i.autoRenew ? "evet" : "hayır", i.unused ? "evet" : "hayır"].map(csvCell).join(";");
    });
    return "\uFEFF" + [CSV_HEAD.join(";")].concat(rows).join("\r\n") + "\r\n";
  }

  function splitCsv(text, sep) {
    var rows = [], row = [], cell = "", quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += c;
      } else if (c === '"' && cell === "") quoted = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function keyOf(map, label) { return Object.keys(map).filter(function (k) { return map[k] === label; })[0]; }

  /** Excel may rewrite dates as 31.12.2026. */
  function csvDate(s) {
    var m = String(s).trim().match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    return m ? m[3] + "-" + pad(+m[2]) + "-" + pad(+m[1]) : String(s).trim();
  }

  function parseCsv(text) {
    text = text.replace(/^\uFEFF/, "");
    var first = text.split(/\r?\n/)[0];
    var rows = splitCsv(text, first.indexOf(";") >= 0 ? ";" : ",");
    var head = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase(); });
    if (head.indexOf("ad") < 0 || head.indexOf("tutar") < 0) throw new Error("CSV başlıkları tanınmadı. Bu uygulamadan indirilen biçimi kullan.");
    return rows.filter(function (r) { return r.join("").trim(); }).map(function (r) {
      var o = {};
      head.forEach(function (h, i) { o[h] = (r[i] || "").replace(/^'(?=[=+\-@\t\r])/, ""); });
      return {
        name: o.ad, kind: keyOf(KINDS, o.tur), category: o.kategori, amount: o.tutar, currency: o.para_birimi,
        cycle: keyOf(CYCLES, o.siklik), date: csvDate(o.sonraki_odeme), day: o.odeme_gunu,
        autoRenew: o.otomatik !== "hayır", unused: o.kullanmiyorum === "evet"
      };
    });
  }

  function formatMoney(n, currency) {
    return new Intl.NumberFormat("tr-TR", { style: "currency", currency: currency || "TRY" }).format(n);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { occurrence: occurrence, nextDate: nextDate, upcoming: upcoming, parseAmount: parseAmount, totals: totals, clean: clean, buildIcs: buildIcs, buildCsv: buildCsv, parseCsv: parseCsv, rrule: rrule };
    return;
  }

  /* ---------- UI ---------- */

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return window.Lab.esc(s); };
  var state = { items: [], rates: { USD: null, EUR: null }, remind: 1, demoRates: false };
  var filter = "all", editingId = null, removed = null, toastTimer;

  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fmtDate(iso, opts) { return new Intl.DateTimeFormat("tr-TR", Object.assign({ timeZone: "UTC" }, opts || { day: "numeric", month: "long", year: "numeric" })).format(toTime(iso)); }
  function alertBox(type, msg) { return '<div class="alert ' + type + '">' + esc(msg) + "</div>"; }
  function positive(v) { var n = typeof v === "number" ? v : parseAmount(v); return n > 0 ? n : null; }

  function load() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (!saved) return;
      state.items = (saved.items || []).map(clean).filter(Boolean);
      state.rates = { USD: positive(saved.rates && saved.rates.USD), EUR: positive(saved.rates && saved.rates.EUR) };
      state.remind = [0, 1, 3, 7].indexOf(saved.remind) >= 0 ? saved.remind : 1;
      state.demoRates = saved.demoRates === true;
    } catch (e) {
      $("storageWarn").innerHTML = alertBox("err", "Kayıtlı veriler okunamadı.");
    }
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); $("storageWarn").innerHTML = ""; }
    catch (e) { $("storageWarn").innerHTML = alertBox("err", "Tarayıcı depolamaya izin vermiyor; sayfayı kapatınca kayıtlar kaybolur. Yedek indir."); }
  }

  function commit() { save(); render(); }

  function relative(date, now) {
    var n = diffDays(now, date);
    if (n < 0) return { text: -n + " gün gecikti", cls: "late" };
    if (n === 0) return { text: "Bugün", cls: "soon" };
    if (n === 1) return { text: "Yarın", cls: "soon" };
    return { text: n + " gün sonra", cls: n <= 7 ? "soon" : "" };
  }

  function renderList(now) {
    var list = state.items.filter(function (i) { return filter === "all" || (filter === "unused" ? i.unused : i.kind === filter); })
      .sort(function (a, b) { return nextDate(a, now).localeCompare(nextDate(b, now)) || a.name.localeCompare(b.name, "tr"); });
    if (!list.length) {
      $("list").innerHTML = '<li class="empty">' + (state.items.length ? "Bu filtrede kayıt yok." : "Henüz kayıt yok. Formdan ekle ya da “Örnekle doldur” ile dene.") + "</li>";
      return;
    }
    $("list").innerHTML = list.map(function (i) {
      var next = nextDate(i, now), rel = relative(next, now), y = yearly(i, state.rates);
      return '<li data-id="' + esc(i.id) + '" class="' + (i.unused ? "unused" : "") + '">' +
        '<div class="top"><div><strong>' + esc(i.name) + '</strong><div class="muted small">' + KINDS[i.kind] + " · " + esc(i.category) + "</div></div>" +
        '<div class="price"><strong>' + formatMoney(i.amount, i.currency) + '</strong><div class="muted small">' + CYCLES[i.cycle] +
        (y === null ? " · kur girilmedi" : " · yılda " + formatMoney(y)) + "</div></div></div>" +
        '<div class="meta"><span class="pill">' + fmtDate(next) + '</span><span class="pill ' + rel.cls + '">' + rel.text + "</span>" +
        '<span class="pill">' + (i.autoRenew ? "Otomatik" : "Elle ödenir") + "</span></div>" +
        '<div class="act">' +
        (i.autoRenew ? "" : btn("paid", "Ödendi", i)) +
        '<button type="button" data-act="unused" aria-pressed="' + i.unused + '">' + (i.unused ? "Kullanıyorum" : "Kullanmıyorum") + "</button>" +
        btn("ics", "Hatırlatıcı (.ics)", i) + btn("edit", "Düzenle", i) + btn("delete", "Sil", i, "danger") + "</div></li>";
    }).join("");
  }

  function btn(act, label, item, cls) {
    return '<button type="button" data-act="' + act + '" class="' + (cls || "") + '" aria-label="' + esc(item.name + ": " + label) + '">' + label + "</button>";
  }

  function renderCalendar(events) {
    if (!events.length) { $("calendar").innerHTML = '<p class="empty">Önümüzdeki 30 günde ödeme görünmüyor.</p>'; return; }
    var groups = [];
    events.forEach(function (e) {
      var g = groups[groups.length - 1];
      if (!g || g.date !== e.date) groups.push(g = { date: e.date, overdue: e.overdue, events: [] });
      g.events.push(e);
    });
    $("calendar").innerHTML = groups.map(function (g) {
      var sum = 0, missing = false;
      var rows = g.events.map(function (e) {
        var v = toTry(e.item, state.rates);
        if (v === null) missing = true; else sum += v;
        return "<li><span>" + esc(e.item.name) + (e.item.unused ? ' <span class="pill">kullanmıyorum</span>' : "") + "</span><span>" + formatMoney(e.item.amount, e.item.currency) + "</span></li>";
      }).join("");
      return '<div class="day"><h3><span>' + fmtDate(g.date, { day: "numeric", month: "long", weekday: "long" }) +
        (g.overdue ? ' <span class="pill late">Gecikmiş</span>' : "") + "</span><span>" + formatMoney(sum) + (missing ? " + döviz" : "") + '</span></h3><ul class="events">' + rows + "</ul></div>";
    }).join("");
  }

  function renderCategories(t) {
    var rows = Object.keys(t.byCategory).sort(function (a, b) { return t.byCategory[b] - t.byCategory[a]; });
    $("categories").innerHTML = rows.length ? rows.map(function (c) {
      var share = t.monthly ? t.byCategory[c] / t.monthly * 100 : 0;
      return '<div class="bar"><div><span>' + esc(c) + "</span><strong>" + formatMoney(t.byCategory[c]) + " · %" + Math.round(share) + '</strong></div><div class="track" aria-hidden="true"><i style="width:' + share.toFixed(1) + '%"></i></div></div>';
    }).join("") : '<p class="empty">Kayıt ekleyince dağılım burada görünür.</p>';
  }

  function render() {
    var now = today(), t = totals(state.items, state.rates), events = upcoming(state.items, now, 30);
    var due = events.filter(function (e) { return !e.overdue; });
    var dueSum = due.reduce(function (s, e) { return s + (toTry(e.item, state.rates) || 0); }, 0);
    var late = events.length - due.length;
    $("statMonthly").textContent = formatMoney(t.monthly);
    $("statYearly").textContent = formatMoney(t.yearly);
    $("statCount").textContent = state.items.length + " kayıt";
    $("statUpcoming").textContent = formatMoney(dueSum);
    $("statUpcomingCount").textContent = due.length + " ödeme" + (late ? " + " + late + " gecikmiş" : "");
    $("statSaving").textContent = formatMoney(t.saving);
    $("statUnused").textContent = t.unused + " kullanılmayan";
    var warn = "";
    if (t.missing.length) warn += alertBox("err", t.missing.join(" ve ") + " kuru girilmedi; bu kayıtlar TL toplamlarına katılmıyor.");
    if (state.demoRates) warn += alertBox("info", "Döviz kurları örnek değerdir, güncel değildir. Kendi kurunu gir.");
    $("rateWarn").innerHTML = warn;
    renderList(now);
    renderCalendar(events);
    renderCategories(t);
    ["exportJson", "exportCsv", "exportIcs"].forEach(function (id) { $(id).disabled = !state.items.length; });
  }

  function resetForm() {
    editingId = null;
    $("itemForm").reset();
    $("date").value = today();
    $("formTitle").textContent = "Yeni kayıt ekle";
    $("saveBtn").textContent = "Ekle";
    $("cancelBtn").hidden = true;
    $("formError").innerHTML = "";
  }

  function edit(item) {
    editingId = item.id;
    ["name", "kind", "category", "currency", "cycle"].forEach(function (f) { $(f).value = item[f]; });
    $("amount").value = String(item.amount).replace(".", ",");
    $("date").value = nextDate(item, today());
    $("autoRenew").checked = item.autoRenew;
    $("unused").checked = item.unused;
    $("formTitle").textContent = "Kaydı düzenle";
    $("saveBtn").textContent = "Kaydet";
    $("cancelBtn").hidden = false;
    $("formError").innerHTML = "";
    $("formTitle").scrollIntoView({ behavior: "smooth", block: "center" });
    $("name").focus({ preventScroll: true });
  }

  function fileIcs(items, name) { window.Lab.download(name, buildIcs(items, today(), state.remind), "text/calendar;charset=utf-8"); }

  function slugify(s) {
    return s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "odeme";
  }

  function showToast(text) {
    $("toastText").textContent = text;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $("toast").hidden = true; }, 8000);
  }

  $("category").innerHTML = CATEGORIES.map(function (c) { return "<option>" + c + "</option>"; }).join("");

  $("itemForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var fail = function (msg, field) { $("formError").innerHTML = alertBox("err", msg); $(field).focus(); };
    if (!$("name").value.trim()) return fail("Bir ad yaz.", "name");
    var amount = parseAmount($("amount").value);
    if (!(amount >= 0.01 && amount <= 1e9)) return fail("Geçerli bir tutar yaz (örn. 149,90).", "amount");
    if (!isDate($("date").value)) return fail("Sonraki ödeme tarihini seç.", "date");
    var old = state.items.filter(function (i) { return i.id === editingId; })[0];
    // Keep the original billing day (e.g. 31) if the date and cycle were not changed.
    var keepDay = old && $("date").value === nextDate(old, today()) && $("cycle").value === old.cycle;
    var item = clean({
      id: editingId, name: $("name").value, kind: $("kind").value, category: $("category").value, amount: amount,
      currency: $("currency").value, cycle: $("cycle").value, date: $("date").value, day: keepDay ? old.day : undefined,
      autoRenew: $("autoRenew").checked, unused: $("unused").checked
    });
    if (old) state.items[state.items.indexOf(old)] = item; else state.items.push(item);
    resetForm();
    commit();
    showToast(old ? "Kayıt güncellendi." : "Kayıt eklendi.");
    $("undoBtn").hidden = true;
  });

  $("cancelBtn").addEventListener("click", resetForm);

  $("list").addEventListener("click", function (ev) {
    var b = ev.target.closest("button[data-act]");
    if (!b) return;
    var id = b.closest("li").dataset.id;
    var item = state.items.filter(function (i) { return i.id === id; })[0];
    if (!item) return;
    var act = b.dataset.act;
    if (act === "edit") return edit(item);
    if (act === "ics") return fileIcs([item], slugify(item.name) + ".ics");
    if (act === "unused") item.unused = !item.unused;
    if (act === "paid" || act === "delete") {
      removed = { index: state.items.indexOf(item), item: Object.assign({}, item), deleted: act === "delete" };
      if (act === "paid") item.date = occurrence(item, 1);
      else state.items.splice(removed.index, 1);
      if (editingId === id) resetForm();
      $("undoBtn").hidden = false;
      showToast(act === "paid" ? "Ödendi; sonraki tarih " + fmtDate(item.date) + "." : "“" + item.name + "” silindi.");
    }
    commit();
    // The list is re-rendered; restore keyboard focus.
    var again = $("list").querySelector('li[data-id="' + id + '"] button[data-act="' + act + '"]');
    if (again) again.focus(); else if (act === "delete") $("undoBtn").focus();
  });

  $("undoBtn").addEventListener("click", function () {
    if (!removed) return;
    if (removed.deleted) state.items.splice(removed.index, 0, removed.item);
    else state.items = state.items.map(function (i) { return i.id === removed.item.id ? removed.item : i; });
    removed = null;
    $("toast").hidden = true;
    commit();
  });

  document.querySelector(".filters").addEventListener("click", function (ev) {
    var b = ev.target.closest("button[data-filter]");
    if (!b) return;
    filter = b.dataset.filter;
    document.querySelectorAll(".filters button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    render();
  });

  ["USD", "EUR"].forEach(function (cur) {
    $("rate" + cur).addEventListener("input", function () {
      state.rates[cur] = positive(this.value);
      this.setAttribute("aria-invalid", String(this.value.trim() !== "" && !state.rates[cur]));
      state.demoRates = false;
      commit();
    });
  });

  function showRates() {
    ["USD", "EUR"].forEach(function (c) { $("rate" + c).value = state.rates[c] ? String(state.rates[c]).replace(".", ",") : ""; });
    $("remind").value = String(state.remind);
  }

  $("remind").addEventListener("change", function () { state.remind = +this.value; save(); });

  $("demoBtn").addEventListener("click", function () {
    if (state.items.length && !confirm("Mevcut " + state.items.length + " kaydın yerine örnek veriler gelecek. Devam edilsin mi?")) return;
    var now = today();
    state.items = [
      ["Müzik servisi", "subscription", "Müzik", 59.99, "TRY", "monthly", 3, true, false],
      ["Video platformu", "subscription", "Eğlence", 149.99, "TRY", "monthly", 9, true, true],
      ["Bulut depolama", "subscription", "Yazılım ve bulut", 2.99, "USD", "monthly", 14, true, false],
      ["Dil öğrenme uygulaması", "subscription", "Eğitim", 49.99, "EUR", "yearly", 25, true, true],
      ["Spor salonu", "subscription", "Spor ve sağlık", 250, "TRY", "weekly", 2, true, false],
      ["İnternet faturası", "bill", "Telefon ve internet", 449.9, "TRY", "monthly", 6, false, false],
      ["Elektrik faturası", "bill", "Ev faturaları", 620, "TRY", "monthly", 18, false, false],
      ["Konut sigortası", "bill", "Sigorta", 2400, "TRY", "yearly", 75, false, false]
    ].map(function (r, n) {
      return clean({ id: "demo-" + n, name: r[0], kind: r[1], category: r[2], amount: r[3], currency: r[4], cycle: r[5], date: addDays(now, r[6]), autoRenew: r[7], unused: r[8] });
    });
    if (!state.rates.USD || !state.rates.EUR) {
      state.rates = { USD: state.rates.USD || 40, EUR: state.rates.EUR || 45 };
      state.demoRates = true;
    }
    removed = null;
    $("toast").hidden = true;
    showRates();
    resetForm();
    commit();
  });

  $("exportJson").addEventListener("click", function () {
    window.Lab.download("abonelik-yedek-" + today() + ".json", JSON.stringify({ app: "abonelik-takipcisi", version: 1, items: state.items, rates: state.rates, remind: state.remind }, null, 2), "application/json");
  });
  $("exportCsv").addEventListener("click", function () { window.Lab.download("abonelikler-" + today() + ".csv", buildCsv(state.items), "text/csv;charset=utf-8"); });
  $("exportIcs").addEventListener("click", function () { fileIcs(state.items, "odemeler.ics"); });
  $("importBtn").addEventListener("click", function () { $("importFile").click(); });

  $("importFile").addEventListener("change", async function () {
    var file = this.files[0];
    this.value = "";
    if (!file) return;
    try {
      if (file.size > 2e6) throw new Error("Dosya çok büyük (en fazla 2 MB).");
      var text = await file.text();
      var isJson = /^\s*[{[]/.test(text.replace(/^\uFEFF/, ""));
      var data = null;
      if (isJson) {
        try { data = JSON.parse(text.replace(/^\uFEFF/, "")); } catch (e) { throw new Error("JSON dosyası bozuk."); }
      }
      var raw = isJson ? data && data.items : parseCsv(text);
      if (!Array.isArray(raw)) throw new Error("Dosyada kayıt listesi bulunamadı.");
      var items = raw.map(clean).filter(Boolean);
      if (!items.length) throw new Error("Geçerli kayıt bulunamadı.");
      var ids = {};
      items.forEach(function (i) { while (ids[i.id]) i.id += "x"; ids[i.id] = true; });
      if (state.items.length && !confirm("Mevcut " + state.items.length + " kaydın yerine dosyadaki " + items.length + " kayıt gelecek. Devam edilsin mi?")) return;
      state.items = items;
      if (data && data.rates) {
        state.rates = { USD: positive(data.rates.USD), EUR: positive(data.rates.EUR) };
        state.remind = [0, 1, 3, 7].indexOf(data.remind) >= 0 ? data.remind : state.remind;
        state.demoRates = false;
      }
      removed = null;
      $("toast").hidden = true;
      showRates();
      resetForm();
      commit();
      var skipped = raw.length - items.length;
      $("backupMsg").innerHTML = alertBox("info", items.length + " kayıt yüklendi" + (skipped ? ", " + skipped + " geçersiz satır atlandı." : "."));
    } catch (e) {
      $("backupMsg").innerHTML = alertBox("err", e.message || "Dosya okunamadı.");
    }
  });

  load();
  showRates();
  resetForm();
  render();
  // Refresh "today" based values when the tab is reopened on a later day.
  document.addEventListener("visibilitychange", function () { if (!document.hidden) render(); });
})();
