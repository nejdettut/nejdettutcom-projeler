(function () {
  "use strict";
  var KEY = "lab:birikim-hedefi:goals";
  var DRAFT = "lab:birikim-hedefi:draft";
  var FIELDS = ["name", "goal", "targetDate", "savings", "annualReturn", "inflation", "frequency", "yearlyIncrease", "extraPct"];
  var REFERENCE_INFLATION = "30,08";

  function $(id) { return document.getElementById(id); }
  var money = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
  var compact = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });
  var percent = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
  function tl(v) { return money.format(v); }
  function monthName(ym) {
    var p = ym.split("-");
    return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString("tr-TR", { month: "short", year: "numeric" });
  }

  var goals = load(KEY, []);
  if (!Array.isArray(goals)) goals = [];
  var currentId = null;
  var result = null;
  var lineChart = null, barChart = null;
  var requestNo = 0;

  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  // Turkish number input: "1.500.000,50" -> 1500000.5 ; "32.5" -> 32.5
  function parseNumber(text, isMoney) {
    var s = String(text).replace(/[\s₺%]|TL/gi, "");
    if (s === "") return "";
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    else if (isMoney && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function isoDate(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function readForm() {
    var values = {};
    FIELDS.forEach(function (f) { values[f] = $(f).value.trim(); });
    return values;
  }
  function fillForm(values) {
    FIELDS.forEach(function (f) { $(f).value = values[f] != null ? values[f] : (f === "frequency" ? "monthly" : f === "extraPct" ? "10" : ""); });
    $("extraOut").textContent = "%" + $("extraPct").value;
  }

  function buildBody(values) {
    var labels = { goal: "Hedef tutar", savings: "Mevcut birikim", annualReturn: "Beklenen getiri", inflation: "Beklenen enflasyon", yearlyIncrease: "Yıllık katkı artışı" };
    var body = { frequency: values.frequency, targetDate: values.targetDate, today: isoDate(new Date()), extraPct: Number(values.extraPct) };
    Object.keys(labels).forEach(function (f) {
      var n = parseNumber(values[f], f === "goal" || f === "savings");
      if (Number.isNaN(n)) throw new Error(labels[f] + " alanındaki sayıyı kontrol et.");
      if (n === "" && (f === "goal" || f === "annualReturn" || f === "inflation")) throw new Error(labels[f] + " alanı zorunlu.");
      body[f] = n === "" ? 0 : n;
    });
    if (!values.targetDate) throw new Error("Hedef tarihi seç.");
    return body;
  }

  async function calculate() {
    var values = readForm();
    var mine = ++requestNo;
    var data = await Lab.py("birikim-hedefi", buildBody(values));
    if (mine !== requestNo) return null; // a newer request or edit replaced this one
    result = { data: data, values: values };
    store(DRAFT, values);
    render();
    return data;
  }

  function clearResult() {
    requestNo++;
    result = null;
    $("results").hidden = true;
    $("empty").hidden = false;
  }

  function tile(label, value) {
    return '<div class="tile"><span>' + Lab.esc(label) + "</span><strong>" + Lab.esc(value) + "</strong></div>";
  }

  function render() {
    var d = result.data, v = result.values;
    $("empty").hidden = true;
    $("results").hidden = false;
    var increasing = parseNumber(v.yearlyIncrease) > 0;
    $("headLabel").textContent = (v.name ? v.name + " · " : "") + "Gereken " + d.frequencyLabel.toLocaleLowerCase("tr-TR") + " katkı" + (increasing ? " (ilk yıl)" : "");
    $("payment").textContent = tl(Math.ceil(d.payment));
    var note = d.payment === 0
      ? "Varsayımların gerçekleşirse mevcut birikimin hedefe tek başına yetiyor."
      : d.months + " ay boyunca. Enflasyon olmasaydı " + tl(Math.ceil(d.paymentWithoutInflation)) + " yeterdi.";
    if (increasing && d.payment > 0) note += " Son yılki katkı: " + tl(d.lastPayment) + ".";
    if (v.frequency === "weekly") note += " Haftalık hesapta bir ay 52/12 hafta sayılır.";
    $("headNote").textContent = note;

    $("tiles").innerHTML =
      tile("Hedef tarihte gereken tutar", tl(d.goalNominal)) +
      tile("Enflasyonun hedefe eklediği", tl(d.inflationExtra)) +
      tile("Mevcut birikimin o tarihteki değeri", tl(d.savingsFutureValue)) +
      tile("Toplam yatıracağın katkı", tl(d.totalContributions)) +
      tile("Tahmini toplam getiri", tl(d.totalReturns)) +
      tile("Son birikim (bugünün parasıyla)", tl(d.finalReal)) +
      tile("Reel yıllık getiri", "%" + percent.format(d.realReturnPct));

    renderWhatIf();
    $("rows").innerHTML = d.schedule.map(function (r) {
      return "<tr><td>" + monthName(r.month) + "</td><td>" + tl(r.deposit) + "</td><td>" + tl(r.invested) + "</td><td>" + tl(r.balance) + "</td><td>" + tl(r.real) + "</td><td>" + tl(r.goal) + "</td></tr>";
    }).join("");
    renderCharts();
  }

  function renderWhatIf() {
    var d = result.data, w = d.whatIf;
    if (d.payment === 0) { $("whatIf").textContent = "Katkı gerekmediği için artıracak bir tutar da yok."; return; }
    var text = "Katkını %" + percent.format(w.pct) + " artırıp " + tl(w.payment) + " yatırırsan hedef tarihte " + tl(w.finalBalance) +
      " birikir (bugünün parasıyla " + tl(w.finalReal) + "). ";
    if (w.pct > 0) {
      text += "Hedefin üzerinde " + tl(Math.max(0, w.surplus)) + " kalır. ";
      if (w.monthsEarlier > 0) text += "Hedefe " + w.monthsEarlier + " ay erken, " + monthName(w.reachMonth) + " ayında ulaşırsın.";
      else text += "Hedefe ulaşma ayın değişmez.";
    } else text += "Kaydırıcıyı sağa çekerek farkı gör.";
    $("whatIf").textContent = text;
  }

  function renderCharts() {
    if (!window.Chart) {
      document.querySelectorAll(".chart").forEach(function (el) { el.innerHTML = '<p class="muted small">Grafik kütüphanesi yüklenemedi. Aşağıdaki tabloyu kullanabilirsin.</p>'; });
      return;
    }
    var d = result.data, real = $("realToggle").checked;
    var dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var colors = dark ? ["#3987e5", "#199e70", "#c98500"] : ["#2a78d6", "#1baf7a", "#eda100"];
    var css = getComputedStyle(document.documentElement);
    var ink = css.getPropertyValue("--muted").trim(), grid = css.getPropertyValue("--line").trim();
    Chart.defaults.color = ink;
    Chart.defaults.font.family = "Inter, system-ui, sans-serif";

    // Deflate through the moving goal, which is never zero.
    var baseGoal = d.goalNominal - d.inflationExtra;
    function adjust(value, i) { return real ? value * baseGoal / d.schedule[i].goal : value; }

    function options(stacked) {
      return {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 14, boxHeight: 3 } },
          tooltip: { callbacks: { label: function (c) { return c.dataset.label + ": " + tl(c.parsed.y); } } }
        },
        scales: {
          x: { stacked: stacked, grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0 } },
          y: { stacked: stacked, beginAtZero: true, grid: { color: grid }, ticks: { callback: function (v) { return compact.format(v); } } }
        }
      };
    }
    function line(label, key, color, dash) {
      return { label: label, data: d.schedule.map(function (r, i) { return adjust(r[key], i); }), borderColor: color, backgroundColor: color, borderWidth: 2, borderDash: dash || [], pointRadius: d.schedule.length < 3 ? 4 : 0 };
    }

    if (lineChart) lineChart.destroy();
    if (barChart) barChart.destroy();
    var sets = [line("Birikim", "balance", colors[0]), line("Yatırılan", "invested", colors[1]), line("Hedef", "goal", colors[2], [6, 4])];
    if (result.data.whatIf.pct > 0 && d.payment > 0) sets.push(line("Artırılmış katkıyla", "boosted", colors[0], [2, 3]));
    lineChart = new Chart($("lineChart"), { type: "line", data: { labels: d.schedule.map(function (r) { return monthName(r.month); }), datasets: sets }, options: options(false) });

    var ends = [];
    d.schedule.forEach(function (r, i) { if (r.month.slice(5) === "12" || i === d.schedule.length - 1) ends.push({ year: r.month.slice(0, 4), invested: adjust(r.invested, i), balance: adjust(r.balance, i) }); });
    var surface = css.getPropertyValue("--card").trim();
    function bar(label, color, values) {
      return { label: label, data: values, backgroundColor: color, borderColor: surface, borderWidth: { top: 2 }, maxBarThickness: 24 };
    }
    barChart = new Chart($("barChart"), {
      type: "bar",
      data: {
        labels: ends.map(function (r) { return r.year; }),
        datasets: [
          bar("Yatırılan", colors[1], ends.map(function (r) { return r.invested; })),
          bar("Getiri", colors[0], ends.map(function (r) { return r.balance - r.invested; }))
        ]
      },
      options: options(true)
    });
  }

  function renderGoals() {
    var box = $("goals");
    if (!goals.length) {
      box.innerHTML = '<p class="muted small">Kayıtlı hedefin yok. Birden fazla hedef kaydedip buradan geçiş yapabilirsin.</p>';
      return;
    }
    var total = 0;
    box.innerHTML = goals.map(function (g) {
      total += g.monthly || 0;
      return '<div class="goal"><button type="button" class="open" data-open="' + Lab.esc(g.id) + '" aria-current="' + (g.id === currentId) + '"><strong>' +
        Lab.esc(g.values.name || "Adsız hedef") + "</strong><small>Aylık karşılığı yaklaşık " + Lab.esc(tl(g.monthly || 0)) + "</small></button>" +
        '<button type="button" data-delete="' + Lab.esc(g.id) + '" aria-label="' + Lab.esc((g.values.name || "Adsız hedef") + " hedefini sil") + '">Sil</button></div>';
    }).join("") + (goals.length > 1 ? '<p class="small"><strong>Tüm hedefler için aylık toplam: ' + Lab.esc(tl(total)) + "</strong></p>" : "");
  }

  async function run(button) {
    return Lab.busy(button, calculate, $("error"));
  }

  $("form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var data = await run($("submit"));
    if (data) $("results").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("form").addEventListener("input", function () { $("status").textContent = ""; clearResult(); });

  $("save").addEventListener("click", async function () {
    var data = await run($("save"));
    if (!data) return;
    var values = readForm();
    if (!values.name) values.name = "Hedef " + (goals.length + 1);
    $("name").value = values.name;
    var entry = { id: currentId || String(Date.now()), values: values, monthly: data.monthlyEquivalent };
    var index = goals.findIndex(function (g) { return g.id === entry.id; });
    if (index >= 0) goals[index] = entry; else goals.push(entry);
    currentId = entry.id;
    $("status").textContent = store(KEY, goals) ? "Hedef kaydedildi." : "Tarayıcı depolaması kapalı; hedef yalnızca bu oturumda kalır.";
    renderGoals();
  });

  $("goals").addEventListener("click", async function (e) {
    var button = e.target.closest("button");
    if (!button) return;
    if (button.dataset.delete) {
      var goal = goals.find(function (g) { return g.id === button.dataset.delete; });
      if (!goal || !confirm("“" + (goal.values.name || "Adsız hedef") + "” silinsin mi?")) return;
      goals = goals.filter(function (g) { return g !== goal; });
      if (currentId === goal.id) currentId = null;
      store(KEY, goals);
      renderGoals();
      return;
    }
    var found = goals.find(function (g) { return g.id === button.dataset.open; });
    if (!found) return;
    currentId = found.id;
    fillForm(found.values);
    clearResult();
    renderGoals();
    await run($("submit"));
  });

  $("newGoal").addEventListener("click", function () {
    currentId = null;
    fillForm({});
    clearResult();
    renderGoals();
    $("error").innerHTML = "";
    $("status").textContent = "";
    $("name").focus();
  });

  $("sample").addEventListener("click", async function () {
    currentId = null;
    var date = new Date();
    date.setDate(1);
    date.setFullYear(date.getFullYear() + 3);
    // Illustrative assumptions only, not a forecast.
    fillForm({ name: "Araba peşinatı", goal: "500.000", targetDate: isoDate(date), savings: "100.000", annualReturn: "32", inflation: "25", frequency: "monthly", yearlyIncrease: "20", extraPct: "10" });
    clearResult();
    renderGoals();
    await run($("submit"));
  });

  $("useRef").addEventListener("click", function () {
    $("inflation").value = REFERENCE_INFLATION;
    clearResult();
  });

  var timer;
  $("extraPct").addEventListener("input", function (e) {
    e.stopPropagation(); // moving the slider must not clear the results
    $("extraOut").textContent = "%" + this.value;
    clearTimeout(timer);
    timer = setTimeout(async function () {
      if (!result) return;
      try { await calculate(); } catch (err) { $("error").innerHTML = '<div class="alert err">' + Lab.esc(err.message) + "</div>"; }
    }, 250);
  });

  $("realToggle").addEventListener("change", function () { if (result) renderCharts(); });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { if (result) renderCharts(); });

  $("copy").addEventListener("click", async function () {
    var d = result.data, v = result.values, button = this;
    var text = [
      "Birikim hedefi: " + (v.name || "Adsız hedef"),
      "Hedef (bugünün parasıyla): " + tl(parseNumber(v.goal, true)),
      "Hedef tarihi: " + v.targetDate.split("-").reverse().join("."),
      "Varsayımlar: yıllık getiri %" + v.annualReturn + ", yıllık enflasyon %" + v.inflation,
      "Hedef tarihte gereken tutar: " + tl(d.goalNominal),
      "Gereken " + d.frequencyLabel.toLocaleLowerCase("tr-TR") + " katkı: " + tl(Math.ceil(d.payment)),
      "Yatırım tavsiyesi değildir."
    ].join("\n");
    var ok = await Lab.copy(text);
    button.textContent = ok ? "Kopyalandı" : "Kopyalanamadı";
    setTimeout(function () { button.textContent = "Özeti kopyala"; }, 1500);
  });

  $("csv").addEventListener("click", function () {
    function cell(n) { return n.toFixed(2).replace(".", ","); }
    var lines = ["Ay;Katkı;Yatırılan;Birikim;Bugünün parasıyla;Enflasyonlu hedef"].concat(result.data.schedule.map(function (r) {
      return [r.month, cell(r.deposit), cell(r.invested), cell(r.balance), cell(r.real), cell(r.goal)].join(";");
    }));
    Lab.download("birikim-plani.csv", "\ufeff" + lines.join("\r\n"), "text/csv;charset=utf-8");
  });

  $("print").addEventListener("click", function () { window.print(); });

  $("targetDate").min = isoDate(new Date());
  var draft = load(DRAFT, null);
  if (draft) fillForm(draft);
  renderGoals();
})();
