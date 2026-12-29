/* Kira Artış Hesaplayıcı — UI. The calculation runs in /api/kira-artis-hesaplayici.py */
(function () {
  "use strict";

  // TÜİK data month → CPI change by twelve-month averages (%). See README for sources.
  var DEFAULT_RATES = {
    "2025-11": 35.91, "2025-12": 34.88, "2026-01": 33.98, "2026-02": 33.39, "2026-03": 32.82,
    "2026-04": 32.43, "2026-05": 32.24, "2026-06": 32.03, "2026-07": 31.90, "2026-08": 31.79,
    "2026-09": 31.49, "2026-10": 31.23, "2026-11": 31.13
  };
  var MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  var FIELDS = ["rent", "renewal", "propertyType", "currency", "demand", "contractRate", "startMonth", "manualRate", "inflation", "inflationStep"];
  var INPUT_KEY = "lab:kira-artis-hesaplayici:inputs";
  var RATES_KEY = "lab:kira-artis-hesaplayici:rates";

  function $(id) { return document.getElementById(id); }
  function load(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }
  function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage disabled */ } }

  var overrides = load(RATES_KEY); // only user edits, so new default rows still show up
  var last = null;

  function allRates() { return Object.assign({}, DEFAULT_RATES, overrides); }
  function monthLabel(key) { var p = key.split("-"); return MONTHS[+p[1] - 1] + " " + p[0]; }
  function nextMonth(key) {
    var p = key.split("-"), y = +p[0], m = +p[1] + 1;
    if (m > 12) { m = 1; y++; }
    return y + "-" + String(m).padStart(2, "0");
  }
  function money(n) { return n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function pct(n) { return "%" + n.toLocaleString("tr-TR", { maximumFractionDigits: 2 }); }
  function parseRate(text) {
    var n = Number(String(text).trim().replace("%", "").replace(",", "."));
    return String(text).trim() !== "" && isFinite(n) && n >= 0 && n <= 1000 ? n : null;
  }
  function alertBox(text, type) { return '<div class="alert ' + (type || "info") + '">' + Lab.esc(text) + "</div>"; }

  function renderRates() {
    var rates = allRates();
    $("rates").innerHTML = Object.keys(rates).sort().reverse().map(function (key) {
      return "<tr><td>" + monthLabel(key) + (key in overrides ? ' <span class="pill">düzenlendi</span>' : "") + "</td><td>" +
        monthLabel(nextMonth(key)) + '</td><td><input inputmode="decimal" data-month="' + key + '" aria-label="' + monthLabel(key) +
        ' oranı (%)" value="' + String(rates[key].toFixed(2)).replace(".", ",") + '"></td></tr>';
    }).join("");
  }

  function readForm() {
    var body = {};
    FIELDS.forEach(function (id) { body[id] = $(id).value.trim(); });
    return body;
  }
  function fillForm(values) {
    FIELDS.forEach(function (id) { if (values[id] !== undefined) $(id).value = values[id]; });
    showInflation();
  }
  function showInflation() { $("inflationOut").textContent = "%" + $("inflation").value; }

  function summaryText(r) {
    return [
      "Kira Artış Hesabı (" + r.renewal + " yenilemesi)",
      "Mevcut kira: " + money(r.rent),
      "Uygulanan oran: " + pct(r.appliedRate) + (r.provisional ? " (tahmini)" : ""),
      "En yüksek yeni kira: " + money(r.newRent),
      "Aylık artış: " + money(r.increase) + " | Yıllık artış: " + money(r.yearlyIncrease),
      r.dataMonth ? "Dayanak: TÜİK " + r.dataMonth + " verisi, 12 aylık ortalama TÜFE " + pct(r.cpiRate) : "Dayanak: elle girilen oran",
      "Bilgilendirme amaçlıdır; resmî veriden ve bir avukattan doğrulayın."
    ].join("\n");
  }

  function noticeText(r) {
    var unit = $("currency").value === "FX" ? "" : " TL";
    var reason = {
      tufe: "Türk Borçlar Kanunu'nun 344. maddesi uyarınca on iki aylık ortalama TÜFE değişim oranı (" + pct(r.appliedRate) + ")",
      sozlesme: "kira sözleşmemizde kararlaştırılan artış oranı (" + pct(r.appliedRate) + ")",
      doviz: "döviz cinsinden kirada Türk Borçlar Kanunu'nun 344. maddesi gereği beş yıl dolmadan artış yapılamaması"
    }[r.basis];
    return "Sayın ……………,\n\n" +
      "…………… adresindeki kiralanana ilişkin sözleşmemiz " + r.renewal + " döneminde yenilenmektedir. " +
      "Yeni dönemde " + reason + " esas alındığında, aylık " + money(r.rent) + unit + " olan kira bedelinin en fazla " +
      money(r.newRent) + unit + " olabileceğini bilginize sunarım.\n\nSaygılarımla,\nAd Soyad:\nTarih:\nİmza:";
  }

  function csv(r) {
    var num = function (n) { return n.toFixed(2).replace(".", ","); };
    return "\ufeffDönem;Varsayılan artış (%);Aylık kira;Yıllık toplam;Birikimli toplam\n" + r.projection.map(function (p, i) {
      return [p.period, i ? num(p.rate) : num(r.appliedRate), num(p.monthly), num(p.yearly), num(p.cumulative)].join(";");
    }).join("\n");
  }

  function render(r) {
    var unit = $("currency").value === "FX" ? "" : " ₺";
    var max = Math.max.apply(null, r.projection.map(function (p) { return p.monthly; }));
    var basis = r.basis === "doviz" ? "Döviz kirasında 5 yıl artış yok" :
      r.basis === "sozlesme" ? "Sözleşmedeki oran uygulandı: " + pct(r.appliedRate) :
      (r.dataMonth ? "TÜİK " + r.dataMonth + " verisi: " : "Elle girilen oran: ") + pct(r.appliedRate);
    var heading = $("propertyType").value === "catisiz" ? "Hesaplanan yeni kira" : "En yüksek yeni kira";

    var demand = "";
    if (r.demand) {
      demand = r.demand.withinLimit
        ? '<div class="alert info"><strong class="ok">Sınırın içinde.</strong> İstenen ' + money(r.demand.amount) + unit + " (" + pct(r.demand.rate) + " artış) hesaplanan tutarı aşmıyor.</div>"
        : '<div class="alert err"><strong>Sınır aşılıyor.</strong> İstenen ' + money(r.demand.amount) + unit + " (" + pct(r.demand.rate) + " artış), hesaplanan tutardan " + money(r.demand.excess) + unit + " fazla.</div>";
    }

    $("result").innerHTML =
      '<div class="card"><h2>' + r.renewal + " yenilemesi" + (r.provisional ? ' <span class="pill">tahmini</span>' : "") + "</h2>" +
      '<p class="small muted">' + Lab.esc(basis) + (r.tenancyYears === null ? "" : " · Kiracılık süresi: " + r.tenancyYears + " yıl") + "</p>" +
      '<div class="stats">' +
      '<div class="stat main"><span>' + heading + " (aylık)</span><b>" + money(r.newRent) + unit + "</b></div>" +
      '<div class="stat"><span>Aylık artış</span><b>+' + money(r.increase) + unit + "</b></div>" +
      '<div class="stat"><span>12 ayda toplam fark</span><b>+' + money(r.yearlyIncrease) + unit + "</b></div></div>" +
      demand + r.warnings.map(function (w) { return alertBox(w); }).join("") +
      "<h2 style=\"margin-top:22px\">5 yıllık projeksiyon</h2>" +
      '<p class="small muted">İlk yıl bugünkü hesaptır; sonraki yıllar sizin enflasyon varsayımınıza dayanır, tahmin niteliğindedir.</p>' +
      '<div class="scroll"><table><thead><tr><th scope="col">Dönem</th><th scope="col" class="num">Artış</th><th scope="col" class="num">Aylık kira</th><th scope="col" class="num hide">Yıllık toplam</th></tr></thead><tbody>' +
      r.projection.map(function (p, i) {
        return "<tr><td>" + p.period + '<div class="bar" style="width:' + (p.monthly / max * 100).toFixed(1) + '%"></div></td><td class="num">' +
          pct(i ? p.rate : r.appliedRate) + '</td><td class="num">' + money(p.monthly) + unit + '</td><td class="num hide">' + money(p.yearly) + unit + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      "<p><strong>5 yılda toplam ödenecek:</strong> " + money(r.projection[r.projection.length - 1].cumulative) + unit + "</p>" +
      '<div class="row noprint"><button type="button" class="btn" data-act="copy">Özeti kopyala</button>' +
      '<button type="button" class="btn ghost" data-act="csv">CSV indir</button>' +
      '<button type="button" class="btn ghost" data-act="print">Yazdır</button></div>' +
      '<details class="noprint"><summary>Karşı tarafa yazılı bildirim taslağı</summary>' +
      '<label for="notice">Metni düzenleyebilirsiniz</label><textarea id="notice" rows="10"></textarea>' +
      '<div class="row"><button type="button" class="btn ghost" data-act="notice">Metni kopyala</button>' +
      '<button type="button" class="btn ghost" data-act="txt">.txt indir</button></div></details></div>';
    $("notice").value = noticeText(r);
  }

  function calculate() {
    var body = readForm();
    save(INPUT_KEY, body);
    $("result").innerHTML = "";
    last = null;
    if (!body.rent || !body.renewal) {
      $("error").innerHTML = alertBox("Mevcut kirayı ve yenileme ayını girin.", "err");
      $(body.rent ? "renewal" : "rent").focus();
      return;
    }
    body.rates = allRates();
    Lab.busy($("submit"), async function () {
      last = await Lab.py("kira-artis-hesaplayici", body);
      render(last);
      $("result").scrollIntoView({ behavior: "smooth", block: "start" });
    }, $("error"));
  }

  $("form").addEventListener("submit", function (e) { e.preventDefault(); calculate(); });
  $("inflation").addEventListener("input", showInflation);

  $("sample").addEventListener("click", function () {
    fillForm({ rent: "20.000", renewal: "2026-12", propertyType: "konut", currency: "TRY", demand: "28.000",
      contractRate: "", startMonth: "2023-12", manualRate: "", inflation: "25", inflationStep: "3" });
    $("more").open = true;
    calculate();
  });

  $("clear").addEventListener("click", function () {
    $("form").reset();
    showInflation();
    $("result").innerHTML = $("error").innerHTML = "";
    last = null;
    try { localStorage.removeItem(INPUT_KEY); } catch (e) { /* storage disabled */ }
  });

  $("rates").addEventListener("change", function (e) {
    var key = e.target.dataset.month, value = parseRate(e.target.value);
    if (!key) return;
    if (value === null) { renderRates(); return; }
    if (value === DEFAULT_RATES[key]) delete overrides[key]; else overrides[key] = value;
    save(RATES_KEY, overrides);
    renderRates();
    if (last) calculate();
  });

  $("addRate").addEventListener("click", function () {
    var key = $("newMonth").value.trim(), value = parseRate($("newRate").value);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) { $("newMonth").focus(); return; }
    if (value === null) { $("newRate").focus(); return; }
    overrides[key] = value;
    save(RATES_KEY, overrides);
    $("newRate").value = "";
    renderRates();
    if (last) calculate();
  });

  $("resetRates").addEventListener("click", function () {
    overrides = {};
    save(RATES_KEY, overrides);
    renderRates();
    if (last) calculate();
  });

  $("result").addEventListener("click", async function (e) {
    var button = e.target.closest("button[data-act]");
    if (!button || !last) return;
    var act = button.dataset.act;
    if (act === "print") window.print();
    else if (act === "csv") Lab.download("kira-projeksiyonu.csv", csv(last), "text/csv;charset=utf-8");
    else if (act === "txt") Lab.download("kira-bildirimi.txt", $("notice").value);
    else {
      var label = button.textContent;
      var ok = await Lab.copy(act === "notice" ? $("notice").value : summaryText(last));
      button.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
      setTimeout(function () { button.textContent = label; }, 1500);
    }
  });

  var now = new Date();
  $("renewal").defaultValue = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  fillForm(load(INPUT_KEY));
  renderRates();
})();
