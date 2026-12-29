(function () {
  "use strict";
  var STORE = "lab:kredi-hesaplayici:state";
  var TAXES = { ihtiyac: [15, 15], tasit: [15, 15], konut: [0, 0] };
  var TYPE_NAMES = { ihtiyac: "İhtiyaç kredisi", tasit: "Taşıt kredisi", konut: "Konut kredisi" };
  var $ = function (id) { return document.getElementById(id); };
  var form = $("loanForm");
  var result = null;   // last response from the API
  var sent = null;     // request body that produced it
  var chart = null;

  var tl = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
  var plain = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
  function money(v) { return tl.format(v); }
  function percent(v) { return "%" + plain.format(v); }

  /** Parses Turkish style numbers: "150.000,50", "3,29", "3.29". Returns NaN if invalid. */
  function parseNumber(text) {
    var s = String(text).replace(/\s|TL|₺|%/g, "");
    if (s.indexOf(",") > -1) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  function required(input, label) {
    var n = parseNumber(input.value);
    if (isNaN(n)) { input.focus(); throw new Error(label + " alanına geçerli bir sayı gir."); }
    return n;
  }

  function loanType() { return form.querySelector("input[name=loanType]:checked").value; }

  function applyTaxDefaults() {
    var type = loanType();
    var rates = TAXES[type].slice();
    if (type === "konut" && $("ownsHome").checked) rates[1] = 15;
    $("kkdfRate").value = rates[0];
    $("bsmvRate").value = rates[1];
    syncTaxSummary();
  }

  function syncTaxSummary() {
    $("ownsHomeBox").hidden = loanType() !== "konut";
    $("taxSummary").textContent = "KKDF %" + $("kkdfRate").value + ", BSMV %" + $("bsmvRate").value;
  }

  /* ---------- Offers ---------- */
  var FIELDS = [
    ["name", "Banka / teklif adı", "text"],
    ["monthlyRate", "Aylık faiz (%)", "decimal"],
    ["term", "Vade (ay)", "numeric"],
    ["allocationFeeRate", "Tahsis ücreti (%)", "decimal"],
    ["otherFees", "Diğer masraflar (TL)", "decimal"]
  ];

  function readOffers() {
    return Array.prototype.map.call($("offers").children, function (box) {
      var offer = {};
      FIELDS.forEach(function (f) { offer[f[0]] = box.querySelector("[data-field=" + f[0] + "]").value; });
      return offer;
    });
  }

  function renderOffers(list) {
    $("offers").innerHTML = list.map(function (offer, i) {
      return '<div class="offer"><div class="head"><strong>Teklif ' + (i + 1) + "</strong>" +
        (list.length > 1 ? '<button type="button" data-remove="' + i + '" aria-label="Teklif ' + (i + 1) + ' sil">Sil</button>' : "") + "</div>" +
        FIELDS.map(function (f) {
          var id = f[0] + i;
          return '<label for="' + id + '">' + f[1] + '</label><input id="' + id + '" data-field="' + f[0] + '" inputmode="' + (f[2] === "text" ? "text" : f[2]) +
            '"' + (f[0] === "name" ? ' maxlength="40"' : "") + ' value="' + Lab.esc(offer[f[0]] || "") + '">';
        }).join("") + "</div>";
    }).join("");
    $("addOffer").hidden = list.length >= 3;
  }

  function emptyOffer() { return { name: "", monthlyRate: "", term: "", allocationFeeRate: "0,5", otherFees: "0" }; }

  /* ---------- Persistence ---------- */
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        loanType: loanType(), ownsHome: $("ownsHome").checked, amount: $("amount").value,
        kkdfRate: $("kkdfRate").value, bsmvRate: $("bsmvRate").value, offers: readOffers()
      }));
    } catch (e) { /* storage unavailable */ }
  }

  function fill(state) {
    var type = TAXES[state.loanType] ? state.loanType : "ihtiyac";
    form.querySelector("input[value=" + type + "]").checked = true;
    $("ownsHome").checked = !!state.ownsHome;
    $("amount").value = state.amount || "";
    applyTaxDefaults();
    if (state.kkdfRate != null) $("kkdfRate").value = state.kkdfRate;
    if (state.bsmvRate != null) $("bsmvRate").value = state.bsmvRate;
    syncTaxSummary();
    renderOffers(Array.isArray(state.offers) && state.offers.length ? state.offers.slice(0, 3) : [emptyOffer()]);
  }

  /* ---------- Calculation ---------- */
  function buildRequest() {
    var offers = Array.prototype.map.call($("offers").children, function (box, i) {
      var get = function (f) { return box.querySelector("[data-field=" + f + "]"); };
      var label = "Teklif " + (i + 1) + ": ";
      var optional = function (f, text) { return get(f).value.trim() ? required(get(f), label + text) : 0; };
      return {
        name: get("name").value.trim() || "Teklif " + (i + 1),
        monthlyRate: required(get("monthlyRate"), label + "aylık faiz"),
        term: required(get("term"), label + "vade"),
        allocationFeeRate: optional("allocationFeeRate", "tahsis ücreti"),
        otherFees: optional("otherFees", "diğer masraflar")
      };
    });
    return {
      loanType: loanType(),
      amount: required($("amount"), "Kredi tutarı"),
      kkdfRate: required($("kkdfRate"), "KKDF"),
      bsmvRate: required($("bsmvRate"), "BSMV"),
      offers: offers
    };
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    Lab.busy($("calculate"), async function () {
      var body = buildRequest();
      var data = await Lab.py("kredi-hesaplayici", body);
      sent = body; result = data;
      save();
      show();
    }, $("formError"));
  });

  function warningsFor(data) {
    var list = [];
    data.offers.forEach(function (o, i) {
      var name = Lab.esc(o.name);
      if (data.loanType === "ihtiyac") {
        var limit = data.amount <= 250000 ? 36 : 24;
        if (o.term > limit) list.push(name + ": bu tutarda yasal azami vade " + limit + " ay. Banka bu vadeyi veremeyebilir.");
      }
      if (sent.offers[i].allocationFeeRate > 0.5) list.push(name + ": tahsis ücreti yasal üst sınır olan binde 5'i (%0,5) aşıyor.");
    });
    return list.map(function (t) { return '<div class="alert info">' + t + "</div>"; }).join("");
  }

  var ROWS = [
    ["Vade", "term", function (v) { return v + " ay"; }],
    ["Aylık faiz", "monthlyRate", percent],
    ["Aylık taksit", "installment", money, true],
    ["Toplam faiz", "totalInterest", money, true],
    ["Toplam KKDF", "totalKkdf", money],
    ["Toplam BSMV", "totalBsmv", money],
    ["Masraflar (vergisiyle)", "fees", money],
    ["Toplam geri ödeme + masraf", "grandTotal", money, true],
    ["Kredinin toplam maliyeti", "totalCost", money, true],
    ["Yıllık efektif faiz (vergili)", "annualEffectiveRate", percent, true],
    ["Yıllık efektif maliyet (masraflı)", "annualEffectiveCost", percent, true]
  ];

  function renderCompare() {
    var offers = result.offers;
    $("compare").innerHTML = "<thead><tr><th scope=col>Kalem</th>" + offers.map(function (o) { return "<th scope=col>" + Lab.esc(o.name) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + ROWS.map(function (row) {
        var values = offers.map(function (o) { return o[row[1]]; });
        var min = Math.min.apply(null, values);
        var mark = row[3] && offers.length > 1 && values.some(function (v) { return v !== min; });
        return "<tr><td>" + row[0] + "</td>" + values.map(function (v) {
          return mark && v === min ? '<td class="best">✓ ' + row[2](v) + "</td>" : "<td>" + row[2](v) + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</tbody>";
  }

  function current() { return result.offers[Number($("detailOffer").value) || 0]; }

  function renderDetail() {
    var o = current();
    $("stats").innerHTML = [
      ["Aylık taksit", money(o.installment)],
      ["Toplam geri ödeme", money(o.totalPayment)],
      ["Faiz + vergi", money(o.totalInterest + o.totalKkdf + o.totalBsmv)],
      ["Yıllık efektif maliyet", percent(o.annualEffectiveCost)]
    ].map(function (s) { return '<div class="stat"><span>' + s[0] + "</span><strong>" + s[1] + "</strong></div>"; }).join("");

    var cell = function (v) { return "<td>" + money(v) + "</td>"; };
    $("schedule").innerHTML = "<thead><tr>" + ["Ay", "Taksit", "Anapara", "Faiz", "KKDF", "BSMV", "Kalan"].map(function (h) { return "<th scope=col>" + h + "</th>"; }).join("") +
      "</tr></thead><tbody>" + o.schedule.map(function (r) {
        return "<tr><td>" + r.no + "</td>" + [r.payment, r.principal, r.interest, r.kkdf, r.bsmv, r.balance].map(cell).join("") + "</tr>";
      }).join("") + "</tbody><tfoot><tr><td>Toplam</td>" + [o.totalPayment, result.amount, o.totalInterest, o.totalKkdf, o.totalBsmv].map(cell).join("") + "<td></td></tr></tfoot>";

    $("earlyMonth").value = o.term > 1 ? Math.min(o.term - 1, Math.max(1, Math.floor(o.term / 3))) : "";
    $("earlyResult").innerHTML = ""; $("earlyError").innerHTML = "";
    drawChart();
  }

  function drawChart() {
    var o = current();
    if (chart) { chart.destroy(); chart = null; }
    if (!window.Chart) { $("chartError").hidden = false; return; }
    var yearly = o.schedule.length > 36;
    var groups = [];
    o.schedule.forEach(function (r, i) {
      var key = yearly ? Math.floor(i / 12) : i;
      var g = groups[key] || (groups[key] = { label: yearly ? (key + 1) + ". yıl" : String(r.no), principal: 0, interest: 0, tax: 0 });
      g.principal += r.principal; g.interest += r.interest; g.tax += r.kkdf + r.bsmv;
    });
    $("chartTitle").textContent = (yearly ? "Yıllara" : "Aylara") + " göre anapara, faiz ve vergi";
    var css = getComputedStyle(document.documentElement);
    var color = function (n) { return css.getPropertyValue(n).trim(); };
    var sets = [["Anapara", "principal", "--s1"], ["Faiz", "interest", "--s2"], ["KKDF + BSMV", "tax", "--s3"]];
    if (!(o.totalKkdf + o.totalBsmv)) sets.pop();
    chart = new Chart($("chart"), {
      type: "bar",
      data: {
        labels: groups.map(function (g) { return g.label; }),
        datasets: sets.map(function (s) {
          return { label: s[0], data: groups.map(function (g) { return Math.round(g[s[1]] * 100) / 100; }), backgroundColor: color(s[2]), borderColor: color("--card"), borderWidth: { top: 1 }, maxBarThickness: 36 };
        })
      },
      options: {
        maintainAspectRatio: false, animation: false,
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: color("--muted") } },
          y: { stacked: true, grid: { color: color("--line") }, ticks: { color: color("--muted"), callback: function (v) { return new Intl.NumberFormat("tr-TR", { notation: "compact" }).format(v); } } }
        },
        plugins: {
          legend: { labels: { color: color("--text"), boxWidth: 12 } },
          tooltip: { callbacks: { label: function (c) { return c.dataset.label + ": " + money(c.raw); } } }
        }
      }
    });
  }

  function show() {
    $("empty").hidden = true; $("results").hidden = false; $("stale").hidden = true;
    $("warnings").innerHTML = warningsFor(result);
    var best = 0;
    result.offers.forEach(function (o, i) { if (o.totalCost < result.offers[best].totalCost) best = i; });
    $("detailOffer").innerHTML = result.offers.map(function (o, i) { return '<option value="' + i + '">' + Lab.esc(o.name) + "</option>"; }).join("");
    $("detailOffer").value = best;
    renderCompare();
    renderDetail();
    $("results").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function markStale() {
    if (result) $("stale").hidden = false;
  }

  /* ---------- Early payment ---------- */
  $("earlyType").addEventListener("change", function () {
    $("earlyAmountBox").hidden = this.value === "full";
    $("earlyResult").innerHTML = "";
  });

  $("earlyForm").addEventListener("submit", function (event) {
    event.preventDefault();
    if (!result) return;
    Lab.busy($("earlyButton"), async function () {
      var type = $("earlyType").value;
      var request = { offerIndex: Number($("detailOffer").value), month: required($("earlyMonth"), "Taksit sayısı"), mode: type === "installment" ? "installment" : "term" };
      if (type !== "full") request.amount = required($("earlyAmount"), "Ara ödeme tutarı");
      if ($("earlyPenalty").value.trim()) request.penaltyRate = required($("earlyPenalty"), "Tazminat");
      $("earlyResult").innerHTML = "";
      var data = await Lab.py("kredi-hesaplayici", Object.assign({}, sent, { prepayment: request }));
      var p = data.prepayment;
      var stats = [
        ["Şimdi ödeyeceğin", money(p.payNow)],
        ["Net kazancın", money(p.saving)],
        ["Ödenmeyecek faiz", money(p.interestSaved)],
        ["Tazminat (" + percent(p.penaltyRate) + ")", money(p.penalty)],
        ["Yeni toplam ödeme", money(p.newTotal)]
      ];
      if (!p.full) stats.push(["Yeni vade", p.newTerm + " ay"], ["Yeni taksit", money(p.newInstallment)]);
      $("earlyResult").innerHTML = '<div class="stats">' + stats.map(function (s) { return '<div class="stat"><span>' + s[0] + "</span><strong>" + s[1] + "</strong></div>"; }).join("") + "</div>" +
        (p.full ? '<p class="small muted">' + p.month + ". taksitten sonra kredi tamamen kapanır. Kalan anapara: " + money(p.balanceBefore) + ".</p>" : "") +
        (p.saving < 0 ? '<div class="alert info">Tazminat, kazanacağın tutardan fazla; bu ödeme zararına olur.</div>' : "");
    }, $("earlyError"));
  });

  /* ---------- Export ---------- */
  function csvCell(v) {
    if (typeof v === "number") return String(v.toFixed(2)).replace(".", ",");
    var s = String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // block spreadsheet formula injection
    return '"' + s.replace(/"/g, '""') + '"';
  }

  $("csv").addEventListener("click", function () {
    var o = current();
    var rows = [["Kredi türü", TYPE_NAMES[result.loanType]], ["Teklif", o.name], ["Kredi tutarı", result.amount], [],
      ["Ay", "Taksit", "Anapara", "Faiz", "KKDF", "BSMV", "Kalan"]];
    o.schedule.forEach(function (r) { rows.push([String(r.no), r.payment, r.principal, r.interest, r.kkdf, r.bsmv, r.balance]); });
    rows.push(["Toplam", o.totalPayment, result.amount, o.totalInterest, o.totalKkdf, o.totalBsmv]);
    Lab.download("odeme-plani.csv", "\ufeff" + rows.map(function (r) { return r.map(csvCell).join(";"); }).join("\r\n"), "text/csv;charset=utf-8");
  });

  $("copySummary").addEventListener("click", async function () {
    var button = this;
    var text = TYPE_NAMES[result.loanType] + ", " + money(result.amount) + " (tahmini)\n\n" + result.offers.map(function (o) {
      return o.name + " (" + percent(o.monthlyRate) + ", " + o.term + " ay)\n  Taksit: " + money(o.installment) + "\n  Toplam geri ödeme + masraf: " + money(o.grandTotal) + "\n  Yıllık efektif maliyet: " + percent(o.annualEffectiveCost);
    }).join("\n\n");
    button.textContent = (await Lab.copy(text)) ? "Kopyalandı ✓" : "Kopyalanamadı";
    setTimeout(function () { button.textContent = "Özeti kopyala"; }, 1800);
  });

  $("print").addEventListener("click", function () { window.print(); });
  $("detailOffer").addEventListener("change", renderDetail);

  /* ---------- Form controls ---------- */
  form.addEventListener("input", function () { syncTaxSummary(); markStale(); save(); });
  form.addEventListener("change", function (event) {
    if (event.target.name === "loanType" || event.target.id === "ownsHome") { applyTaxDefaults(); markStale(); save(); }
  });

  $("addOffer").addEventListener("click", function () {
    var list = readOffers();
    if (list.length >= 3) return;
    var last = list[list.length - 1];
    var next = emptyOffer();
    next.term = last.term;
    list.push(next);
    renderOffers(list); markStale(); save();
    $("name" + (list.length - 1)).focus();
  });

  $("offers").addEventListener("click", function (event) {
    var index = event.target.getAttribute("data-remove");
    if (index === null) return;
    var list = readOffers();
    list.splice(Number(index), 1);
    renderOffers(list); markStale(); save();
  });

  $("sample").addEventListener("click", function () {
    var make = function (name, rate, term, fee, other) { return { name: name, monthlyRate: rate, term: term, allocationFeeRate: fee, otherFees: other }; };
    fill({ loanType: "ihtiyac", amount: "150.000", offers: [make("A Bankası", "3,29", "36", "0,5", "0"), make("B Bankası", "3,09", "36", "0,5", "2.500"), make("C Bankası", "3,49", "24", "0", "0")] });
    save();
    form.requestSubmit();
  });

  $("clear").addEventListener("click", function () {
    try { localStorage.removeItem(STORE); } catch (e) { /* storage unavailable */ }
    fill({});
    result = null; sent = null;
    $("results").hidden = true; $("empty").hidden = false; $("formError").innerHTML = "";
  });

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { if (result) drawChart(); });

  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE)); } catch (e) { /* ignore */ }
  fill(saved || {});
})();
