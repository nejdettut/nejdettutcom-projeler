// Healthy habit tracker. All data stays in localStorage; only weekly percentages go to the AI proxy.
(function () {
  "use strict";

  var SLUG = "aliskanlik-takipcisi";
  var KEY = "lab:" + SLUG + ":data";
  var PRE_DEMO_KEY = "lab:" + SLUG + ":preDemo";
  var CORRUPT_KEY = "lab:" + SLUG + ":corrupt";
  var HEAT_WEEKS = 26;
  var MAX_VALUE = 100000;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var DEFAULTS = [
    { id: "water", name: "Su içme", emoji: "💧", unit: "bardak", target: 8, step: 1 },
    { id: "walk", name: "Yürüyüş", emoji: "🚶", unit: "dakika", target: 30, step: 5 },
    { id: "veg", name: "Sebze-meyve", emoji: "🥦", unit: "porsiyon", target: 5, step: 1 },
    { id: "screen", name: "Ekran molası", emoji: "👀", unit: "mola", target: 6, step: 1 },
    { id: "sleep", name: "Uyku", emoji: "😴", unit: "saat", target: 8, step: 0.5 },
    { id: "read", name: "Kitap okuma", emoji: "📚", unit: "dakika", target: 20, step: 5 }
  ];
  var BUILTIN_IDS = DEFAULTS.map(function (h) { return h.id; });

  var $ = function (id) { return document.getElementById(id); };
  var state, selected, lastToday, editingId = null, chart = null, aiText = "";

  /* ---------- dates (local time, DST safe) ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function today() { return iso(new Date()); }
  function fmt(s, opts) { return parse(s).toLocaleDateString("tr-TR", opts || { day: "numeric", month: "long", weekday: "long" }); }
  function num(n) { return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 }); }
  function validDate(s) { return typeof s === "string" && DATE_RE.test(s) && iso(parse(s)) === s; }

  /* ---------- storage ---------- */
  function freshState() {
    var t = today();
    return { version: 1, demo: false, habits: DEFAULTS.map(function (h) { return Object.assign({ created: t }, h); }), log: {} };
  }

  // Validates anything coming from storage or an imported backup. Throws on a wrong shape.
  function sanitize(raw) {
    if (!raw || raw.version !== 1 || !Array.isArray(raw.habits) || !raw.log || typeof raw.log !== "object") throw new Error("Bu dosya geçerli bir alışkanlık yedeği değil.");
    var seen = {};
    var habits = raw.habits.slice(0, 50).filter(function (h) {
      return h && typeof h.id === "string" && /^[a-z0-9-]{1,40}$/.test(h.id) && !seen[h.id] && (seen[h.id] = true) &&
        typeof h.name === "string" && h.name.trim() && +h.target > 0;
    }).map(function (h) {
      return {
        id: h.id, name: h.name.trim().slice(0, 40), emoji: String(h.emoji || "⭐").slice(0, 4), unit: String(h.unit || "").slice(0, 16),
        target: Math.min(+h.target, MAX_VALUE), step: +h.step > 0 ? Math.min(+h.step, MAX_VALUE) : 1,
        created: validDate(h.created) ? h.created : today()
      };
    });
    var log = {};
    Object.keys(raw.log).forEach(function (date) {
      if (!validDate(date) || !raw.log[date]) return;
      var day = {};
      habits.forEach(function (h) {
        if (!Object.prototype.hasOwnProperty.call(raw.log[date], h.id)) return;
        var v = +raw.log[date][h.id];
        if (v > 0 && isFinite(v)) day[h.id] = Math.min(v, MAX_VALUE);
      });
      if (Object.keys(day).length) log[date] = day;
    });
    return { version: 1, demo: !!raw.demo, habits: habits, log: log };
  }

  function storageError(msg) { $("storageNote").textContent = msg; $("storageNote").hidden = false; }

  function load() {
    var text = null;
    try {
      text = localStorage.getItem(KEY);
      if (text) return sanitize(JSON.parse(text));
    } catch (e) {
      if (text) {
        try { localStorage.setItem(CORRUPT_KEY, text); } catch (e2) { /* ignore */ }
        storageError("Kayıtlı veri okunamadı; boş bir sayfayla başlandı. Eski verinin bir kopyası tarayıcıda saklandı.");
      } else storageError("Tarayıcı depolaması kapalı. Kayıtlar sayfa kapanınca silinir.");
    }
    return freshState();
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { storageError("Kayıt yapılamadı: tarayıcı depolaması dolu veya kapalı. Yedek indirmeni öneririz."); }
  }

  /* ---------- calculations ---------- */
  function value(h, date) { return (state.log[date] && state.log[date][h.id]) || 0; }
  function ratio(h, date) { return Math.min(value(h, date) / h.target, 1); }
  function done(h, date) { return value(h, date) >= h.target; }

  // First day a habit counts: its creation day, or an earlier back-filled entry.
  function startDate(h) {
    return Object.keys(state.log).reduce(function (min, d) { return d < min && state.log[d][h.id] ? d : min; }, h.created);
  }

  function streaks(h) {
    var t = today();
    var cursor = done(h, t) ? t : addDays(t, -1); // an unfinished today does not break the streak
    var current = 0;
    while (done(h, cursor)) { current++; cursor = addDays(cursor, -1); }
    var best = 0, run = 0, prev = null, total = 0;
    Object.keys(state.log).sort().forEach(function (d) {
      if (d > t || !done(h, d)) return;
      run = prev && addDays(prev, 1) === d ? run + 1 : 1;
      prev = d; total++;
      if (run > best) best = run;
    });
    return { current: current, best: best, total: total };
  }

  // Stats for the 7 days ending at `end`. Percentages are null when nothing was tracked yet.
  function week(end) {
    var days = [];
    for (var i = 6; i >= 0; i--) days.push(addDays(end, -i));
    var starts = {};
    state.habits.forEach(function (h) { starts[h.id] = startDate(h); });
    var avg = function (list) { return list.length ? Math.round(list.reduce(function (a, b) { return a + b; }, 0) / list.length * 100) : null; };
    var all = [], fullDays = 0;
    var perDay = days.map(function (d) {
      var list = state.habits.filter(function (h) { return starts[h.id] <= d; });
      var ratios = list.map(function (h) { return ratio(h, d); });
      all = all.concat(ratios);
      if (list.length && list.every(function (h) { return done(h, d); })) fullDays++;
      return { date: d, pct: avg(ratios) };
    });
    var perHabit = state.habits.map(function (h) {
      var tracked = days.filter(function (d) { return starts[h.id] <= d; });
      return {
        habit: h, pct: avg(tracked.map(function (d) { return ratio(h, d); })), tracked: tracked.length,
        done: tracked.filter(function (d) { return done(h, d); }).length
      };
    });
    return { perDay: perDay, perHabit: perHabit, total: avg(all), fullDays: fullDays };
  }

  function hasData(w) { return w.perDay.some(function (d) { return d.pct > 0; }); }

  // Only percentages and built-in category names leave the browser.
  function aiInput() {
    var now = week(today()), before = week(addDays(today(), -7));
    var p = function (v) { return v === null ? "veri yok" : "%" + v; };
    var custom = 0;
    var lines = ["Haftalık alışkanlık özeti (son 7 gün)", "Genel tamamlanma: " + p(now.total),
      "Önceki 7 gün: " + (hasData(before) ? p(before.total) : "veri yok"), "Alışkanlıklar:"];
    now.perHabit.forEach(function (r, i) {
      if (r.pct === null) return;
      var builtin = BUILTIN_IDS.indexOf(r.habit.id);
      var label = builtin >= 0 ? DEFAULTS[builtin].name : "Özel alışkanlık " + (++custom);
      var prev = before.perHabit[i];
      lines.push("- " + label + ": " + p(r.pct) + (hasData(before) && prev.pct !== null ? " (önceki hafta " + p(prev.pct) + ")" : ""));
    });
    return lines.join("\n");
  }

  /* ---------- rendering ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function button(cls, text, label, action, id) {
    var b = el("button", cls, text);
    b.type = "button"; b.setAttribute("aria-label", label);
    b.dataset.action = action; b.dataset.id = id;
    return b;
  }
  function bar(r) { var b = el("div", "bar"); var i = el("i"); i.style.width = Math.round(r * 100) + "%"; b.appendChild(i); return b; }
  function stats(box, items) {
    box.textContent = "";
    items.forEach(function (it) {
      var d = el("div", "stat");
      d.appendChild(el("span", "", it[0])); d.appendChild(el("b", "", it[1]));
      box.appendChild(d);
    });
  }

  // Rows are rebuilt only when the habit list changes, so focus and in-progress taps survive updates.
  var rowsKey = null;
  function buildRows() {
    var key = JSON.stringify(state.habits.map(function (h) { return [h.id, h.name, h.emoji, h.unit]; }));
    if (key === rowsKey) return;
    rowsKey = key;
    var list = $("habitList");
    list.textContent = "";
    if (!state.habits.length) list.appendChild(el("li", "muted", "Henüz alışkanlığın yok. Aşağıdan bir tane ekle."));
    state.habits.forEach(function (h) {
      var li = el("li", "habit");
      var name = el("div", "habit-name");
      name.appendChild(el("span", "emoji", h.emoji));
      var text = el("div");
      text.appendChild(el("strong", "", h.name));
      text.appendChild(el("small"));
      name.appendChild(text);
      var controls = el("div", "controls");
      controls.appendChild(button("icon-btn", "−", h.name + ": azalt", "minus", h.id));
      var input = el("input");
      input.type = "number"; input.min = "0"; input.step = "any"; input.inputMode = "decimal"; input.placeholder = "0";
      input.setAttribute("aria-label", h.name + " miktarı (" + h.unit + ")");
      input.dataset.action = "set"; input.dataset.id = h.id;
      controls.appendChild(input);
      controls.appendChild(button("icon-btn", "+", h.name + ": artır", "plus", h.id));
      controls.appendChild(button("icon-btn check", "✓", h.name + ": hedefi tamamlandı işaretle", "check", h.id));
      controls.appendChild(button("icon-btn", "✎", h.name + ": düzenle", "edit", h.id));
      li.appendChild(name); li.appendChild(controls); li.appendChild(bar(0));
      list.appendChild(li);
    });
  }

  function renderDay() {
    var t = today();
    $("todayTitle").textContent = selected === t ? "Bugün" : fmt(selected);
    $("dateInput").value = selected; $("dateInput").max = t;
    $("nextDay").disabled = selected >= t;
    $("todayBtn").hidden = selected === t;
    buildRows();
    var count = 0, sum = 0;
    state.habits.forEach(function (h, i) {
      var li = $("habitList").children[i], v = value(h, selected), isDone = done(h, selected), s = streaks(h).current;
      if (isDone) count++;
      sum += ratio(h, selected);
      li.className = "habit" + (isDone ? " done" : "");
      li.querySelector("small").textContent = num(v) + " / " + num(h.target) + " " + h.unit + (s ? " · 🔥 " + s + " gün" : "");
      li.querySelector("input").value = v || "";
      li.querySelector(".check").setAttribute("aria-pressed", String(isDone));
      li.querySelector(".bar i").style.width = Math.round(ratio(h, selected) * 100) + "%";
    });
    var pct = state.habits.length ? Math.round(sum / state.habits.length * 100) : 0;
    $("ring").style.setProperty("--p", pct); $("ringText").textContent = "%" + pct;
    $("daySummary").textContent = count + " / " + state.habits.length + " hedef tamamlandı" +
      (state.habits.length && count === state.habits.length ? ". Harika bir gün! 🎉" : "");
  }

  function renderWeek() {
    var w = week(today()), prev = week(addDays(today(), -7));
    var diff = hasData(prev) && w.total !== null ? w.total - prev.total : null;
    stats($("stats"), [
      ["Ortalama tamamlanma", "%" + (w.total || 0)],
      ["Tüm hedeflerin tuttuğu gün", String(w.fullDays)],
      ["Önceki haftaya göre", diff === null ? "—" : (diff > 0 ? "+" : "") + diff + " puan"]
    ]);
    var table = el("table");
    var head = table.insertRow();
    ["Gün", "Tamamlanma"].forEach(function (t) { head.appendChild(el("th", "", t)); });
    w.perDay.forEach(function (d) {
      var row = table.insertRow();
      row.insertCell().textContent = fmt(d.date);
      row.insertCell().textContent = d.pct === null ? "kayıt yok" : "%" + d.pct;
    });
    $("weekTable").textContent = ""; $("weekTable").appendChild(table);

    var meters = $("meters");
    meters.textContent = "";
    w.perHabit.forEach(function (r) {
      var li = el("li"), h = el("div", "meter-head");
      h.appendChild(el("span", "", r.habit.emoji + " " + r.habit.name));
      h.appendChild(el("span", "muted", r.pct === null ? "yeni" : "%" + r.pct + " · " + r.done + "/" + r.tracked + " gün"));
      li.appendChild(h); li.appendChild(bar((r.pct || 0) / 100));
      meters.appendChild(li);
    });
    renderChart(w);
    $("aiPreview").textContent = aiInput();
  }

  function renderChart(w) {
    if (!window.Chart) {
      $("chartFallback").hidden = false; $("weekDetails").open = true;
      $("weekChart").parentNode.hidden = true;
      return;
    }
    var css = getComputedStyle(document.documentElement);
    var color = function (n) { return css.getPropertyValue(n).trim(); };
    var labels = w.perDay.map(function (d) { return fmt(d.date, { weekday: "short" }); });
    var values = w.perDay.map(function (d) { return d.pct; });
    if (!chart) {
      chart = new window.Chart($("weekChart"), {
        type: "bar",
        data: { labels: labels, datasets: [{ label: "Tamamlanma", data: values, borderRadius: 4, maxBarThickness: 28 }] },
        options: {
          maintainAspectRatio: false, animation: false,
          interaction: { mode: "index", intersect: false },
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return "Tamamlanma: %" + c.parsed.y; } } } },
          scales: { x: { grid: { display: false }, ticks: {} }, y: { min: 0, max: 100, ticks: { stepSize: 25, callback: function (v) { return "%" + v; } }, grid: {} } }
        }
      });
    }
    chart.data.labels = labels;
    chart.data.datasets[0].data = values;
    chart.data.datasets[0].backgroundColor = color("--bar");
    chart.options.scales.x.ticks.color = chart.options.scales.y.ticks.color = color("--muted");
    chart.options.scales.y.grid.color = color("--line");
    chart.update();
  }

  function level(h, date) {
    var r = ratio(h, date);
    return r === 0 ? 0 : r < 0.34 ? 1 : r < 0.67 ? 2 : r < 1 ? 3 : 4;
  }

  function renderHeat() {
    var select = $("heatSelect"), current = select.value;
    select.textContent = "";
    state.habits.forEach(function (h) { var o = el("option", "", h.emoji + " " + h.name); o.value = h.id; select.appendChild(o); });
    if (find(current)) select.value = current;
    var h = find(select.value), map = $("heatmap");
    map.textContent = "";
    if (!h) { $("streaks").textContent = ""; return; }
    var s = streaks(h);
    stats($("streaks"), [["Güncel seri", s.current + " gün"], ["En uzun seri", s.best + " gün"], ["Toplam tamamlanan", s.total + " gün"]]);

    var t = today();
    var monday = addDays(t, -((parse(t).getDay() + 6) % 7));
    var first = addDays(monday, -7 * (HEAT_WEEKS - 1));
    var focusDate = selected >= first ? selected : t;
    map.appendChild(el("span", "day-label"));
    ["Pzt", "", "Çar", "", "Cum", "", "Paz"].forEach(function (n) { map.appendChild(el("span", "day-label", n)); });
    var lastMonth = -1;
    for (var w = 0; w < HEAT_WEEKS; w++) {
      var start = addDays(first, w * 7), month = parse(start).getMonth();
      map.appendChild(el("span", "month", month !== lastMonth && w < HEAT_WEEKS - 1 ? fmt(start, { month: "short" }) : ""));
      lastMonth = month;
      for (var i = 0; i < 7; i++) {
        var d = addDays(start, i);
        var label = fmt(d, { day: "numeric", month: "long", year: "numeric" }) + ": " + num(value(h, d)) + " / " + num(h.target) + " " + h.unit;
        var cell = button("cell l" + level(h, d) + (d === selected ? " sel" : ""), "", label, "day", h.id);
        cell.title = label; cell.dataset.date = d;
        cell.tabIndex = d === focusDate ? 0 : -1;
        cell.disabled = d > t;
        map.appendChild(cell);
      }
    }
  }

  function renderIcsList() {
    var box = $("icsHabits");
    var unchecked = {};
    box.querySelectorAll("input:not(:checked)").forEach(function (i) { unchecked[i.value] = true; });
    box.textContent = "";
    state.habits.forEach(function (h) {
      var label = el("label"), input = el("input");
      input.type = "checkbox"; input.value = h.id; input.checked = !unchecked[h.id];
      label.appendChild(input); label.appendChild(document.createTextNode(h.emoji + " " + h.name));
      box.appendChild(label);
    });
  }

  function render() {
    renderDay(); renderWeek(); renderHeat(); renderIcsList();
    $("demoBtn").hidden = state.demo; $("undoDemoBtn").hidden = !state.demo; $("demoNote").hidden = !state.demo;
  }

  function clearAi() { aiText = ""; $("aiResult").textContent = ""; $("aiError").textContent = ""; $("copyBtn").hidden = true; }

  /* ---------- actions ---------- */
  function find(id) { return state.habits.filter(function (h) { return h.id === id; })[0]; }

  function setValue(h, v) {
    v = Math.round(Math.max(0, Math.min(MAX_VALUE, v || 0)) * 100) / 100;
    var day = state.log[selected] || {};
    if (v) day[h.id] = v; else delete day[h.id];
    if (Object.keys(day).length) state.log[selected] = day; else delete state.log[selected];
    save(); render();
  }

  function selectDate(d) {
    var t = today();
    selected = validDate(d) && d <= t ? d : t;
    renderDay(); renderHeat();
  }

  function refocus(container, selector) { var e = container.querySelector(selector); if (e) e.focus({ preventScroll: true }); }

  function openForm(h) {
    editingId = h ? h.id : null;
    $("formTitle").textContent = h ? "Alışkanlığı düzenle" : "Yeni alışkanlık";
    $("fName").value = h ? h.name : ""; $("fEmoji").value = h ? h.emoji : "";
    $("fTarget").value = h ? h.target : 1; $("fUnit").value = h ? h.unit : "kez"; $("fStep").value = h ? h.step : 1;
    $("deleteHabit").hidden = !h;
    $("habitForm").hidden = false; $("addBtn").hidden = true;
    $("habitForm").scrollIntoView({ block: "nearest" });
    $("fName").focus();
  }
  function closeForm() { $("habitForm").hidden = true; $("addBtn").hidden = false; editingId = null; }

  $("habitList").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-action]");
    if (!b) return;
    var h = find(b.dataset.id), a = b.dataset.action, v = value(h, selected);
    if (a === "edit") return openForm(h);
    if (a === "plus") setValue(h, v + h.step);
    if (a === "minus") setValue(h, v - h.step);
    if (a === "check") setValue(h, done(h, selected) ? 0 : h.target);
  });
  $("habitList").addEventListener("change", function (e) {
    if (e.target.dataset.action === "set") setValue(find(e.target.dataset.id), parseFloat(e.target.value));
  });

  $("habitForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("fName").value.trim();
    if (!name) { $("fName").focus(); return; }
    var h = editingId && find(editingId);
    if (!h) {
      if (state.habits.length >= 50) return alert("En fazla 50 alışkanlık ekleyebilirsin.");
      h = { id: "c-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: today() };
      state.habits.push(h);
    }
    h.name = name; h.emoji = $("fEmoji").value.trim() || "⭐"; h.unit = $("fUnit").value.trim();
    h.target = +$("fTarget").value; h.step = +$("fStep").value;
    closeForm(); clearAi(); save(); render();
  });
  $("addBtn").addEventListener("click", function () { openForm(null); });
  $("cancelForm").addEventListener("click", closeForm);
  $("deleteHabit").addEventListener("click", function () {
    var h = find(editingId);
    if (!h || !confirm("“" + h.name + "” ve tüm kayıtları silinsin mi?")) return;
    state.habits = state.habits.filter(function (x) { return x !== h; });
    Object.keys(state.log).forEach(function (d) {
      delete state.log[d][h.id];
      if (!Object.keys(state.log[d]).length) delete state.log[d];
    });
    closeForm(); clearAi(); save(); render();
  });

  $("prevDay").addEventListener("click", function () { selectDate(addDays(selected, -1)); });
  $("nextDay").addEventListener("click", function () { selectDate(addDays(selected, 1)); });
  $("todayBtn").addEventListener("click", function () { selectDate(today()); });
  $("dateInput").addEventListener("change", function () { selectDate(this.value); });
  $("heatSelect").addEventListener("change", renderHeat);

  $("heatmap").addEventListener("click", function (e) {
    var c = e.target.closest(".cell");
    if (!c) return;
    var left = $("heatScroll").scrollLeft;
    selectDate(c.dataset.date);
    $("heatScroll").scrollLeft = left;
    refocus($("heatmap"), '[data-date="' + c.dataset.date + '"]');
    $("todayTitle").scrollIntoView({ block: "center" });
  });
  $("heatmap").addEventListener("keydown", function (e) {
    var move = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
    if (!move || !e.target.dataset.date) return;
    e.preventDefault();
    var next = $("heatmap").querySelector('[data-date="' + addDays(e.target.dataset.date, move) + '"]');
    if (next && !next.disabled) { e.target.tabIndex = -1; next.tabIndex = 0; next.focus(); }
  });

  function scrollHeatToEnd() { $("heatScroll").scrollLeft = $("heatScroll").scrollWidth; }

  /* ---------- demo ---------- */
  function demoState() {
    var s = freshState(), t = today(), seed = 7;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    s.demo = true;
    s.habits.forEach(function (h) { h.created = addDays(t, -83); });
    for (var i = 83; i >= 0; i--) {
      var day = {}, d = addDays(t, -i);
      s.habits.forEach(function (h, k) {
        var chance = 0.42 + (83 - i) / 260 + (k % 3) * 0.07; // slow improvement over time
        var full = rnd() < chance;
        var v = full ? h.target : Math.floor(h.target * rnd() / h.step) * h.step;
        if (i === 0 && k > 2) v = Math.floor(h.target / 2 / h.step) * h.step;
        if (v > 0) day[h.id] = v;
      });
      s.log[d] = day;
    }
    return s;
  }

  $("demoBtn").addEventListener("click", function () {
    var hasReal = Object.keys(state.log).length || state.habits.some(function (h) { return BUILTIN_IDS.indexOf(h.id) < 0; });
    if (hasReal && !confirm("Örnek veriler gösterilecek. Kendi verilerin saklanır ve “Örneği kaldır” ile geri gelir. Devam edilsin mi?")) return;
    try { localStorage.setItem(PRE_DEMO_KEY, JSON.stringify(state)); }
    catch (e) { if (hasReal) return alert("Verilerin güvenle saklanamadığı için örnek yüklenmedi."); }
    state = demoState(); selected = today();
    closeForm(); clearAi(); save(); render(); scrollHeatToEnd();
  });
  $("undoDemoBtn").addEventListener("click", function () {
    if (!confirm("Örnek veriler (üzerinde yaptığın değişiklikler dahil) kaldırılsın mı?")) return;
    var old = null;
    try { old = sanitize(JSON.parse(localStorage.getItem(PRE_DEMO_KEY))); localStorage.removeItem(PRE_DEMO_KEY); } catch (e) { /* none saved */ }
    state = old || freshState(); selected = today();
    closeForm(); clearAi(); save(); render(); scrollHeatToEnd();
  });

  /* ---------- AI review ---------- */
  $("aiBtn").addEventListener("click", function () {
    clearAi();
    if (!hasData(week(today()))) {
      $("aiError").appendChild(el("div", "alert info", "Önce son 7 gün için en az bir kayıt gir ya da “Örnekle doldur”a dokun."));
      return;
    }
    var input = aiInput();
    window.Lab.busy($("aiBtn"), async function () {
      var text = await window.Lab.ai(SLUG, input);
      if (!text.trim()) throw new Error("Yapay zekâdan boş yanıt geldi, tekrar dene.");
      aiText = text;
      $("aiResult").innerHTML = window.Lab.md(text); // Lab.md escapes HTML
      $("copyBtn").hidden = false;
    }, $("aiError"));
  });
  $("copyBtn").addEventListener("click", async function () {
    var ok = await window.Lab.copy(aiText);
    this.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
    var b = this;
    setTimeout(function () { b.textContent = "Kopyala"; }, 1800);
  });

  /* ---------- calendar (.ics) ---------- */
  function icsEscape(s) { return String(s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1"); }
  // RFC 5545: lines are at most 75 octets; never split a UTF-8 character.
  function icsFold(line) {
    var enc = new TextEncoder(), out = "", size = 0;
    Array.from(line).forEach(function (ch) {
      var n = enc.encode(ch).length;
      if (size + n > 75) { out += "\r\n "; size = 1; }
      out += ch; size += n;
    });
    return out;
  }
  function buildIcs(habits, time) {
    var start = today().replace(/-/g, "") + "T" + time.replace(":", "") + "00";
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nejdettut.com//Aliskanlik Takipcisi//TR", "CALSCALE:GREGORIAN"];
    habits.forEach(function (h) {
      var title = icsEscape(h.emoji + " " + h.name + " (" + num(h.target) + " " + h.unit + ")");
      lines.push("BEGIN:VEVENT", "UID:" + h.id + "-" + time.replace(":", "") + "@" + SLUG + ".nejdettut.com", "DTSTAMP:" + stamp,
        "DTSTART:" + start, "DURATION:PT10M", "RRULE:FREQ=DAILY", "SUMMARY:" + title,
        "DESCRIPTION:" + icsEscape("Günlük hedefini işaretle: https://lab.nejdettut.com/" + SLUG),
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + title, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(icsFold).join("\r\n") + "\r\n";
  }
  $("icsBtn").addEventListener("click", function () {
    var habits = Array.prototype.map.call($("icsHabits").querySelectorAll("input:checked"), function (i) { return find(i.value); });
    var time = $("icsTime").value;
    if (!habits.length || !time) { $("icsMsg").textContent = "En az bir alışkanlık ve bir saat seç."; return; }
    window.Lab.download("aliskanlik-hatirlatici.ics", buildIcs(habits, time), "text/calendar;charset=utf-8");
    $("icsMsg").textContent = habits.length + " hatırlatıcı indirildi. Dosyayı açıp takvimine ekle.";
  });

  /* ---------- backup ---------- */
  $("backupBtn").addEventListener("click", function () {
    window.Lab.download("aliskanlik-yedek-" + today() + ".json", JSON.stringify(state, null, 2), "application/json");
    $("backupMsg").textContent = "Yedek indirildi.";
  });
  $("csvBtn").addEventListener("click", function () {
    // Quote every field and neutralise spreadsheet formulas.
    var q = function (v) { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var rows = [["Tarih", "Alışkanlık", "Değer", "Hedef", "Birim", "Tamamlandı"]];
    Object.keys(state.log).sort().forEach(function (d) {
      state.habits.forEach(function (h) {
        if (value(h, d)) rows.push([d, h.name, num(value(h, d)), num(h.target), h.unit, done(h, d) ? "Evet" : "Hayır"]);
      });
    });
    window.Lab.download("aliskanlik-kayitlari.csv", "\ufeff" + rows.map(function (r) { return r.map(q).join(";"); }).join("\r\n"), "text/csv;charset=utf-8");
    $("backupMsg").textContent = "CSV indirildi.";
  });
  $("restoreBtn").addEventListener("click", function () { $("restoreFile").click(); });
  $("restoreFile").addEventListener("change", async function () {
    var file = this.files[0];
    this.value = "";
    if (!file) return;
    try {
      if (file.size > 3e6) throw new Error("Dosya çok büyük.");
      var data;
      try { data = JSON.parse(await file.text()); } catch (e) { throw new Error("Dosya okunamadı: geçerli bir JSON değil."); }
      var next = sanitize(data);
      if (!confirm("Mevcut veriler yedektekilerle değiştirilecek (" + next.habits.length + " alışkanlık, " + Object.keys(next.log).length + " gün). Devam edilsin mi?")) return;
      state = next; selected = today();
      closeForm(); clearAi(); save(); render(); scrollHeatToEnd();
      $("backupMsg").textContent = "Yedek yüklendi.";
    } catch (e) { $("backupMsg").textContent = e.message; }
  });
  $("resetBtn").addEventListener("click", function () {
    if (!confirm("Tüm alışkanlıklar ve kayıtlar kalıcı olarak silinsin mi?")) return;
    try { localStorage.removeItem(PRE_DEMO_KEY); localStorage.removeItem(CORRUPT_KEY); } catch (e) { /* ignore */ }
    state = freshState(); selected = today();
    closeForm(); clearAi(); save(); render();
    $("backupMsg").textContent = "Veriler silindi.";
  });

  /* ---------- lifecycle ---------- */
  function rollover() {
    var t = today();
    if (t === lastToday) return;
    if (selected === lastToday) selected = t;
    lastToday = t; render();
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) rollover(); });
  setInterval(rollover, 60000);
  window.addEventListener("storage", function (e) { if (e.key === KEY) { state = load(); render(); } });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { renderWeek(); });

  state = load();
  selected = lastToday = today();
  render();
  scrollHeatToEnd();
})();
