/* Aylık Bütçe Planlayıcı — data stays in localStorage; only category totals go to the AI. */
(function () {
  "use strict";

  var SLUG = "butce-planlayici";
  var STORE_KEY = "lab:" + SLUG + ":data";
  var MAX_AMOUNT = 1e12;
  var GROUPS = { need: "İhtiyaç", want: "İstek", save: "Birikim / ek borç ödemesi" };
  var TARGETS = { need: 50, want: 30, save: 20 };
  var CSV_HEADER = ["Ay", "Tür", "Kategori", "Grup", "Planlanan", "Gerçekleşen"];
  var DEFAULT_EXPENSES = [
    ["Kira / konut kredisi", "need"], ["Market", "need"], ["Faturalar", "need"], ["Ulaşım", "need"],
    ["Eğitim", "need"], ["Sağlık", "need"], ["Yeme-içme (dışarıda)", "want"], ["Eğlence ve hobi", "want"],
    ["Giyim", "want"], ["Abonelikler", "want"], ["Birikim", "save"], ["Ek borç ödemesi", "save"]
  ];

  /* ---------- pure helpers ---------- */

  function parseAmount(value) {
    var s = String(value == null ? "" : value).replace(/[\s₺]|TL|TRY/gi, "");
    if (!s) return 0;
    var comma = s.lastIndexOf(","), dot = s.lastIndexOf(".");
    if (comma > -1 && dot > -1) {
      s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else if (comma > -1) {
      s = s.indexOf(",") === comma ? s.replace(",", ".") : s.replace(/,/g, "");
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, "");
    }
    if (!/^\d*\.?\d*$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) && n <= MAX_AMOUNT ? Math.round(n * 100) / 100 : NaN;
  }

  function isMonthKey(k) { return /^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(k); }

  function shiftMonth(key, delta) {
    var p = key.split("-"), total = Number(p[0]) * 12 + Number(p[1]) - 1 + delta;
    total = Math.min(2100 * 12 + 11, Math.max(2000 * 12, total));
    return Math.floor(total / 12) + "-" + String(total % 12 + 1).padStart(2, "0");
  }

  function sum(list, field) { return list.reduce(function (t, r) { return t + (r[field] || 0); }, 0); }

  function hasActual(month) {
    return month.incomes.concat(month.expenses).some(function (r) { return r.actual > 0; });
  }

  /** Totals for one month. `field` is "planned" or "actual". */
  function summarize(month, field) {
    var income = sum(month.incomes, field);
    var groups = { need: 0, want: 0, save: 0 };
    month.expenses.forEach(function (r) { groups[r.group] += r[field] || 0; });
    var spend = groups.need + groups.want;
    var left = income - spend - groups.save;
    var saved = groups.save + left; // money set aside plus money not spent
    return {
      income: income, need: groups.need, want: groups.want, save: groups.save,
      spend: spend, left: left, saved: saved, rate: income > 0 ? saved / income * 100 : null
    };
  }

  function csvCell(v) {
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula injection guard
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(months) {
    var rows = [CSV_HEADER];
    var num = function (n) { return String(n || 0).replace(".", ","); };
    Object.keys(months).sort().forEach(function (key) {
      months[key].incomes.forEach(function (r) { rows.push([key, "Gelir", csvCell(r.name), "", num(r.planned), num(r.actual)]); });
      months[key].expenses.forEach(function (r) { rows.push([key, "Gider", csvCell(r.name), GROUPS[r.group], num(r.planned), num(r.actual)]); });
    });
    return "\uFEFF" + rows.map(function (r) { return r.join(";"); }).join("\r\n") + "\r\n";
  }

  function splitCSV(text, delim) {
    var rows = [], row = [], cell = "", quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += c;
      } else if (c === '"' && cell === "") quoted = true;
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ""; }); });
  }

  function lower(s) { return String(s).trim().toLocaleLowerCase("tr-TR"); }

  /** Excel may rewrite "2026-12" as "Ara.26" or "01.12.2026"; accept the numeric forms. */
  function monthFromCell(s) {
    var t = String(s).trim(), m;
    if ((m = t.match(/^(\d{4})-(\d{1,2})$/))) t = m[1] + "-" + m[2].padStart(2, "0");
    else if ((m = t.match(/^(?:\d{1,2}[./])?(\d{1,2})[./](\d{4})$/))) t = m[2] + "-" + m[1].padStart(2, "0");
    return isMonthKey(t) ? t : null;
  }

  function fromCSV(text) {
    text = String(text).replace(/^\uFEFF/, "");
    var first = text.split(/\r?\n/)[0] || "";
    var delim = first.indexOf(";") > -1 ? ";" : ",";
    var rows = splitCSV(text, delim);
    if (!rows.length || CSV_HEADER.some(function (h, i) { return lower(rows[0][i] || "") !== lower(h); })) {
      throw new Error("Dosya tanınmadı. İlk satır şöyle olmalı: " + CSV_HEADER.join(";"));
    }
    var months = {};
    rows.slice(1).forEach(function (r, i) {
      var line = i + 2, key = monthFromCell(r[0] || ""), type = lower(r[1] || "");
      if (!key) throw new Error(line + ". satırda ay geçersiz (örnek: 2026-12).");
      if (type !== "gelir" && type !== "gider") throw new Error(line + ". satırda tür “Gelir” ya da “Gider” olmalı.");
      var planned = parseAmount(r[4]), actual = parseAmount(r[5]);
      if (isNaN(planned) || isNaN(actual)) throw new Error(line + ". satırda tutar okunamadı (negatif olamaz).");
      var name = String(r[2] || "").replace(/^'(?=[=+\-@\t\r])/, "").trim().slice(0, 60);
      var month = months[key] || (months[key] = { incomes: [], expenses: [] });
      var item = { name: name, planned: planned, actual: actual };
      if (type === "gelir") month.incomes.push(item);
      else {
        var g = Object.keys(GROUPS).find(function (k) { return lower(GROUPS[k]) === lower(r[3] || ""); });
        item.group = g || "need";
        month.expenses.push(item);
      }
    });
    if (!Object.keys(months).length) throw new Error("Dosyada veri satırı yok.");
    return months;
  }

  /** Category totals only. Custom category names are folded into "Diğer" so no free text leaves the device. */
  function buildAIInput(month, field) {
    var s = summarize(month, field);
    var pct = function (n) { return s.income > 0 ? " (%" + Math.round(n / s.income * 100) + ")" : ""; };
    var int = function (n) { return Math.round(n); };
    var known = {};
    DEFAULT_EXPENSES.forEach(function (d) { known[d[0]] = true; });
    var cats = {};
    month.expenses.forEach(function (r) {
      var name = known[r.name] ? r.name : "Diğer";
      var k = name + " [" + GROUPS[r.group] + "]";
      var c = cats[k] || (cats[k] = { planned: 0, actual: 0 });
      c.planned += r.planned; c.actual += r.actual;
    });
    var lines = [
      "Aylık bütçe özeti (TRY, esas: " + (field === "actual" ? "gerçekleşen" : "planlanan") + ")",
      "Toplam gelir: " + int(s.income),
      "İhtiyaç: " + int(s.need) + pct(s.need),
      "İstek: " + int(s.want) + pct(s.want),
      "Birikim / ek borç ödemesi: " + int(s.save) + pct(s.save),
      "Kalan para: " + int(s.left),
      "Tasarruf oranı: %" + (s.rate == null ? 0 : Math.round(s.rate)),
      "Kategoriler (planlanan / gerçekleşen):"
    ];
    Object.keys(cats).forEach(function (k) {
      if (cats[k].planned || cats[k].actual) lines.push("- " + k + ": " + int(cats[k].planned) + " / " + int(cats[k].actual));
    });
    return lines.join("\n");
  }

  function sampleMonth(factor, withActual) {
    var round = function (n) { return Math.round(n / 10) * 10; };
    var a = function (n) { return withActual ? round(n * factor) : 0; };
    var amounts = [[18000, 18000], [9000, 10350], [3500, 3180], [2500, 2720], [3000, 3000], [1000, 650],
      [2500, 3400], [1800, 1550], [1500, 2100], [600, 740], [6000, 5000], [1500, 1500]];
    return {
      incomes: [
        { name: "Maaş", planned: 52000, actual: withActual ? 52000 : 0 },
        { name: "Ek gelir (özel ders)", planned: 5000, actual: a(6000) }
      ],
      expenses: DEFAULT_EXPENSES.map(function (d, i) {
        return { name: d[0], group: d[1], planned: amounts[i][0], actual: i === 0 ? (withActual ? amounts[i][1] : 0) : a(amounts[i][1]) };
      })
    };
  }

  /** Drop anything malformed coming from storage. */
  function sanitizeMonths(raw) {
    var out = {};
    Object.keys(raw || {}).forEach(function (key) {
      var m = raw[key];
      if (!isMonthKey(key) || !m || !Array.isArray(m.incomes) || !Array.isArray(m.expenses)) return;
      var clean = function (r, expense) {
        var n = function (v) { v = Number(v); return isFinite(v) && v > 0 ? Math.min(v, MAX_AMOUNT) : 0; };
        var item = { name: String((r && r.name) || "").slice(0, 60), planned: n(r && r.planned), actual: n(r && r.actual) };
        if (expense) item.group = r && GROUPS.hasOwnProperty(r.group) ? r.group : "need";
        return item;
      };
      out[key] = { incomes: m.incomes.map(function (r) { return clean(r, false); }), expenses: m.expenses.map(function (r) { return clean(r, true); }) };
    });
    return out;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { parseAmount: parseAmount, shiftMonth: shiftMonth, summarize: summarize, toCSV: toCSV, fromCSV: fromCSV, buildAIInput: buildAIInput, sampleMonth: sampleMonth };
  }
  if (typeof document === "undefined") return;

  /* ---------- state ---------- */

  var $ = function (id) { return document.getElementById(id); };
  var tl = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2, minimumFractionDigits: 0 });
  var plain = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
  var compact = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });
  var monthName = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric" });
  var shortMonth = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit" });
  var dateOf = function (key) { var p = key.split("-"); return new Date(Number(p[0]), Number(p[1]) - 1, 1); };

  var now = new Date();
  var state = { months: {}, current: now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0"), basis: {} };
  var charts = {};
  var advice = "";

  function notify(message, kind) {
    $("notice").innerHTML = message ? '<div class="alert ' + (kind || "info") + '">' + Lab.esc(message) + "</div>" : "";
  }

  function load() {
    var raw = null;
    try {
      raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      state.months = sanitizeMonths(data.months);
      if (isMonthKey(data.current)) state.current = data.current;
    } catch (e) {
      try { if (raw) localStorage.setItem(STORE_KEY + ":backup", raw); } catch (e2) { /* ignore */ }
      notify("Kayıtlı veriler okunamadı. Yeni bir bütçeyle başlayabilir ya da CSV yedeğini yükleyebilirsin.", "err");
    }
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ months: state.months, current: state.current })); }
    catch (e) { notify("Tarayıcı depolamasına yazılamadı. Sayfayı kapatmadan önce CSV indir.", "err"); }
  }

  function month() { return state.months[state.current]; }

  function basis() {
    return state.basis[state.current] || (hasActual(month()) ? "actual" : "planned");
  }

  /* ---------- rendering ---------- */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { node.appendChild(c); });
    return node;
  }

  function field(cls, label, control) {
    return el("label", { class: cls }, [el("span", { text: label }), control]);
  }

  function amountInput(item, key, onChange) {
    var input = el("input", { type: "text", inputmode: "decimal", class: "num", placeholder: "0", autocomplete: "off" });
    input.value = item[key] ? plain.format(item[key]) : "";
    input.addEventListener("input", function () {
      var n = parseAmount(input.value);
      input.setAttribute("aria-invalid", String(isNaN(n)));
      input.style.borderColor = isNaN(n) ? "var(--err)" : "";
      if (!isNaN(n)) { item[key] = n; onChange(); }
    });
    input.addEventListener("blur", function () {
      input.value = item[key] ? plain.format(item[key]) : "";
      input.style.borderColor = "";
      input.removeAttribute("aria-invalid");
    });
    return input;
  }

  function diffText(node, item, kind) {
    var text = "", bad = false;
    if (item.planned > 0 && item.actual > 0) {
      var d = item.actual - item.planned;
      if (d === 0) text = "✓ Plana uygun";
      else if (kind === "expense") {
        bad = d > 0;
        text = d > 0 ? "▲ Plan " + tl.format(d) + " aşıldı" : "✓ Planın " + tl.format(-d) + " altında";
      } else if (kind === "save") {
        bad = d < 0;
        text = d < 0 ? "▼ Hedefin " + tl.format(-d) + " altında" : "✓ Hedefin " + tl.format(d) + " üstünde";
      } else {
        bad = d < 0;
        text = d < 0 ? "▼ Beklenenden " + tl.format(-d) + " az" : "✓ Beklenenden " + tl.format(d) + " fazla";
      }
    }
    node.textContent = text;
    node.className = "diff" + (bad ? " bad" : "");
  }

  function buildRow(list, item, isExpense) {
    var diff = el("div", { class: "diff" });
    var kind = function () { return !isExpense ? "income" : item.group === "save" ? "save" : "expense"; };
    var changed = function () { diffText(diff, item, kind()); touched(); };

    var name = el("input", { type: "text", maxlength: "60", placeholder: isExpense ? "Kategori adı" : "Gelir adı" });
    name.value = item.name;
    name.addEventListener("input", function () { item.name = name.value; touched(); });

    var cells = [field("f-name", isExpense ? "Kategori" : "Gelir kalemi", name)];
    if (isExpense) {
      var select = el("select", {}, Object.keys(GROUPS).map(function (g) { return el("option", { value: g, text: GROUPS[g] }); }));
      select.value = item.group;
      select.addEventListener("change", function () { item.group = select.value; changed(); });
      cells.push(field("f-group", "Grup", select));
    }
    cells.push(field("f-planned", "Planlanan (₺)", amountInput(item, "planned", changed)));
    cells.push(field("f-actual", "Gerçekleşen (₺)", amountInput(item, "actual", changed)));

    var del = el("button", { type: "button", class: "del", "aria-label": (item.name || "Satır") + " satırını sil", text: "×" });
    del.addEventListener("click", function () {
      if ((item.planned || item.actual) && !confirm("“" + (item.name || "Adsız") + "” satırı silinsin mi?")) return;
      list.splice(list.indexOf(item), 1);
      touched();
      renderRows();
      $(isExpense ? "addExpense" : "addIncome").focus();
    });
    cells.push(del, diff);
    diffText(diff, item, kind());
    return el("div", { class: "line " + (isExpense ? "expense" : "income") }, cells);
  }

  function renderRows() {
    var m = month();
    $("incomeRows").replaceChildren.apply($("incomeRows"), m.incomes.map(function (r) { return buildRow(m.incomes, r, false); }));
    $("expenseRows").replaceChildren.apply($("expenseRows"), m.expenses.map(function (r) { return buildRow(m.expenses, r, true); }));
  }

  function renderMonthBar() {
    $("monthInput").value = state.current;
    $("monthTitle").textContent = monthName.format(dateOf(state.current));
    var chips = Object.keys(state.months).sort().reverse().map(function (key) {
      var b = el("button", { type: "button", text: shortMonth.format(dateOf(key)), "aria-label": monthName.format(dateOf(key)) + " ayına git" });
      if (key === state.current) b.setAttribute("aria-current", "true");
      b.addEventListener("click", function () { goTo(key); });
      return b;
    });
    $("savedMonths").replaceChildren.apply($("savedMonths"), chips);
    $("deleteMonth").disabled = !month();
    $("exportBtn").disabled = !Object.keys(state.months).length;
  }

  function renderAll() {
    renderMonthBar();
    var m = month();
    $("emptyState").hidden = !!m;
    $("content").hidden = !m;
    if (!m) {
      $("copyBtn").hidden = !previousKey();
      return;
    }
    renderRows();
    renderSummary();
  }

  function renderSummary() {
    var m = month(), b = basis(), s = summarize(m, b), plan = summarize(m, "planned");
    document.querySelectorAll('input[name="basis"]').forEach(function (r) { r.checked = r.value === b; });
    var missing = b === "actual" && m.expenses.concat(m.incomes).some(function (r) { return r.planned > 0 && !r.actual; });
    $("basisNote").textContent = missing ? "Gerçekleşen tutarı girilmemiş kalemler 0 sayılıyor." : "";
    var vsPlan = function (value) { return b === "actual" ? "Plan: " + tl.format(value) : "Planlanan tutarlar"; };
    $("tIncome").textContent = tl.format(s.income);
    $("tIncomeSub").textContent = vsPlan(plan.income);
    $("tSpend").textContent = tl.format(s.spend);
    $("tSpendSub").textContent = vsPlan(plan.spend);
    $("tLeft").textContent = tl.format(s.left);
    $("tLeft").className = s.left < 0 ? "neg" : "";
    $("tLeftSub").textContent = s.left < 0 ? "⚠ Bütçe açığı var" : "Gider ve birikimden sonra";
    $("tRate").textContent = s.rate == null ? "—" : "%" + plain.format(Math.round(s.rate));
    $("tRate").className = s.rate != null && s.rate < 0 ? "neg" : "";
    $("tRateSub").textContent = s.rate == null ? "Önce gelir gir" : "Birikim + kalan: " + tl.format(s.saved);
    renderRule(s);
    renderCharts(m, b);
    var ready = s.income > 0 && s.spend + s.save > 0;
    $("aiPreview").textContent = ready ? buildAIInput(m, b) : "Önce gelir ve gider tutarlarını gir.";
  }

  function renderRule(s) {
    if (!(s.income > 0)) { $("rule").innerHTML = '<p class="muted">Karşılaştırma için önce gelir gir.</p>'; return; }
    var rows = [["need", "İhtiyaçlar", s.need], ["want", "İstekler", s.want], ["save", "Birikim (kalan para dahil)", s.saved]];
    $("rule").innerHTML = rows.map(function (r) {
      var share = r[2] / s.income * 100, target = TARGETS[r[0]], goal = s.income * target / 100, gap = r[2] - goal;
      var good = r[0] === "save" ? gap >= -0.5 : gap <= 0.5;
      var msg = r[0] === "save"
        ? (good ? "✓ Hedefe ulaştın" : "⚠ Hedef için " + tl.format(-gap) + " daha ayır")
        : (good ? "✓ Sınırın içinde, " + tl.format(Math.max(0, -gap)) + " pay var" : "⚠ Sınırı " + tl.format(gap) + " aşıyor");
      return '<div class="meter"><div class="meter-head"><strong>' + r[1] + "</strong><span>" + tl.format(r[2]) + " · %" +
        Math.round(share) + " (hedef %" + target + ")</span></div>" +
        '<div class="track"><div class="fill" style="width:' + Math.min(100, Math.max(0, share)) + '%"></div><div class="mark" style="left:' + target + '%"></div></div>' +
        '<div class="status ' + (good ? "ok" : "warn") + '">' + msg + "</div></div>";
    }).join("");
  }

  /* ---------- charts ---------- */

  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  function upsertChart(id, config) {
    var c = charts[id];
    if (!c) { charts[id] = new Chart($(id), config); return; }
    c.data = config.data;
    c.options = config.options;
    c.update();
  }

  function baseOptions(extra) {
    var o = {
      responsive: true, maintainAspectRatio: false,
      animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 300 },
      plugins: {
        legend: { position: "bottom", labels: { color: css("--muted"), boxWidth: 12, boxHeight: 12 } },
        tooltip: { callbacks: { label: function (c) { return c.dataset.label + ": " + tl.format(c.raw); } } }
      }
    };
    return Object.assign(o, extra);
  }

  function axis(money) {
    var a = { grid: { color: css("--grid"), display: money }, border: { display: false }, ticks: { color: css("--muted") } };
    if (money) { a.beginAtZero = true; a.ticks.callback = function (v) { return compact.format(v) + " ₺"; }; a.ticks.maxTicksLimit = 5; }
    return a;
  }

  function renderDonut(m, b) {
    var items = m.expenses.filter(function (r) { return r[b] > 0; })
      .map(function (r) { return { name: r.name || "Adsız", value: r[b], slot: m.expenses.indexOf(r) }; });
    if (items.length > 8) {
      var keep = items.slice().sort(function (x, y) { return y.value - x.value; }).slice(0, 7);
      var rest = items.filter(function (i) { return keep.indexOf(i) < 0; });
      items = items.filter(function (i) { return keep.indexOf(i) > -1; });
      items.push({ name: "Diğer (" + rest.length + " kalem)", value: sum(rest, "value"), other: true });
    }
    var total = sum(items, "value");
    // Fixed hue order along the ring; gray is reserved for "Diğer" (or an eighth category).
    var colors = items.map(function (it, i) { return it.other || i > 6 ? css("--other") : css("--s" + (i + 1)); });
    $("donutEmpty").hidden = total > 0;
    $("donutLegend").innerHTML = items.map(function (it, i) {
      return '<li><i style="background:' + colors[i] + '"></i><span>' + Lab.esc(it.name) + "</span><b>" + tl.format(it.value) +
        " · %" + Math.round(it.value / total * 100) + "</b></li>";
    }).join("");
    if (!window.Chart) return;
    var options = baseOptions({ cutout: "62%" });
    options.plugins.legend = { display: false };
    options.plugins.tooltip = { callbacks: { label: function (c) { return " " + tl.format(c.raw) + " (%" + Math.round(c.raw / total * 100) + ")"; } } };
    upsertChart("donut", {
      type: "doughnut",
      data: { labels: items.map(function (i) { return i.name; }), datasets: [{ data: items.map(function (i) { return i.value; }), backgroundColor: colors, borderColor: css("--card"), borderWidth: 2 }] },
      options: options
    });
  }

  function renderBars(m) {
    var items = m.expenses.filter(function (r) { return r.planned > 0 || r.actual > 0; });
    $("barsEmpty").hidden = items.length > 0;
    $("barBox").style.height = Math.max(280, items.length * 40 + 60) + "px";
    if (!window.Chart) return;
    var set = function (label, key, color) {
      return { label: label, data: items.map(function (r) { return r[key]; }), backgroundColor: color, borderRadius: 4, borderColor: css("--card"), borderWidth: { top: 1, bottom: 1 } };
    };
    var options = baseOptions({ indexAxis: "y", scales: { x: axis(true), y: axis(false) } });
    options.scales.y.ticks.callback = function (v) {
      var t = this.getLabelForValue(v);
      return t.length > 18 ? t.slice(0, 17) + "…" : t;
    };
    upsertChart("bars", {
      type: "bar",
      data: { labels: items.map(function (r) { return r.name || "Adsız"; }), datasets: [set("Planlanan", "planned", css("--s1")), set("Gerçekleşen", "actual", css("--s2"))] },
      options: options
    });
  }

  function renderTrend() {
    var keys = Object.keys(state.months).sort().slice(-12);
    var data = keys.map(function (k) {
      var mm = state.months[k], f = hasActual(mm) ? "actual" : "planned";
      return { key: k, f: f, s: summarize(mm, f) };
    });
    var shown = data.filter(function (d) { return d.s.income > 0 || d.s.spend > 0; });
    $("trendCard").hidden = shown.length < 2;
    if (shown.length < 2) return;
    var label = function (d) { return shortMonth.format(dateOf(d.key)) + (d.f === "planned" ? " (plan)" : ""); };
    $("trendTable").innerHTML = "<table><tr><th>Ay</th><th>Gelir</th><th>Harcama</th><th>Tasarruf</th></tr>" + shown.map(function (d) {
      return "<tr><td>" + label(d) + "</td><td>" + tl.format(d.s.income) + "</td><td>" + tl.format(d.s.spend) + "</td><td>" +
        (d.s.rate == null ? "—" : "%" + Math.round(d.s.rate)) + "</td></tr>";
    }).join("") + "</table>";
    if (!window.Chart) return;
    var set = function (name, key, color) {
      return { label: name, data: shown.map(function (d) { return d.s[key]; }), backgroundColor: color, borderRadius: 4, maxBarThickness: 32 };
    };
    upsertChart("trend", {
      type: "bar",
      data: { labels: shown.map(label), datasets: [set("Gelir", "income", css("--s3")), set("Harcama", "spend", css("--s7"))] },
      options: baseOptions({ scales: { x: axis(false), y: axis(true) } })
    });
  }

  function renderCharts(m, b) {
    renderDonut(m, b);
    renderBars(m);
    renderTrend();
    if (!window.Chart) {
      ["donutEmpty", "barsEmpty"].forEach(function (id) {
        $(id).hidden = false;
        $(id).textContent = "Grafik kütüphanesi yüklenemedi. İnternet bağlantını kontrol et.";
      });
    }
  }

  /* ---------- actions ---------- */

  function clearAdvice() {
    advice = "";
    $("aiResult").innerHTML = "";
    $("aiError").innerHTML = "";
    $("aiStale").hidden = true;
    $("copyAdvice").hidden = true;
  }

  function touched() {
    save();
    renderSummary();
    if (advice) $("aiStale").hidden = false;
  }

  function goTo(key) {
    if (!isMonthKey(key)) return;
    state.current = key;
    notify("");
    clearAdvice();
    save();
    renderAll();
  }

  function previousKey() {
    var keys = Object.keys(state.months).sort();
    var before = keys.filter(function (k) { return k < state.current; });
    return before.pop() || keys.filter(function (k) { return k !== state.current; }).pop() || null;
  }

  function blankMonth() {
    return {
      incomes: [{ name: "Maaş", planned: 0, actual: 0 }, { name: "Ek gelir", planned: 0, actual: 0 }],
      expenses: DEFAULT_EXPENSES.map(function (d) { return { name: d[0], group: d[1], planned: 0, actual: 0 }; })
    };
  }

  function fillSample() {
    var keys = [shiftMonth(state.current, -2), shiftMonth(state.current, -1), state.current];
    var taken = keys.filter(function (k) { return state.months[k]; });
    if (taken.length && !confirm("Örnek veri şu ayların üzerine yazılacak: " + taken.map(function (k) { return monthName.format(dateOf(k)); }).join(", ") + ". Devam edilsin mi?")) return;
    [0.93, 1.06, 1].forEach(function (f, i) { state.months[keys[i]] = sampleMonth(f, true); });
    clearAdvice();
    save();
    renderAll();
    notify("Seçili ay ve önceki iki aya örnek veri eklendi.");
  }

  $("prevMonth").addEventListener("click", function () { goTo(shiftMonth(state.current, -1)); });
  $("nextMonth").addEventListener("click", function () { goTo(shiftMonth(state.current, 1)); });
  $("monthInput").addEventListener("change", function () { goTo($("monthInput").value); });
  $("startBtn").addEventListener("click", function () { state.months[state.current] = blankMonth(); save(); renderAll(); });
  $("copyBtn").addEventListener("click", function () {
    var key = previousKey();
    if (!key) return;
    var copy = JSON.parse(JSON.stringify(state.months[key]));
    copy.incomes.concat(copy.expenses).forEach(function (r) { r.actual = 0; });
    state.months[state.current] = copy;
    save();
    renderAll();
    notify(monthName.format(dateOf(key)) + " planı kopyalandı.");
  });
  $("sampleBtn").addEventListener("click", fillSample);
  $("emptySample").addEventListener("click", fillSample);
  $("addIncome").addEventListener("click", function () { addRow(month().incomes, { name: "", planned: 0, actual: 0 }, "incomeRows"); });
  $("addExpense").addEventListener("click", function () { addRow(month().expenses, { name: "", group: "want", planned: 0, actual: 0 }, "expenseRows"); });
  function addRow(list, item, containerId) {
    list.push(item);
    touched();
    renderRows();
    $(containerId).lastElementChild.querySelector("input").focus();
  }
  document.querySelectorAll('input[name="basis"]').forEach(function (r) {
    r.addEventListener("change", function () {
      state.basis[state.current] = r.value;
      renderSummary();
      if (advice) $("aiStale").hidden = false;
    });
  });
  $("deleteMonth").addEventListener("click", function () {
    if (!month() || !confirm(monthName.format(dateOf(state.current)) + " bütçesi silinsin mi? Bu işlem geri alınamaz.")) return;
    delete state.months[state.current];
    clearAdvice();
    save();
    renderAll();
  });
  $("exportBtn").addEventListener("click", function () {
    Lab.download("butce-" + state.current + ".csv", toCSV(state.months), "text/csv;charset=utf-8");
  });
  $("importBtn").addEventListener("click", function () { $("importFile").click(); });
  $("importFile").addEventListener("change", function () {
    var file = $("importFile").files[0];
    $("importFile").value = "";
    if (!file) return;
    if (file.size > 1024 * 1024) { notify("Dosya çok büyük (en fazla 1 MB).", "err"); return; }
    file.text().then(function (text) {
      var incoming = fromCSV(text), keys = Object.keys(incoming).sort();
      var taken = keys.filter(function (k) { return state.months[k]; });
      if (taken.length && !confirm(taken.length + " ayın mevcut kaydı dosyadakiyle değiştirilecek. Devam edilsin mi?")) return;
      Object.assign(state.months, incoming);
      goTo(keys[keys.length - 1]);
      notify(keys.length + " aylık veri yüklendi.");
    }).catch(function (e) { notify(e.message || "Dosya okunamadı.", "err"); });
  });
  $("printBtn").addEventListener("click", function () { window.print(); });

  $("aiBtn").addEventListener("click", function () {
    var m = month(), b = basis(), s = summarize(m, b);
    $("aiError").innerHTML = "";
    if (!(s.income > 0 && s.spend + s.save > 0)) {
      $("aiError").innerHTML = '<div class="alert err">Öneri alabilmek için en az bir gelir ve bir gider tutarı gir.</div>';
      return;
    }
    var key = state.current, input = buildAIInput(m, b);
    Lab.busy($("aiBtn"), async function () {
      var text = await Lab.ai(SLUG, input);
      if (state.current !== key || !month()) return; // the user moved on while waiting
      if (!text.trim()) throw new Error("Boş yanıt geldi, tekrar dene.");
      advice = text;
      $("aiResult").innerHTML = Lab.md(text);
      $("aiStale").hidden = buildAIInput(month(), basis()) === input;
      $("copyAdvice").hidden = false;
    }, $("aiError"));
  });
  $("copyAdvice").addEventListener("click", function () {
    Lab.copy(advice).then(function (ok) {
      $("copyAdvice").textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
      setTimeout(function () { $("copyAdvice").textContent = "Öneriyi kopyala"; }, 1800);
    });
  });

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { if (month()) renderSummary(); });

  load();
  renderAll();
})();
