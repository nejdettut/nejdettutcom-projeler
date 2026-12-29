(function () {
  "use strict";
  var KEY = "lab:maas-hesaplayici:v1";
  var MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  // Must match DEFAULTS in /api/maas-hesaplayici.py
  var DEFAULTS = {
    min_wage: 33030, sgk_ceiling: 297270, sgk_employee: 14, unemployment_employee: 1,
    sgk_employer: 21.75, unemployment_employer: 2, stamp_rate: 0.759,
    brackets: [[190000, 15], [400000, 20], [1500000, 27], [5300000, 35], [null, 40]]
  };
  var PARAMS = [
    ["min_wage", "Brüt asgari ücret (TL)"], ["sgk_ceiling", "SGK prim tavanı (TL)"],
    ["sgk_employee", "SGK işçi payı (%)"], ["unemployment_employee", "İşsizlik işçi payı (%)"],
    ["sgk_employer", "SGK işveren payı, indirimsiz (%)"], ["unemployment_employer", "İşsizlik işveren payı (%)"],
    ["stamp_rate", "Damga vergisi oranı (%)"]
  ];
  var INPUTS = ["amount", "raiseRate", "raiseMonth", "discount", "previousBase"];
  var $ = function (id) { return document.getElementById(id); };
  var money = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var whole = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
  var compact = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });
  var last = null;

  function fmt(n) { return money.format(n); }
  function mode() { return document.querySelector("input[name=mode]:checked").value; }

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try {
      var state = { mode: mode(), params: readParams() };
      INPUTS.forEach(function (id) { state[id] = $(id).value; });
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) { /* storage may be unavailable */ }
  }

  function renderSettings(params) {
    $("paramFields").innerHTML = PARAMS.map(function (p) {
      return '<div><label for="p_' + p[0] + '">' + p[1] + '</label><input id="p_' + p[0] + '" type="number" step="any" min="0" value="' + Lab.esc(params[p[0]]) + '"></div>';
    }).join("");
    $("bracketFields").innerHTML = params.brackets.map(function (b, i) {
      var isLast = i === params.brackets.length - 1;
      return '<div class="bracket"><div><label for="bl' + i + '">' + (i + 1) + ". dilim üst sınırı (TL)</label>" +
        '<input id="bl' + i + '" type="number" min="0" ' + (isLast ? 'disabled placeholder="ve üzeri"' : 'value="' + Lab.esc(b[0]) + '"') + "></div>" +
        '<div><label for="br' + i + '">Oran (%)</label><input id="br' + i + '" type="number" step="any" min="0" value="' + Lab.esc(b[1]) + '"></div></div>';
    }).join("");
  }

  function readParams() {
    var params = {};
    PARAMS.forEach(function (p) { params[p[0]] = $("p_" + p[0]).value; });
    params.brackets = DEFAULTS.brackets.map(function (_, i) {
      return [i === DEFAULTS.brackets.length - 1 ? null : $("bl" + i).value, $("br" + i).value];
    });
    return params;
  }

  function setMode(value) {
    document.querySelector("input[name=mode][value=" + value + "]").checked = true;
    $("amountLabel").textContent = value === "net" ? "Hedeflenen aylık net maaş (TL)" : "Aylık brüt maaş (TL)";
  }

  function hideResult() { last = null; $("result").hidden = true; $("empty").hidden = false; }

  function calculate() {
    $("error").innerHTML = "";
    if (!$("amount").value) {
      hideResult();
      $("error").innerHTML = '<div class="alert err">Lütfen maaş tutarını gir.</div>';
      $("amount").focus();
      return;
    }
    save();
    var body = {
      mode: mode(), amount: $("amount").value, raise_rate: $("raiseRate").value || 0,
      raise_month: $("raiseMonth").value, discount: $("discount").value,
      previous_base: $("previousBase").value || 0, params: readParams()
    };
    return Lab.busy($("calcBtn"), async function () {
      try {
        var data = await Lab.py("maas-hesaplayici", body);
        if (!data.months) throw new Error("Hesaplama yapılamadı.");
        last = data;
        render(data);
      } catch (e) {
        hideResult();
        throw e instanceof TypeError ? new Error("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.") : e;
      }
    }, $("error"));
  }

  function render(data) {
    var t = data.totals, isNet = data.mode === "net";
    var tiles = [
      isNet ? ["Ocak ayı gereken brüt", data.months[0].gross] : ["Ocak ayı net maaş", data.months[0].net],
      isNet ? ["Aylık ortalama brüt", data.average_gross] : ["Aylık ortalama net", data.average_net],
      ["Yıllık net toplam", t.net],
      ["Yıllık işveren maliyeti", t.employer_cost]
    ];
    $("tiles").innerHTML = tiles.map(function (x) {
      return '<div class="card tile"><span>' + x[0] + "</span><b>" + fmt(x[1]) + " TL</b></div>";
    }).join("");
    $("empty").hidden = true;
    $("result").hidden = false; // must be visible before the chart is measured
    var key = isNet ? "gross" : "net";
    $("chartTitle").textContent = isNet ? "Aylara göre gereken brüt maaş" : "Aylara göre net maaş";
    chart(data.months, key);
    table($("payTable"), data, [["gross", "Brüt"], ["net", "Net"], ["sgk", "SGK işçi"], ["unemployment", "İşsizlik"], ["tax_base", "GV matrahı"],
      ["cumulative_base", "Kümülatif matrah"], ["tax_exemption", "GV istisnası"], ["income_tax", "Gelir vergisi"],
      ["stamp_tax", "Damga v."]]);
    table($("costTable"), data, [["gross", "Brüt"], ["employer_sgk", "SGK işveren"], ["employer_unemployment", "İşsizlik işveren"], ["employer_cost", "Toplam maliyet"]]);
  }

  function table(el, data, cols) {
    el.innerHTML = '<thead><tr><th scope="col">Ay</th>' + cols.map(function (c) { return '<th scope="col">' + c[1] + "</th>"; }).join("") + "</tr></thead><tbody>" +
      data.months.map(function (m) {
        return '<tr><th scope="row">' + m.month + "</th>" + cols.map(function (c) { return "<td>" + fmt(m[c[0]]) + "</td>"; }).join("") + "</tr>";
      }).join("") + '</tbody><tfoot><tr><th scope="row">Toplam</th>' +
      cols.map(function (c) { return "<td>" + (c[0] in data.totals ? fmt(data.totals[c[0]]) : "—") + "</td>"; }).join("") + "</tr></tfoot>";
  }

  // Single-series column chart, drawn as inline SVG at the container's real width.
  function chart(months, key) {
    var box = $("chart"), W = Math.max(box.clientWidth, 240);
    var H = 240, L = 46, B = 22, T = 18;
    var max = Math.max.apply(null, months.map(function (m) { return m[key]; }));
    var step = Math.pow(10, Math.floor(Math.log10(max / 4)));
    step *= [1, 2, 2.5, 5, 10].filter(function (k) { return k * step * 4 >= max; })[0] || 10;
    var top = step * Math.ceil(max / step), slot = (W - L) / 12, bw = Math.min(24, slot - 4);
    var y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="group" aria-label="Aylık tutar sütun grafiği">';
    for (var v = 0; v <= top + step / 2; v += step) {
      svg += '<line class="gridline" x1="' + L + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + compact.format(v) + "</text>";
    }
    months.forEach(function (m, i) {
      var x = L + i * slot + (slot - bw) / 2, yy = y(m[key]), base = y(0), r = Math.min(4, base - yy);
      var label = m.month + ": " + fmt(m[key]) + " TL";
      svg += '<g tabindex="0" role="img" aria-label="' + label + '" data-label="' + label + '"><title>' + label + "</title>" +
        '<rect class="hit" x="' + (L + i * slot) + '" y="' + T + '" width="' + slot + '" height="' + (H - T - B) + '"/>' +
        '<path class="bar" d="M' + x + " " + base + "V" + (yy + r) + "q0 " + -r + " " + r + " " + -r + "h" + (bw - 2 * r) + "q" + r + " 0 " + r + " " + r + "V" + base + 'Z"/>' +
        '<text x="' + (x + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + (slot < 28 ? i + 1 : m.month.slice(0, 3)) + "</text>" +
        (i === 0 || i === 11 ? '<text x="' + (x + bw / 2) + '" y="' + (yy - 5) + '" text-anchor="middle">' + (W < 500 ? compact.format(m[key]) : whole.format(m[key])) + "</text>" : "") + "</g>";
    });
    box.innerHTML = svg + "</svg>";
    box.querySelectorAll("g").forEach(function (g) {
      ["pointerenter", "focus", "click"].forEach(function (name) {
        g.addEventListener(name, function () { $("chartNote").textContent = g.getAttribute("data-label"); });
      });
    });
  }

  function csv() {
    var cols = [["month", "Ay"], ["gross", "Brüt"], ["sgk", "SGK işçi"], ["unemployment", "İşsizlik işçi"], ["tax_base", "GV matrahı"],
      ["cumulative_base", "Kümülatif matrah"], ["tax_exemption", "GV istisnası"], ["income_tax", "Gelir vergisi"], ["stamp_exemption", "Damga istisnası"],
      ["stamp_tax", "Damga vergisi"], ["net", "Net"], ["employer_sgk", "SGK işveren"], ["employer_unemployment", "İşsizlik işveren"], ["employer_cost", "İşveren maliyeti"]];
    var cell = function (v) { return typeof v === "number" ? v.toFixed(2).replace(".", ",") : v; };
    var rows = [cols.map(function (c) { return c[1]; })].concat(last.months.map(function (m) {
      return cols.map(function (c) { return cell(m[c[0]]); });
    }), [cols.map(function (c, i) { return i === 0 ? "Toplam" : (c[0] in last.totals ? cell(last.totals[c[0]]) : ""); })]);
    return "\ufeff" + rows.map(function (r) { return r.join(";"); }).join("\r\n");
  }

  function summary() {
    return "Maaş hesabı (tahmini)\n" + last.months.map(function (m) {
      return m.month + ": brüt " + fmt(m.gross) + " TL, net " + fmt(m.net) + " TL";
    }).join("\n") + "\nYıllık net: " + fmt(last.totals.net) + " TL\nYıllık işveren maliyeti: " + fmt(last.totals.employer_cost) + " TL";
  }

  var saved = load();
  $("raiseMonth").innerHTML = MONTHS.map(function (m, i) { return '<option value="' + (i + 1) + '">' + m + "</option>"; }).join("");
  $("raiseMonth").value = "7";
  var params = Object.assign({}, DEFAULTS, saved.params);
  if (!Array.isArray(params.brackets) || params.brackets.length !== DEFAULTS.brackets.length) params.brackets = DEFAULTS.brackets;
  renderSettings(params);
  INPUTS.forEach(function (id) { if (saved[id] !== undefined) $(id).value = saved[id]; });
  setMode(saved.mode === "net" ? "net" : "gross");

  $("form").addEventListener("submit", function (e) { e.preventDefault(); calculate(); });
  document.querySelectorAll("input[name=mode]").forEach(function (r) {
    r.addEventListener("change", function () { setMode(r.value); $("amount").value = ""; hideResult(); $("error").innerHTML = ""; });
  });
  // Any edit makes the shown result stale.
  [$("form"), $("settings")].forEach(function (el) { el.addEventListener("input", function () { hideResult(); save(); }); });
  $("sampleBtn").addEventListener("click", function () {
    $("amount").value = mode() === "net" ? "60000" : "80000";
    calculate();
  });
  $("resetBtn").addEventListener("click", function () { renderSettings(DEFAULTS); hideResult(); save(); });
  $("csvBtn").addEventListener("click", function () { Lab.download("maas-hesabi-2026.csv", csv(), "text/csv;charset=utf-8"); });
  $("copyBtn").addEventListener("click", async function () {
    var btn = this;
    btn.textContent = (await Lab.copy(summary())) ? "Kopyalandı ✓" : "Kopyalanamadı";
    setTimeout(function () { btn.textContent = "Özeti kopyala"; }, 1500);
  });
  $("printBtn").addEventListener("click", function () { window.print(); });
  var timer;
  window.addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { if (last) chart(last.months, last.mode === "net" ? "gross" : "net"); }, 150);
  });
})();
