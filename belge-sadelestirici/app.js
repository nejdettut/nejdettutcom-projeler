/* Resmî Belgeyi Sade Türkçeye Çevir */
(function () {
  "use strict";
  var SLUG = "belge-sadelestirici";
  var HISTORY_KEY = "lab:" + SLUG + ":history";
  var MAX_PAGES = 3;
  var MAX_SIDE = 1600;
  var MAX_PAYLOAD = 3800000; // base64 characters; keeps the request under the server body limit

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return window.Lab.esc(s); };

  var mode = "text";
  var pages = [];
  var current = null;
  var loadingPhotos = 0;

  // ---------- sample documents (dates are relative to today so the demo stays current) ----------
  function dateAfter(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  var SAMPLES = {
    tebligat: function () {
      return "T.C. ÖRNEK 3. İCRA DAİRESİ\nDosya No: 2026/0000 Esas\nÖDEME EMRİ (İlamsız takipte)\n\nAlacaklı: Örnek İletişim A.Ş.\nBorçlu: Ayşe Örnek\n\nToplam 4.850,00 TL asıl alacak ve ferilerinin, işbu ödeme emrinin tebliğinden itibaren 7 (yedi) gün içinde ödenmesi; borcun tamamına veya bir kısmına yahut takip dayanağı senetteki imzaya itirazınız varsa bunu aynı süre içinde dilekçe ile veya sözlü olarak icra dairesine bildirmeniz, aksi hâlde cebri icraya devam olunacağı ihtar olunur. Bu süre içinde itiraz edilmez ve borç ödenmezse takip kesinleşir. Mal beyanında bulunmanız gerekmektedir.";
    },
    kira: function () {
      return "İHTARNAME\n\nKeşideci: Mehmet Örnek (Kiraya Veren)\nMuhatap: Ali Örnek (Kiracı)\n\nAramızda akdedilen kira sözleşmesi uyarınca ödemeniz gereken 2 aya ait toplam 30.000 TL kira bedelini bugüne kadar ödemediğiniz tespit edilmiştir. İşbu ihtarnamenin tebliğinden itibaren 30 gün içinde söz konusu bedeli TR00 0000 0000 0000 0000 0000 00 numaralı hesabıma yatırmanızı, aksi takdirde temerrüt nedeniyle sözleşmeyi feshederek tahliye davası açacağımı ve tüm yargılama giderlerinin tarafınıza yükletileceğini ihtaren bildiririm.";
    },
    fatura: function () {
      return "SAYIN ABONEMİZ,\nBir önceki döneme ait 642,30 TL tutarındaki fatura borcunuz ödenmemiştir. Gecikme zammı işletilmektedir. Borcunuzu " + dateAfter(10) + " tarihine kadar ödemeniz gerekmektedir. Aksi hâlde hizmetiniz tek yönlü olarak kısıtlanacak, sonrasında aboneliğiniz iptal edilerek alacak yasal takibe konu edilecektir. Yeniden açma işleminde açma-kapama bedeli tahsil edilir. Ödeme yaptıysanız bu bildirimi dikkate almayınız.";
    }
  };

  // ---------- tabs ----------
  function setMode(next, focus) {
    mode = next;
    [["text", "tabText", "panelText"], ["photo", "tabPhoto", "panelPhoto"]].forEach(function (t) {
      var on = t[0] === next;
      $(t[1]).setAttribute("aria-selected", String(on));
      $(t[1]).tabIndex = on ? 0 : -1;
      $(t[2]).hidden = !on;
      if (on && focus) $(t[1]).focus();
    });
    $("error").innerHTML = "";
  }
  $("tabText").addEventListener("click", function () { setMode("text"); });
  $("tabPhoto").addEventListener("click", function () { setMode("photo"); });
  document.querySelector(".tabs").addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setMode(mode === "text" ? "photo" : "text", true); }
  });

  // ---------- text input ----------
  function updateCounter() { $("counter").textContent = $("docText").value.length.toLocaleString("tr-TR") + " / 12.000 karakter"; }
  $("docText").addEventListener("input", updateCounter);
  $("clearText").addEventListener("click", function () { $("docText").value = ""; updateCounter(); $("docText").focus(); });
  document.querySelectorAll("[data-sample]").forEach(function (b) {
    b.addEventListener("click", function () { $("docText").value = SAMPLES[b.dataset.sample](); updateCounter(); });
  });

  function maskPersonal(text) {
    return text
      .replace(/\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, "[IBAN gizlendi]")
      .replace(/(?<!\d)(?:\+90[\s-]?|0)?\(?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?!\d)/g, "[telefon gizlendi]")
      .replace(/(?<!\d)[1-9]\d{10}(?!\d)/g, "[kimlik no gizlendi]")
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[e-posta gizlendi]");
  }

  // ---------- photos ----------
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Bu görsel açılamadı. JPEG veya PNG olarak yükle.")); };
      img.src = url;
    });
  }

  function toJpeg(img, side, quality) {
    var scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  }

  async function resize(file) {
    var img = await loadImage(file);
    var limit = Math.floor(MAX_PAYLOAD / MAX_PAGES);
    var side = MAX_SIDE, quality = 0.85, data = toJpeg(img, side, quality);
    while (data.length > limit && side > 800) {
      if (quality > 0.65) quality -= 0.1; else side -= 200;
      data = toJpeg(img, side, quality);
    }
    return data;
  }

  function renderThumbs() {
    $("thumbs").innerHTML = pages.map(function (p, i) {
      return '<li><img src="' + p + '" alt="Sayfa ' + (i + 1) + ' önizlemesi"><button type="button" class="link" data-remove="' + i + '" aria-label="Sayfa ' + (i + 1) + ' fotoğrafını kaldır">Kaldır</button></li>';
    }).join("");
  }

  async function addFiles(files) {
    $("error").innerHTML = "";
    var list = Array.prototype.filter.call(files, function (f) { return /^image\//.test(f.type); });
    if (!list.length) return showError("Lütfen bir fotoğraf dosyası seç. PDF için ekran görüntüsü alabilir ya da metni yapıştırabilirsin.");
    loadingPhotos++;
    $("submit").disabled = true;
    try {
      for (var i = 0; i < list.length; i++) {
        if (pages.length >= MAX_PAGES) { showError("En fazla " + MAX_PAGES + " sayfa ekleyebilirsin."); break; }
        var data = await resize(list[i]);
        if (pages.length < MAX_PAGES) { pages.push(data); renderThumbs(); }
      }
    } catch (e) {
      showError(e.message);
    } finally {
      loadingPhotos--;
      if (!loadingPhotos) $("submit").disabled = false;
    }
  }

  $("photo").addEventListener("change", function () {
    var files = Array.prototype.slice.call(this.files);
    this.value = "";
    if (files.length) addFiles(files);
  });
  // the file input is visually hidden but stays keyboard focusable; mirror its focus on the drop area
  $("photo").addEventListener("focus", function () { $("drop").classList.add("focus"); });
  $("photo").addEventListener("blur", function () { $("drop").classList.remove("focus"); });
  ["dragenter", "dragover"].forEach(function (n) {
    $("drop").addEventListener(n, function (e) { e.preventDefault(); $("drop").classList.add("over"); });
  });
  ["dragleave", "drop"].forEach(function (n) {
    $("drop").addEventListener(n, function (e) { e.preventDefault(); $("drop").classList.remove("over"); });
  });
  $("drop").addEventListener("drop", function (e) { addFiles(e.dataTransfer.files); });
  document.addEventListener("paste", function (e) {
    var files = e.clipboardData && e.clipboardData.files;
    if (files && files.length) { e.preventDefault(); setMode("photo"); addFiles(files); }
  });
  $("thumbs").addEventListener("click", function (e) {
    var i = e.target.getAttribute("data-remove");
    if (i !== null) { pages.splice(Number(i), 1); renderThumbs(); $("error").innerHTML = ""; }
  });

  // ---------- AI request ----------
  function showError(msg) { $("error").innerHTML = '<div class="alert err">' + esc(msg) + "</div>"; }

  function str(v) { return typeof v === "string" ? v.trim() : ""; }
  function list(v) { return Array.isArray(v) ? v.map(str).filter(Boolean) : str(v) ? [str(v)] : []; }
  function validIso(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "";
    var d = new Date(v + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === v ? v : "";
  }

  function normalize(raw) {
    raw = raw || {};
    if (str(raw.hata)) throw new Error(str(raw.hata));
    var data = {
      ozet: Array.isArray(raw.ozet) ? list(raw.ozet).join(" ") : str(raw.ozet),
      neIstiyor: str(raw.neIstiyor),
      sonTarih: str(raw.sonTarih) || "Belgede açık bir son tarih bulunamadı.",
      sonTarihISO: validIso(str(raw.sonTarihISO)),
      yapmanGerekenler: list(raw.yapmanGerekenler),
      onemliTerimler: (Array.isArray(raw.onemliTerimler) ? raw.onemliTerimler : [])
        .map(function (t) { return { terim: str(t && t.terim), anlam: str(t && t.anlam) }; })
        .filter(function (t) { return t.terim && t.anlam; }),
      dikkat: list(raw.dikkat)
    };
    if (!data.ozet) throw new Error("Yapay zekânın yanıtı eksik geldi, tekrar dene.");
    return data;
  }

  function buildInput() {
    var today = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
    if (mode === "photo") {
      if (!pages.length) throw new Error("Önce en az bir belge fotoğrafı ekle.");
      return { text: "Bugünün tarihi: " + today + "\nEkte " + pages.length + " sayfalık belgenin fotoğrafı var. Sayfaları sırayla oku ve sadeleştir.", images: pages.slice() };
    }
    var doc = $("docText").value.trim();
    if (doc.length < 30) throw new Error("Belge metni çok kısa. En az birkaç cümle yapıştır.");
    if ($("mask").checked) doc = maskPersonal(doc);
    return { text: "Bugünün tarihi: " + today + "\nBELGE METNİ:\n\"\"\"\n" + doc + "\n\"\"\"", images: [] };
  }

  $("form").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (loadingPhotos || $("submit").disabled) return;
    $("error").innerHTML = "";
    var request;
    try { request = buildInput(); } catch (err) { return showError(err.message); }
    current = null;
    $("result").innerHTML = '<div class="card loading">Belge okunuyor ve sadeleştiriliyor. Bu işlem bir dakikaya yakın sürebilir…</div>';
    await window.Lab.busy($("submit"), async function () {
      var data = normalize(await window.Lab.aiJSON(SLUG, request.text, { images: request.images }));
      current = { id: Date.now(), data: data, done: [], date: data.sonTarihISO };
      saveCurrent();
      render();
      $("result").scrollIntoView({ behavior: "smooth", block: "start" });
    }, $("error"));
    if (!current) $("result").innerHTML = "";
  });

  // ---------- result ----------
  function daysLeft(iso) {
    var p = iso.split("-").map(Number), now = new Date();
    return Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  }

  function updateCountdown() {
    var out = $("left"), iso = current.date;
    $("ics").hidden = !iso;
    if (!iso) { out.textContent = ""; return; }
    var n = daysLeft(iso);
    out.textContent = n < 0 ? "Seçilen tarih " + -n + " gün önce geçmiş. Gecikmeden bir uzmana veya kuruma danış." : n === 0 ? "Seçilen tarih BUGÜN." : "Seçilen tarihe " + n + " gün kaldı.";
    out.className = "left" + (n <= 3 ? " urgent" : "");
  }

  function card(title, body, cls) { return '<article class="card ' + (cls || "") + '"><h2>' + title + "</h2>" + body + "</article>"; }

  function render() {
    var d = current.data;
    var tasks = d.yapmanGerekenler.length ? '<ul class="tasks">' + d.yapmanGerekenler.map(function (t, i) {
      return '<li><label><input type="checkbox" data-task="' + i + '"' + (current.done.indexOf(i) > -1 ? " checked" : "") + "><span>" + esc(t) + "</span></label></li>";
    }).join("") + "</ul>" : '<p class="muted">Bu belge için senden beklenen bir işlem görünmüyor.</p>';

    var html = '<div class="results">' +
      card("Kısaca", "<p>" + esc(d.ozet) + "</p>") +
      card("Son tarih", '<p class="date">' + esc(d.sonTarih) + '</p><span class="left" id="left"></span>' +
        '<div class="no-print"><label for="deadline">Takip edeceğin tarih (belgeden kontrol ederek gir veya düzelt)</label><input type="date" id="deadline" value="' + esc(current.date) + '">' +
        '<div class="row actions"><button type="button" class="btn ghost" id="ics">Takvime ekle (.ics)</button></div></div>', "deadline") +
      (d.neIstiyor ? card("Senden ne isteniyor?", "<p>" + esc(d.neIstiyor) + "</p>") : "") +
      card("Yapman gerekenler", tasks) +
      (d.dikkat.length ? card("Dikkat et", "<ul>" + d.dikkat.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>", "warn") : "") +
      (d.onemliTerimler.length ? card("Terimler sözlüğü", "<dl>" + d.onemliTerimler.map(function (t) { return "<dt>" + esc(t.terim) + "</dt><dd>" + esc(t.anlam) + "</dd>"; }).join("") + "</dl>") : "") +
      '<div class="row no-print"><button type="button" class="btn" id="copy">Sonucu kopyala</button><button type="button" class="btn ghost" id="download">Metin olarak indir</button><button type="button" class="btn ghost" id="print">Yazdır</button></div></div>';
    $("result").innerHTML = html;
    updateCountdown();
  }

  function toText() {
    var d = current.data, out = ["SADE TÜRKÇE BELGE ÖZETİ", "", "KISACA", d.ozet, "", "SON TARİH", d.sonTarih];
    if (current.date) out.push("Takip tarihim: " + current.date.split("-").reverse().join("."));
    if (d.neIstiyor) out.push("", "SENDEN NE İSTENİYOR?", d.neIstiyor);
    if (d.yapmanGerekenler.length) out.push("", "YAPMAN GEREKENLER", d.yapmanGerekenler.map(function (t, i) { return (current.done.indexOf(i) > -1 ? "[x] " : "[ ] ") + t; }).join("\n"));
    if (d.dikkat.length) out.push("", "DİKKAT", d.dikkat.map(function (x) { return "- " + x; }).join("\n"));
    if (d.onemliTerimler.length) out.push("", "TERİMLER", d.onemliTerimler.map(function (t) { return "- " + t.terim + ": " + t.anlam; }).join("\n"));
    out.push("", "Not: Yapay zekâ ile hazırlanmıştır, hukuki danışmanlık değildir.");
    return out.join("\n");
  }

  function buildIcs() {
    var day = current.date.replace(/-/g, "");
    var next = new Date(current.date + "T00:00:00Z");
    next.setUTCDate(next.getUTCDate() + 1);
    var clean = function (s) { return s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1"); };
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nejdettut.com//belge-sadelestirici//TR", "BEGIN:VEVENT",
      "UID:" + current.id + "@belge-sadelestirici", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;VALUE=DATE:" + day, "DTEND;VALUE=DATE:" + next.toISOString().slice(0, 10).replace(/-/g, ""),
      "SUMMARY:" + clean("Belge için son tarih"), "DESCRIPTION:" + clean(current.data.ozet),
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + clean("Yarın belge için son gün"), "END:VALARM",
      "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  }

  $("result").addEventListener("click", async function (e) {
    var id = e.target.id;
    if (id === "copy") {
      var btn = e.target;
      var ok = await window.Lab.copy(toText());
      btn.textContent = ok ? "Kopyalandı" : "Kopyalanamadı";
      setTimeout(function () { btn.textContent = "Sonucu kopyala"; }, 1800);
    } else if (id === "download") window.Lab.download("belge-ozeti.txt", toText());
    else if (id === "print") window.print();
    else if (id === "ics" && current.date) window.Lab.download("belge-son-tarih.ics", buildIcs(), "text/calendar;charset=utf-8");
  });

  $("result").addEventListener("change", function (e) {
    if (!current) return;
    if (e.target.id === "deadline") { current.date = validIso(e.target.value); updateCountdown(); saveCurrent(); }
    var i = e.target.getAttribute("data-task");
    if (i !== null) {
      current.done = current.done.filter(function (x) { return x !== Number(i); });
      if (e.target.checked) current.done.push(Number(i));
      saveCurrent();
    }
  });

  // ---------- history ----------
  function readHistory() {
    try {
      var v = JSON.parse(localStorage.getItem(HISTORY_KEY));
      return Array.isArray(v) ? v.filter(function (x) { return x && x.data && x.data.ozet && Array.isArray(x.done); }) : [];
    } catch (e) { return []; }
  }
  function writeHistory(items) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(items)); } catch (e) { /* storage unavailable */ }
    renderHistory(items);
  }
  function saveCurrent() {
    var items = readHistory(), i = items.findIndex(function (x) { return x.id === current.id; });
    if (i > -1) items[i] = current; else items.unshift(current);
    writeHistory(items.slice(0, 8));
  }
  function renderHistory(items) {
    $("history").hidden = !items.length;
    $("historyList").innerHTML = items.map(function (x) {
      return '<li><button type="button" class="open" data-open="' + Number(x.id) + '">' + esc(new Date(x.id).toLocaleDateString("tr-TR") + " · " + x.data.ozet) +
        '</button><button type="button" class="link" data-delete="' + Number(x.id) + '" aria-label="Bu kaydı sil">Sil</button></li>';
    }).join("");
  }
  $("historyList").addEventListener("click", function (e) {
    var open = e.target.getAttribute("data-open"), del = e.target.getAttribute("data-delete");
    if (open && !$("submit").disabled) {
      current = readHistory().find(function (x) { return x.id === Number(open); }) || current;
      if (current) { render(); $("result").scrollIntoView({ behavior: "smooth", block: "start" }); }
    }
    if (del) {
      writeHistory(readHistory().filter(function (x) { return x.id !== Number(del); }));
      if (current && current.id === Number(del)) { current = null; $("result").innerHTML = ""; }
    }
  });
  $("clearHistory").addEventListener("click", function () {
    if (!window.confirm("Kayıtlı tüm sonuçlar silinsin mi?")) return;
    current = null;
    $("result").innerHTML = "";
    writeHistory([]);
  });

  renderHistory(readHistory());
  updateCounter();
})();
