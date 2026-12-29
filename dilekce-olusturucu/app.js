/* Resmi Dilekçe Oluşturucu — plain browser JS, no build step. */
(function () {
  "use strict";

  var SLUG = "dilekce-olusturucu";
  var STORE = "lab:" + SLUG + ":draft";
  var FIELDS = ["kurum", "yer", "konu", "aciklama", "ad", "adres", "telefon", "tarih", "ekler", "kapanis"];
  var CLOSINGS = [
    "Gereğini bilgilerinize arz ederim.",
    "Gereğinin yapılmasını arz ederim.",
    "Gereğinin yapılmasını arz ve talep ederim.",
    "Bilgilerinize arz ederim.",
    "Gereğini bilgilerinize sunarım. Saygılarımla."
  ];
  var DETAIL = "[Durumu tarih ve ayrıntılarıyla burada açıklayın.]";

  // Each scenario: label, subject, opening paragraph, request paragraph.
  function s(label, subject, lead, request) { return { label: label, subject: subject, lead: lead, request: request }; }
  var STUDENT = "Okulunuzun [sınıf / bölüm] öğrencisiyim; öğrenci numaram [numara].";

  var TYPES = {
    school: {
      icon: "🎓", label: "Okul / öğrenci işleri", place: "Örn. Atatürk Anadolu Lisesi", suffix: "Müdürlüğü", needs: /(okulu|lisesi|koleji|yüksekokulu)$/i,
      scenarios: [
        s("Devamsızlık mazereti", "Devamsızlık mazeretinin bildirilmesi", STUDENT, "[Tarih aralığı] tarihleri arasındaki devamsızlığımın, ekte sunduğum belge dikkate alınarak mazeretli sayılmasını istiyorum."),
        s("Mazeret sınavı talebi", "Mazeret sınavı talebi", STUDENT, "Mazeretim nedeniyle giremediğim [ders adı] dersinin [tarih] tarihli sınavı için mazeret sınavı hakkı tanınmasını istiyorum."),
        s("Sınav sonucuna itiraz", "Sınav sonucuna itiraz", STUDENT, "[Ders adı] dersinin [tarih] tarihli sınavından aldığım [not] puanın, sınav kâğıdım yeniden incelenerek değerlendirilmesini ve sonucun tarafıma bildirilmesini istiyorum."),
        s("Öğrenci belgesi talebi", "Öğrenci belgesi talebi", STUDENT, "[Kullanılacağı yer] için gerekli olan öğrenci belgemin düzenlenerek tarafıma verilmesini istiyorum.")
      ],
      sample: { kurum: "Cumhuriyet Anadolu Lisesi", yer: "Çankaya / ANKARA", aciklama: "Okulunuzun 11/B sınıfı, 245 numaralı öğrencisiyim. 14-16 Aralık tarihlerinde grip nedeniyle okula gelemedim ve doktor raporu aldım.", ekler: "Doktor raporu (1 adet)" }
    },
    municipality: {
      icon: "🏙️", label: "Belediye", place: "Örn. Çankaya Belediyesi", suffix: "Başkanlığı", needs: /belediyesi$/i,
      scenarios: [
        s("Yol / kaldırım onarımı", "Yol ve kaldırım onarımı talebi", "[Mahalle, cadde/sokak ve numara] adresinde bulunan yol ve kaldırımda onarım ihtiyacı vardır.", "Yerinde inceleme yapılarak gerekli onarımın gerçekleştirilmesini ve sonucun tarafıma bildirilmesini istiyorum."),
        s("Sokak aydınlatması / park", "Çevre düzenlemesi ve aydınlatma talebi", "[Mahalle ve sokak adı] bölgesinde ikamet etmekteyim.", "Belirttiğim eksikliğin ilgili birimlerce incelenerek giderilmesini ve sonucun tarafıma bildirilmesini istiyorum."),
        s("Gürültü / çevre şikâyeti", "Gürültü ve çevre rahatsızlığı şikâyeti", "[Adres] çevresinde süregelen bir rahatsızlığı bilginize sunmak istiyorum.", "Zabıta ekiplerince gerekli denetimin yapılmasını, rahatsızlığın giderilmesini ve sonucun tarafıma bildirilmesini istiyorum."),
        s("Bilgi edinme başvurusu", "Bilgi edinme başvurusu", "4982 sayılı Bilgi Edinme Hakkı Kanunu kapsamında başvuruda bulunuyorum.", "[İstenen bilgi veya belge] hakkında tarafıma yasal süresi içinde yazılı olarak bilgi verilmesini istiyorum.")
      ],
      sample: { kurum: "Çankaya Belediyesi", yer: "ANKARA", aciklama: "Bahçelievler Mahallesi 12. Sokak'taki kaldırım taşları kırılmış durumda. Yağışlı havalarda su birikiyor; yaşlılar ve çocuk arabası kullananlar geçmekte zorlanıyor.", ekler: "Fotoğraflar (3 adet)" }
    },
    work: {
      icon: "💼", label: "İşyeri: izin / istifa", place: "Örn. Örnek Yazılım A.Ş.", suffix: "İnsan Kaynakları Müdürlüğü",
      scenarios: [
        s("Yıllık izin", "Yıllık izin talebi", "Şirketinizin [birim] biriminde [görev] olarak çalışmaktayım.", "[Başlangıç tarihi] - [bitiş tarihi] tarihleri arasında [gün sayısı] iş günü yıllık ücretli izin kullanmak istiyorum."),
        s("Mazeret izni", "Mazeret izni talebi", "Şirketinizin [birim] biriminde [görev] olarak çalışmaktayım.", "Belirttiğim mazeretim nedeniyle [tarih] tarihinde [gün sayısı] gün izinli sayılmak istiyorum."),
        s("Ücretsiz izin", "Ücretsiz izin talebi", "Şirketinizin [birim] biriminde [görev] olarak çalışmaktayım.", "[Başlangıç tarihi] - [bitiş tarihi] tarihleri arasında ücretsiz izinli sayılmak istiyorum."),
        s("İstifa", "İstifa bildirimi", "Şirketinizin [birim] biriminde [işe giriş tarihi] tarihinden bu yana [görev] olarak çalışmaktayım.", "Yasal bildirim süresine uyarak [ayrılış tarihi] tarihi itibarıyla görevimden ayrılmak istiyorum. Alacaklarımın hesaplanarak ödenmesini ve çalışma belgemin düzenlenmesini talep ederim.")
      ],
      sample: { kurum: "Örnek Teknoloji A.Ş.", yer: "İSTANBUL", aciklama: "Yazılım biriminde test uzmanı olarak çalışıyorum. Ailevi planlarım nedeniyle 9-13 Şubat tarihleri arasında 5 iş günü izin kullanmak istiyorum.", ekler: "" }
    },
    consumer: {
      icon: "🛒", label: "Tüketici şikâyeti", place: "Örn. Çankaya Tüketici Hakem Heyeti Başkanlığı", suffix: "Müşteri Hizmetleri Müdürlüğü", keep: /(heyeti|başkanlığı|mahkemesi)$/i,
      scenarios: [
        s("Ayıplı (arızalı) ürün", "Ayıplı ürün şikâyeti", "[Satıcı firma] firmasından [satın alma tarihi] tarihinde [tutar] TL bedelle [ürün / model] satın aldım.", "6502 sayılı Tüketicinin Korunması Hakkında Kanun'un 11. maddesindeki seçimlik haklarım kapsamında [bedel iadesi / ürünün değiştirilmesi / ücretsiz onarım / bedel indirimi] talep ediyorum."),
        s("Abonelik iptali", "Abonelik sözleşmesinin feshi", "[Abone / müşteri numarası] numarasıyla [hizmet adı] aboneliğim bulunmaktadır.", "Aboneliğimin bu başvuru tarihi itibarıyla sonlandırılmasını, varsa fazla tahsil edilen tutarın iade edilmesini ve işlemin tarafıma yazılı olarak bildirilmesini istiyorum."),
        s("Haksız ücret iadesi", "Haksız tahsil edilen ücretin iadesi", "[Firma / banka] tarafından [tarih] tarihinde [tutar] TL tutarında ücret tahsil edilmiştir.", "Haksız olduğunu düşündüğüm bu tutarın tarafıma iade edilmesini istiyorum.")
      ],
      sample: { kurum: "Çankaya Tüketici Hakem Heyeti Başkanlığı", yer: "ANKARA", aciklama: "3 Kasım tarihinde Örnek Elektronik mağazasından 8.500 TL'ye kulaklık aldım. İki hafta sonra sağ taraftan ses gelmemeye başladı. Mağaza değişim yapmayı kabul etmedi.", ekler: "Fatura fotokopisi (1 adet)\nServis formu (1 adet)" }
    },
    building: {
      icon: "🏢", label: "Apartman / site yönetimi", place: "Örn. Yıldız Apartmanı", suffix: "Yönetimi", needs: /(apartmanı|sitesi|blokları?)$/i,
      scenarios: [
        s("Ortak alan onarımı", "Ortak alan onarım talebi", "Apartmanınızın [daire no] numaralı dairesinde [kat maliki / kiracı] olarak oturmaktayım.", "Sorunun incelenerek gerekli onarımın yapılmasını ve planlanan işlem hakkında bilgi verilmesini istiyorum."),
        s("Gürültü şikâyeti", "Gürültü rahatsızlığı", "Apartmanınızın [daire no] numaralı dairesinde oturmaktayım.", "İlgili kişilerin yönetim planı ve komşuluk kuralları konusunda uyarılmasını istiyorum."),
        s("Aidat / gider itirazı", "Aidat ve gider dökümü talebi", "Apartmanınızın [daire no] numaralı dairesinin [kat maliki / kiracı] sıfatıyla başvuruyorum.", "[Dönem] dönemine ait gelir-gider dökümünün ve dayanak belgelerin tarafıma sunulmasını, varsa hatalı tahakkukun düzeltilmesini istiyorum.")
      ],
      sample: { kurum: "Yıldız Apartmanı", yer: "", aciklama: "Apartmanınızın 7 numaralı dairesinde oturuyorum. Asansör iki haftadır sık sık katlar arasında kalıyor ve bina girişindeki lamba yanmıyor.", ekler: "" }
    },
    general: {
      icon: "📄", label: "Genel", place: "Örn. Etimesgut Kaymakamlığı", suffix: "",
      scenarios: [
        s("Genel talep", "Talep başvurusu", "Aşağıda açıkladığım konu hakkında kurumunuza başvuruyorum.", "Talebimin değerlendirilerek gerekli işlemin yapılmasını ve sonucun tarafıma yazılı olarak bildirilmesini istiyorum."),
        s("Genel şikâyet", "Şikâyet başvurusu", "Yaşadığım bir sorunu bilginize sunmak istiyorum.", "Konunun incelenerek gerekli tedbirlerin alınmasını ve sonucun tarafıma bildirilmesini istiyorum."),
        s("Belge talebi", "Belge talebi", "Kurumunuzda bulunan bir belgeye ihtiyaç duymaktayım.", "[Belge adı] belgesinin bir örneğinin tarafıma verilmesini istiyorum.")
      ],
      sample: { kurum: "Etimesgut Kaymakamlığı", yer: "ANKARA", aciklama: "Mahallemizdeki okul servis duraklarının bulunduğu kavşakta yaya geçidi ve uyarı levhası bulunmuyor.", ekler: "" }
    }
  };

  function $(id) { return document.getElementById(id); }
  function up(t) { return t.toLocaleUpperCase("tr-TR"); }
  function low(t) { return t.toLocaleLowerCase("tr-TR"); }

  /** Adds the Turkish dative suffix to an institution name. */
  function dative(name) {
    var t = low(name).replace(/[\s.,:;]+$/, "");
    if (/[ıiuü]n[ae]$/.test(t)) return name.replace(/[\s.,:;]+$/, "");
    if (/a\.\s?ş$/.test(t)) return name.replace(/[\s,:;]+$/, "").replace(/\.?$/, ".") + "'ye";
    var clean = name.replace(/[\s.,:;]+$/, "");
    var vowels = t.match(/[aeıioöuü]/g);
    var front = vowels ? "eiöü".indexOf(vowels[vowels.length - 1]) > -1 : true;
    var suffix = front ? "e" : "a";
    var last = t.slice(-1);
    // Institution names ending in ı/i/u/ü are possessive compounds and take "n".
    if ("ıiuü".indexOf(last) > -1) suffix = "n" + suffix;
    else if ("aeoö".indexOf(last) > -1) suffix = "y" + suffix;
    return clean + suffix;
  }

  function salutation(typeKey, name) {
    var type = TYPES[typeKey], n = name.trim().replace(/\s+/g, " ");
    if (!n) return "[KURUM ADI] MAKAMINA";
    var t = low(n).replace(/[\s.]+$/, "");
    var add = "";
    if (typeKey === "work") {
      if (!/(müdürlüğü(ne)?|başkanlığı(na)?)$/.test(t)) add = type.suffix;
    } else if (typeKey === "consumer") {
      if (!type.keep.test(t) && !/(müdürlüğü|heyetine|başkanlığına|müdürlüğüne)$/.test(t)) add = type.suffix;
    } else if (type.needs && new RegExp(type.needs.source, "i").test(t)) {
      add = type.suffix;
    }
    return up(dative(add ? n + " " + add : n));
  }

  function formatDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? m[3] + "." + m[2] + "." + m[1] : "[tarih]";
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /* ---------- state ---------- */
  var state = { type: "school", scenario: 0, body: [], source: "template", overrides: {} };
  var previous = null;

  function values() {
    var v = {};
    FIELDS.forEach(function (f) { v[f] = $(f).value.trim(); });
    return v;
  }
  function scenario() { return TYPES[state.type].scenarios[state.scenario] || TYPES[state.type].scenarios[0]; }

  function templateBody(v) {
    var sc = scenario();
    var detail = v.aciklama ? v.aciklama.split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean) : [DETAIL];
    // Skip the stock opening when the user's own text already introduces them.
    var introduced = v.aciklama && /(öğrencisiyim|çalışıyorum|çalışmaktayım|oturuyorum|oturmaktayım|ikamet|aboneyim|aldım|satın|mahalle|sokak|sokağ|cadde)/i.test(v.aciklama);
    return (introduced ? [] : [sc.lead]).concat(detail, [sc.request]);
  }

  /** Texts derived from the form; manual edits on the sheet override them. */
  function derived(v) {
    return {
      hitap: salutation(state.type, v.kurum),
      yer: v.yer,
      konu: v.konu || scenario().subject,
      closing: v.kapanis || CLOSINGS[0],
      tarih: formatDate(v.tarih),
      ad: v.ad || "[Ad Soyad]",
      adres: v.adres || "[Adres]",
      telefon: v.telefon,
      ekler: v.ekler.split(/\n+/).map(function (x) { return x.replace(/^\s*\d+\s*[-.)]\s+/, "").trim(); }).filter(Boolean)
        .map(function (x, i) { return (i + 1) + "- " + x; }).join("\n")
    };
  }
  function current() {
    var d = derived(values());
    Object.keys(state.overrides).forEach(function (k) { d[k] = state.overrides[k]; });
    d.body = state.body;
    return d;
  }

  /* ---------- rendering ---------- */
  function marked(t) { return Lab.esc(t).replace(/\[[^\]\n]{1,120}\]/g, "<mark>$&</mark>"); }
  function editable(cls, key, label, text, empty) {
    return '<div class="' + cls + '" contenteditable="true" role="textbox" aria-label="' + label + '" data-key="' + key + '" data-empty="' + (empty || "") + '">' + marked(text) + "</div>";
  }

  function render() {
    var d = current();
    var v = values();
    $("sheet").innerHTML =
      editable("d-hitap", "hitap", "Hitap", d.hitap) +
      (d.yer ? editable("d-yer", "yer", "İl veya ilçe", d.yer) : "") +
      '<div class="d-konu"><b>Konu:</b>' + editable("", "konu", "Konu", d.konu) + "</div>" +
      '<div class="d-body" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Dilekçe metni" data-key="body">' +
        d.body.map(function (p) { return "<p>" + marked(p) + "</p>"; }).join("") + "</div>" +
      editable("d-closing", "closing", "Kapanış cümlesi", d.closing) +
      '<div class="d-sign">' + editable("", "tarih", "Tarih", d.tarih) + '<div class="space">(İmza)</div>' + editable("", "ad", "Ad soyad", d.ad) + "</div>" +
      '<div class="d-foot"><div class="line"><b>Adres:</b>' + editable("", "adres", "Adres", d.adres) + "</div>" +
        (v.telefon ? '<div class="line"><b>Telefon:</b>' + editable("", "telefon", "Telefon", d.telefon) + "</div>" : "") +
        (d.ekler ? '<div class="d-ekler"><b>EKLER:</b>' + editable("", "ekler", "Ekler", d.ekler) + "</div>" : "") +
      "</div>";
    fit();
  }

  function fit() {
    var stage = $("stage"), sheet = $("sheet");
    var zoomed = stage.classList.contains("zoomed");
    var scale = Math.min(1, stage.clientWidth / sheet.offsetWidth);
    if (zoomed) scale = Math.max(scale, 0.85);
    sheet.style.transform = "scale(" + scale + ")";
    stage.style.height = Math.ceil(sheet.offsetHeight * scale) + 16 + "px";
    var a4 = sheet.offsetWidth * 297 / 210;
    showWarning(sheet.offsetHeight > a4 + 4);
  }

  function showWarning(long) {
    var gaps = (toText().match(/\[[^\]\n]{1,120}\]/g) || []).length;
    var parts = [];
    if (gaps) parts.push("Doldurulmamış " + gaps + " alan var (sarı işaretli).");
    if (long) parts.push("Metin tek A4 sayfayı aşıyor; kısaltmayı düşünebilirsin.");
    $("warn").hidden = !parts.length;
    $("warn").textContent = parts.join(" ");
  }

  function toText() {
    var d = current();
    var out = [d.hitap];
    if (d.yer) out.push(d.yer);
    out.push("", "Konu: " + d.konu, "", d.body.join("\n\n"), "", d.closing, "", d.tarih, "(İmza)", d.ad, "", "Adres: " + d.adres);
    if (values().telefon) out.push("Telefon: " + d.telefon);
    if (d.ekler) out.push("", "EKLER:", d.ekler);
    return out.join("\n");
  }

  function toWord() {
    var d = current(), e = function (t) { return Lab.esc(t).replace(/\n/g, "<br>"); };
    var p = function (t, style) { return '<p style="' + (style || "") + '">' + e(t) + "</p>"; };
    return '<html><head><meta charset="utf-8"><style>@page Section1{size:595pt 842pt;margin:70.9pt}div.Section1{page:Section1}body,p{font-family:"Times New Roman";font-size:12pt;line-height:150%}</style></head><body><div class="Section1">' +
      p(d.hitap, "text-align:center;font-weight:bold") + (d.yer ? p(d.yer, "text-align:right") : "") +
      p("Konu: " + d.konu, "margin-top:24pt") +
      d.body.map(function (t) { return p(t, "text-align:justify;text-indent:35pt"); }).join("") +
      p(d.closing, "text-indent:35pt") +
      p(d.tarih + "\n\n\n" + d.ad, "text-align:right;margin-top:24pt") +
      p("Adres: " + d.adres + (values().telefon ? "\nTelefon: " + d.telefon : ""), "margin-top:30pt") +
      (d.ekler ? p("EKLER:\n" + d.ekler) : "") + "</div></body></html>";
  }

  /* ---------- persistence ---------- */
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ state: state, values: values() })); } catch (e) { /* storage unavailable */ }
  }
  function load() {
    try {
      var data = JSON.parse(localStorage.getItem(STORE));
      if (!data || !TYPES[data.state.type] || !Array.isArray(data.state.body)) return false;
      state = data.state;
      state.overrides = state.overrides || {};
      setTypeUI();
      FIELDS.forEach(function (f) { $(f).value = data.values[f] || ""; });
      if (!$("kapanis").value) $("kapanis").value = CLOSINGS[0];
      return true;
    } catch (e) { return false; }
  }

  function status(msg) { $("status").textContent = msg; }

  function setTypeUI() {
    var type = TYPES[state.type];
    Array.prototype.forEach.call($("types").children, function (b) {
      var on = b.dataset.type === state.type;
      b.setAttribute("aria-checked", on);
      b.tabIndex = on ? 0 : -1;
    });
    $("scenario").innerHTML = type.scenarios.map(function (sc, i) { return '<option value="' + i + '">' + Lab.esc(sc.label) + "</option>"; }).join("");
    $("scenario").value = state.scenario;
    $("kurum").placeholder = type.place;
    $("konu").placeholder = scenario().subject;
  }

  function snapshot() {
    previous = { body: state.body.slice(), source: state.source, overrides: Object.assign({}, state.overrides) };
    $("undoBtn").hidden = false;
  }

  /** Rebuild the body from the offline template. */
  function useTemplate(keepUndo) {
    if (keepUndo && state.source !== "template") snapshot();
    state.source = "template";
    state.body = templateBody(values());
  }

  function chooseType(key, index) {
    if (state.source !== "template") snapshot();
    state.type = key;
    state.scenario = index || 0;
    state.source = "template";
    state.overrides = {};
    setTypeUI();
    useTemplate(false);
    render(); save();
  }

  /* ---------- AI ---------- */
  /** Hide personal identifiers before text leaves the browser. */
  function mask(text, v, vault) {
    function hide(part) {
      var i = vault.indexOf(part);
      if (i < 0) { vault.push(part); i = vault.length - 1; }
      return "⟦G" + (i + 1) + "⟧";
    }
    var out = text;
    [v.ad, v.adres, v.telefon].forEach(function (secret) {
      if (!secret || secret.length < 3) return;
      var escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/i/g, "[iİ]").replace(/ı/g, "[ıI]");
      out = out.replace(new RegExp(escaped, "gi"), hide);
    });
    return out
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, hide)
      .replace(/\bTR\d{2}(?:\s?\d){22}\b/gi, hide)
      .replace(/(?:\+90[\s-]?|\b0)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g, hide)
      .replace(/\b[1-9]\d{10}\b/g, hide);
  }
  function unmask(text, vault) {
    return text.replace(/⟦G(\d+)⟧/g, function (m, n) { return vault[n - 1] !== undefined ? vault[n - 1] : m; });
  }

  async function writeWithAI() {
    var v = values();
    if (v.aciklama.length < 15) {
      $("aciklama").focus();
      throw new Error("Yapay zekânın yazabilmesi için açıklama alanına durumunu birkaç cümleyle anlat.");
    }
    var vault = [];
    var input = [
      "Dilekçe türü: " + TYPES[state.type].label,
      "Şablon: " + scenario().label,
      "Kurum: " + (mask(v.kurum, v, vault) || "belirtilmedi"),
      "Konu: " + mask(v.konu || scenario().subject, v, vault),
      "Açıklama: " + mask(v.aciklama, v, vault),
      "Ekler: " + (mask(v.ekler.replace(/\n+/g, "; "), v, vault) || "yok"),
      "Dilekçe tarihi: " + formatDate(v.tarih)
    ].join("\n");
    status("Yapay zekâ dilekçeni yazıyor…");
    var res = await Lab.aiJSON(SLUG, input);
    if (res.hata) throw new Error(String(res.hata));
    var body = (Array.isArray(res.paragraflar) ? res.paragraflar : [])
      .map(function (p) { return unmask(String(p), vault).trim(); })
      // The closing sentence is added by the layout, so drop duplicates.
      .filter(function (p) { return p && !(p.length < 90 && /(arz (ederim|ve talep ederim)|saygılarımla)\.?$/i.test(p)); });
    if (!body.length) throw new Error("Yapay zekânın yanıtı okunamadı, tekrar dene.");
    snapshot();
    state.body = body;
    state.source = "ai";
    delete state.overrides.konu;
    if (!v.konu && res.konu) state.overrides.konu = unmask(String(res.konu), vault);
    render(); save();
    status("Metin hazır. Göndermeden önce mutlaka okuyup kontrol et.");
    if (window.matchMedia("(max-width:900px)").matches) $("stage").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- events ---------- */
  function init() {
    $("types").innerHTML = Object.keys(TYPES).map(function (k) {
      return '<button type="button" class="type" role="radio" data-type="' + k + '"><span aria-hidden="true">' + TYPES[k].icon + "</span><span>" + Lab.esc(TYPES[k].label) + "</span></button>";
    }).join("");
    $("kapanis").innerHTML = CLOSINGS.map(function (c) { return "<option>" + Lab.esc(c) + "</option>"; }).join("");
    if (!load()) {
      setTypeUI();
      $("tarih").value = today();
      useTemplate(false);
    }
    render();

    $("types").addEventListener("click", function (e) {
      var b = e.target.closest(".type");
      if (b && b.dataset.type !== state.type) chooseType(b.dataset.type);
    });
    $("types").addEventListener("keydown", function (e) {
      var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      var keys = Object.keys(TYPES);
      chooseType(keys[(keys.indexOf(state.type) + step + keys.length) % keys.length]);
      $("types").querySelector('[aria-checked="true"]').focus();
    });
    $("scenario").addEventListener("change", function () { chooseType(state.type, Number(this.value)); });

    function onField(e) {
      var id = e.target.id;
      if (FIELDS.indexOf(id) < 0) return;
      // A form change wins over an earlier manual edit of the same line.
      var key = { kurum: "hitap", kapanis: "closing" }[id] || id;
      delete state.overrides[key];
      if (id === "aciklama" && state.source === "template") state.body = templateBody(values());
      render(); save();
    }
    $("form").addEventListener("input", onField);
    $("form").addEventListener("submit", function (e) { e.preventDefault(); });

    $("sheet").addEventListener("input", function (e) {
      var el = e.target.closest("[data-key]");
      if (!el) return;
      var key = el.dataset.key;
      if (key === "body") {
        state.body = el.innerText.split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean);
        state.source = "manual";
      } else {
        state.overrides[key] = el.innerText.replace(/\n+$/, "");
      }
      save(); fit();
    });
    $("sheet").addEventListener("paste", function (e) {
      e.preventDefault();
      document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
    });

    $("templateBtn").addEventListener("click", function () {
      snapshot();
      state.overrides = {};
      useTemplate(false);
      render(); save();
      status("Şablon metni yerleştirildi.");
    });
    $("aiBtn").addEventListener("click", function () {
      var btn = this;
      status("");
      Lab.busy(btn, async function () {
        try { await writeWithAI(); } catch (e) { status(""); throw e; }
      }, $("error"));
    });
    $("undoBtn").addEventListener("click", function () {
      if (!previous) return;
      Object.assign(state, previous);
      previous = null;
      this.hidden = true;
      render(); save();
      status("Önceki metin geri getirildi.");
    });

    $("sampleBtn").addEventListener("click", function () {
      if (state.source !== "template") snapshot();
      var sample = TYPES[state.type].sample;
      var data = Object.assign({ konu: "", ad: "Deniz Örnek", adres: "Örnek Mahallesi, Deneme Sokak No: 5/7\nÇankaya / ANKARA", telefon: "0500 000 00 00", tarih: today() }, sample);
      Object.keys(data).forEach(function (k) { $(k).value = data[k]; });
      state.scenario = 0; state.overrides = {}; state.source = "template";
      setTypeUI(); useTemplate(false); render(); save();
      $("error").innerHTML = "";
      status("Örnek bilgiler dolduruldu (hayalî veriler).");
    });
    $("clearBtn").addEventListener("click", function () {
      if (!window.confirm("Yazdığın tüm bilgiler bu tarayıcıdan silinsin mi?")) return;
      $("form").reset();
      $("tarih").value = today();
      state = { type: "school", scenario: 0, body: [], source: "template", overrides: {} };
      previous = null; $("undoBtn").hidden = true; $("error").innerHTML = "";
      setTypeUI(); useTemplate(false); render();
      try { localStorage.removeItem(STORE); } catch (e) { /* storage unavailable */ }
      status("Bilgiler silindi.");
    });

    $("zoomBtn").addEventListener("click", function () {
      var on = $("stage").classList.toggle("zoomed");
      this.setAttribute("aria-pressed", on);
      this.textContent = on ? "🔍 Sayfaya sığdır" : "🔍 Yakınlaştır";
      fit();
    });
    $("printBtn").addEventListener("click", function () { window.print(); });
    $("copyBtn").addEventListener("click", async function () {
      status((await Lab.copy(toText())) ? "Dilekçe panoya kopyalandı." : "Kopyalanamadı; .txt olarak indirebilirsin.");
    });
    $("txtBtn").addEventListener("click", function () { Lab.download("dilekce.txt", "\ufeff" + toText()); });
    $("docBtn").addEventListener("click", function () { Lab.download("dilekce.doc", "\ufeff" + toWord(), "application/msword"); });

    window.addEventListener("resize", fit);
    window.addEventListener("afterprint", fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  }

  init();
})();
