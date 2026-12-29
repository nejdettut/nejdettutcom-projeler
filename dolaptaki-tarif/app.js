(function () {
  "use strict";

  var SLUG = "dolaptaki-tarif";
  var MAX_INGREDIENTS = 40;
  var MAX_PEOPLE = 20;

  var PANTRY = {
    "Sebze ve meyve": ["soğan", "sarımsak", "domates", "patates", "havuç", "sivri biber", "patlıcan", "kabak", "ıspanak", "maydanoz", "limon", "elma"],
    "Et, süt ve yumurta": ["yumurta", "süt", "yoğurt", "beyaz peynir", "kaşar peyniri", "tereyağı", "tavuk", "kıyma"],
    "Kuru gıda": ["pirinç", "bulgur", "makarna", "kırmızı mercimek", "yeşil mercimek", "nohut", "kuru fasulye", "un", "yufka", "ekmek"],
    "Kiler ve baharat": ["domates salçası", "biber salçası", "zeytinyağı", "pul biber", "kuru nane", "kimyon", "kekik", "şeker"]
  };
  var DIETS = ["Vejetaryen", "Vegan", "Glutensiz", "Laktozsuz", "Az yağlı", "İlave şekersiz"];

  // Word stems used to flag ingredients that may contain an allergen (safety net on top of the AI).
  var ALLERGENS = {
    "Süt ürünleri": { stems: ["süt", "yoğurt", "peynir", "kaşar", "lor", "tereyağ", "krema", "kaymak", "ayran", "kefir", "labne"], safe: ["laktozsuz", "bitkisel", "badem sütü", "soya sütü", "yulaf sütü", "hindistan cevizi sütü", "süt içermeyen"] },
    "Yumurta": { stems: ["yumurta", "mayonez"], safe: ["yumurtasız"] },
    "Gluten": { stems: ["=un", "=unu", "=unlu", "buğday", "bulgur", "makarna", "ekmek", "ekmeğ", "yufka", "irmik", "şehriye", "=arpa", "çavdar", "galeta", "erişte", "lavaş", "simit"], safe: ["glutensiz", "pirinç unu", "mısır unu", "nohut unu", "badem unu", "karabuğday"] },
    "Yer fıstığı": { stems: ["fıstık", "fıstığ"], safe: [] },
    "Kuruyemiş": { stems: ["ceviz", "fındık", "fındığ", "badem", "fıstık", "fıstığ", "kaju"], safe: [] },
    "Balık": { stems: ["balık", "balığ", "hamsi", "somon", "=ton", "levrek", "çipura", "sardalya", "palamut", "uskumru"], safe: [] },
    "Kabuklu deniz ürünü": { stems: ["karides", "midye", "kalamar", "yengeç", "ıstakoz", "ahtapot"], safe: [] },
    "Susam": { stems: ["susam", "tahin"], safe: [] },
    "Soya": { stems: ["soya"], safe: [] }
  };

  var SAMPLE = {
    ingredients: ["patlıcan", "kıyma", "soğan", "sarımsak", "domates", "sivri biber", "yoğurt", "bulgur", "domates salçası"],
    time: "60", people: 4, diets: [], allergens: ["Yer fıstığı"], other: "", basics: true
  };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return window.Lab.esc(s); };
  var lower = function (s) { return String(s).toLocaleLowerCase("tr-TR").trim(); };

  function load(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem("lab:" + SLUG + ":" + key));
      return v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem("lab:" + SLUG + ":" + key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }
  function asArray(v) { return Array.isArray(v) ? v : []; }

  var ingredients = [];
  var shopping = asArray(load("shopping", []));
  var favorites = asArray(load("favorites", []));
  var results = asArray(load("results", []));
  var lastAvoid = load("avoid", { allergens: [], other: [] });

  /* ---------- Ingredients ---------- */

  function addIngredients(text) {
    String(text).split(/[,;\n]+/).forEach(function (part) {
      var name = lower(part).replace(/\s+/g, " ").slice(0, 40);
      if (name && ingredients.indexOf(name) === -1 && ingredients.length < MAX_INGREDIENTS) ingredients.push(name);
    });
    renderChips();
  }
  function removeIngredient(name) {
    ingredients = ingredients.filter(function (i) { return i !== name; });
    renderChips();
  }
  function renderChips() {
    $("chips").innerHTML = ingredients.map(function (i) {
      return '<li><button type="button" data-name="' + esc(i) + '" aria-label="' + esc(i) + ' malzemesini çıkar">' + esc(i) + " ✕</button></li>";
    }).join("");
    document.querySelectorAll(".pick").forEach(function (b) {
      b.setAttribute("aria-pressed", String(ingredients.indexOf(b.dataset.name) !== -1));
    });
    saveForm();
  }

  /* ---------- Form ---------- */

  function checked(boxId) {
    return Array.prototype.map.call($(boxId).querySelectorAll("input:checked"), function (i) { return i.value; });
  }
  function setChecked(boxId, values) {
    $(boxId).querySelectorAll("input").forEach(function (i) { i.checked = asArray(values).indexOf(i.value) !== -1; });
  }
  function otherList() {
    return $("other-allergy").value.split(",").map(lower).filter(Boolean);
  }
  function readForm() {
    var people = Math.min(MAX_PEOPLE, Math.max(1, Math.round(Number($("people").value) || 4)));
    return { ingredients: ingredients.slice(), time: $("time").value, people: people, diets: checked("diets"), allergens: checked("allergens"), other: $("other-allergy").value.trim(), basics: $("basics").checked };
  }
  function fillForm(data) {
    ingredients = asArray(data.ingredients).slice(0, MAX_INGREDIENTS);
    $("time").value = data.time || "30";
    $("people").value = data.people || 4;
    $("basics").checked = data.basics !== false;
    $("other-allergy").value = data.other || "";
    setChecked("diets", data.diets);
    setChecked("allergens", data.allergens);
    renderChips();
  }
  function saveForm() {
    save("form", readForm());
    var bad = ingredients.filter(function (i) { return findAllergens([i], { allergens: checked("allergens"), other: otherList() }).length; });
    $("conflict").hidden = !bad.length;
    $("conflict").textContent = bad.length ? "Kaçınmak istediklerinle çakışan malzeme seçtin: " + bad.join(", ") + ". Bunlar tariflerde kullanılmayacak." : "";
  }

  /* ---------- Allergen check ---------- */

  function hasStem(text, stem) {
    var exact = stem.charAt(0) === "=";
    var s = exact ? stem.slice(1) : stem;
    return text.split(/[^a-zçğıöşü0-9]+/).some(function (w) { return exact ? w === s : w.indexOf(s) === 0; });
  }
  function findAllergens(texts, avoid) {
    var found = [];
    texts.forEach(function (raw) {
      var text = lower(raw);
      asArray(avoid.allergens).forEach(function (key) {
        var rule = ALLERGENS[key];
        if (!rule || found.indexOf(key) !== -1) return;
        if (rule.safe.some(function (p) { return text.indexOf(p) !== -1; })) return;
        if (rule.stems.some(function (s) { return hasStem(text, s); })) found.push(key);
      });
      asArray(avoid.other).forEach(function (word) {
        if (found.indexOf(word) === -1 && hasStem(text, word)) found.push(word);
      });
    });
    return found;
  }

  /* ---------- AI request ---------- */

  function buildInput(f) {
    var avoid = f.allergens.concat(otherList());
    return [
      "Evdeki malzemeler: " + f.ingredients.join(", "),
      "Temel malzemeler (tuz, sıvı yağ, su, karabiber): " + (f.basics ? "evde var" : "evde olduğunu varsayma"),
      "En fazla süre: " + f.time + " dakika",
      "Kişi sayısı: " + f.people,
      "Beslenme tercihi: " + (f.diets.join(", ") || "yok"),
      "Kesinlikle kullanılmayacaklar (alerji/istenmeyen): " + (avoid.join(", ") || "yok")
    ].join("\n");
  }

  function toItem(x) {
    if (typeof x === "string") return { name: x.trim().slice(0, 80), amount: null, unit: "" };
    x = x || {};
    var amount = Number(String(x.amount).replace(",", "."));
    return { name: String(x.name || "").trim().slice(0, 80), amount: isFinite(amount) && amount > 0 ? amount : null, unit: String(x.unit || "").trim().slice(0, 30) };
  }
  function toRecipes(data, people) {
    var list = asArray(data && data.recipes).map(function (r, n) {
      r = r || {};
      return {
        id: Date.now().toString(36) + "-" + n,
        name: String(r.name || "").trim(),
        time: parseInt(r.time, 10) || null,
        difficulty: String(r.difficulty || "").trim(),
        uses: asArray(r.uses).map(toItem).filter(function (i) { return i.name; }),
        missing: asArray(r.missing).map(toItem).filter(function (i) { return i.name; }),
        steps: asArray(r.steps).map(function (s) { return String(s).replace(/^\s*\d+[.)]\s*/, "").trim(); }).filter(Boolean),
        tip: String(r.tip || "").trim(),
        baseServings: people,
        servings: people
      };
    }).filter(function (r) { return r.name && r.steps.length; }).slice(0, 3);
    if (!list.length) throw new Error((data && data.hata) || "Tarif oluşturulamadı. Malzemeleri kontrol edip tekrar dene.");
    return list;
  }

  async function submit(event) {
    event.preventDefault();
    if ($("submit").disabled) return;
    if ($("ingredient").value.trim()) { addIngredients($("ingredient").value); $("ingredient").value = ""; }
    if (ingredients.length < 2) {
      $("error").innerHTML = '<div class="alert err">En az 2 malzeme eklemelisin.</div>';
      $("error").scrollIntoView({ block: "center" });
      return;
    }
    var f = readForm();
    $("people").value = f.people;
    var avoid = { allergens: f.allergens, other: otherList() };
    $("results").innerHTML = "";
    $("loading").hidden = false;
    $("status").textContent = "Tarifler hazırlanıyor.";
    var done = await window.Lab.busy($("submit"), async function () {
      var data = await window.Lab.aiJSON(SLUG, buildInput(f));
      results = toRecipes(data, f.people);
      lastAvoid = avoid;
      save("results", results);
      save("avoid", lastAvoid);
      return true;
    }, $("error"));
    $("loading").hidden = true;
    renderResults();
    $("status").textContent = done ? results.length + " tarif hazır." : "";
    if (done) $("results").scrollIntoView({ behavior: "smooth", block: "start" });
    else $("error").scrollIntoView({ block: "center" });
  }

  /* ---------- Recipe cards ---------- */

  function formatNumber(n) {
    if (n >= 20) return String(Math.round(n / 5) * 5);
    var whole = Math.floor(n);
    var quarter = Math.round((n - whole) * 4);
    if (quarter === 4) { whole += 1; quarter = 0; }
    if (!whole && !quarter) quarter = 1;
    var frac = ["", "¼", "½", "¾"][quarter];
    return (whole ? String(whole) : "") + (whole && frac ? " " : "") + frac;
  }
  function itemText(item, factor) {
    var parts = [];
    if (item.amount) parts.push(formatNumber(item.amount * factor));
    if (item.unit) parts.push(item.unit);
    parts.push(item.name);
    return parts.join(" ");
  }
  function factorOf(r) { return r.servings / (r.baseServings || r.servings); }

  function recipeText(r) {
    var f = factorOf(r);
    var line = function (i) { return "- " + itemText(i, f); };
    var out = ["# " + r.name, "", [r.servings + " kişilik", r.time ? r.time + " dakika" : "", r.difficulty].filter(Boolean).join(" · "), "", "## Evdekilerden", r.uses.map(line).join("\n")];
    if (r.missing.length) out.push("", "## Eksikler", r.missing.map(line).join("\n"));
    out.push("", "## Yapılışı", r.steps.map(function (s, i) { return (i + 1) + ". " + s; }).join("\n"));
    if (r.tip) out.push("", "Püf noktası: " + r.tip);
    out.push("", "Not: Alerjenleri ve ürün etiketlerini kendin kontrol et. Tarif yapay zekâ ile üretildi.");
    return out.join("\n");
  }

  function isFavorite(r) { return favorites.some(function (x) { return x.id === r.id; }); }

  function cardHtml(r, avoid) {
    var f = factorOf(r);
    var items = function (list) { return "<ul>" + list.map(function (i) { return "<li>" + esc(itemText(i, f)) + "</li>"; }).join("") + "</ul>"; };
    var names = r.uses.concat(r.missing).map(function (i) { return i.name; }).concat(r.name, r.steps, r.tip);
    var warn = findAllergens(names, avoid);
    var fav = isFavorite(r);
    return '<article class="card recipe" data-id="' + esc(r.id) + '">' +
      "<h3>" + esc(r.name) + "</h3>" +
      '<div class="meta">' + (r.time ? '<span class="pill">⏱ ' + r.time + " dk</span>" : "") + (r.difficulty ? '<span class="pill">📊 ' + esc(r.difficulty) + "</span>" : "") + "</div>" +
      (warn.length ? '<div class="alert err"><strong>Dikkat:</strong> Bu tarifte kaçındığın şeylerden olabilir: ' + esc(warn.join(", ")) + ". Kontrol etmeden yapma.</div>" : "") +
      '<div class="scaler"><button type="button" data-act="less" aria-label="Kişi sayısını azalt"' + (r.servings <= 1 ? " disabled" : "") + ">−</button><span>" + r.servings + ' kişilik</span><button type="button" data-act="more" aria-label="Kişi sayısını artır"' + (r.servings >= MAX_PEOPLE ? " disabled" : "") + ">+</button></div>" +
      "<div><h4>Evdekilerden</h4>" + items(r.uses) + "</div>" +
      (r.missing.length
        ? '<div class="missing"><h4>Eksik malzemeler</h4>' + items(r.missing) + '<button type="button" class="btn ghost" data-act="shop">🛒 Eksikleri listeye ekle</button></div>'
        : '<span class="pill">✅ Eksik yok, hemen başlayabilirsin</span>') +
      "<div><h4>Yapılışı</h4><ol>" + r.steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol></div>" +
      (r.tip ? '<p class="tip"><strong>Püf noktası:</strong> ' + esc(r.tip) + "</p>" : "") +
      '<div class="row"><button type="button" class="btn ghost" data-act="fav" aria-pressed="' + fav + '">' + (fav ? "★ Favoride" : "☆ Favorile") + "</button>" +
      '<button type="button" class="btn ghost" data-act="copy">Kopyala</button>' +
      '<button type="button" class="btn ghost" data-act="download">İndir</button>' +
      '<button type="button" class="btn ghost" data-act="print">Yazdır</button></div>' +
      "</article>";
  }

  function renderResults() {
    $("results").innerHTML = results.length
      ? '<h2>Sana 3 öneri</h2><p class="muted small">Ölçüler yaklaşıktır. Kişi sayısını değiştirince miktarlar güncellenir; pişirme süresi ve tencere boyu değişebilir.</p><div class="grid cards">' + results.map(function (r) { return cardHtml(r, lastAvoid); }).join("") + "</div>"
      : "";
    if (results.length && results.length < 3) $("results").querySelector("h2").textContent = "Sana " + results.length + " öneri";
  }

  function currentAvoid() { return { allergens: checked("allergens"), other: otherList() }; }

  function renderFavorites() {
    $("fav-count").textContent = favorites.length;
    $("favorites").innerHTML = favorites.length
      ? '<div class="grid cards">' + favorites.map(function (r) { return cardHtml(r, currentAvoid()); }).join("") + "</div>"
      : '<div class="card empty">Henüz favori tarifin yok. Beğendiğin tarifte “☆ Favorile” düğmesine bas.</div>';
  }

  function flash(btn, text) {
    var old = btn.dataset.label || btn.textContent;
    btn.dataset.label = old;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1600);
  }

  async function onCardClick(event) {
    var btn = event.target.closest("button[data-act]");
    if (!btn) return;
    var card = btn.closest(".recipe");
    var inFavorites = !!btn.closest("#favorites");
    var id = card.dataset.id;
    var r = (inFavorites ? favorites : results).filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var act = btn.dataset.act;

    if (act === "less" || act === "more") {
      r.servings = Math.min(MAX_PEOPLE, Math.max(1, r.servings + (act === "more" ? 1 : -1)));
      results.concat(favorites).forEach(function (x) { if (x.id === id) x.servings = r.servings; });
      save("results", results);
      save("favorites", favorites);
      rerender(inFavorites, id, act);
    } else if (act === "fav") {
      if (isFavorite(r)) favorites = favorites.filter(function (x) { return x.id !== id; });
      else favorites.unshift(JSON.parse(JSON.stringify(r)));
      save("favorites", favorites);
      rerender(inFavorites, id, act);
    } else if (act === "shop") {
      r.missing.forEach(function (i) {
        addToShopping(i.name, i.amount ? i.amount * factorOf(r) : null, i.unit, id);
      });
      flash(btn, "✓ Listeye eklendi");
    } else if (act === "copy") {
      flash(btn, (await window.Lab.copy(recipeText(r))) ? "✓ Kopyalandı" : "Kopyalanamadı");
    } else if (act === "download") {
      window.Lab.download(fileName(r.name) + ".md", recipeText(r), "text/markdown;charset=utf-8");
    } else if (act === "print") {
      card.classList.add("print-target");
      document.body.classList.add("print-recipe");
      window.print();
      card.classList.remove("print-target");
      document.body.classList.remove("print-recipe");
    }
  }

  // Re-draws both recipe views and keeps keyboard focus on the pressed control.
  function rerender(inFavorites, id, act) {
    renderResults();
    renderFavorites();
    var box = $(inFavorites ? "favorites" : "results");
    var card = box.querySelector('.recipe[data-id="' + id + '"]');
    var target = card && card.querySelector('button[data-act="' + act + '"]:not(:disabled)');
    if (!target && card) target = card.querySelector("button:not(:disabled)");
    (target || $("tab-fav")).focus({ preventScroll: true });
  }

  function fileName(name) {
    var map = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u" };
    return lower(name).replace(/[çğıöşü]/g, function (c) { return map[c]; }).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "tarif";
  }

  /* ---------- Shopping list ---------- */

  // Same item from the same recipe is replaced; amounts from different recipes are summed.
  function addToShopping(name, amount, unit, source) {
    var item = shopping.filter(function (x) { return lower(x.name) === lower(name) && lower(x.unit) === lower(unit); })[0];
    if (!item) {
      item = { name: name, unit: unit, sources: {}, done: false };
      shopping.push(item);
    }
    item.sources[source] = amount;
    item.done = false;
    save("shopping", shopping);
    renderShopping();
  }
  function shoppingText(item) {
    var total = Object.keys(item.sources || {}).reduce(function (sum, k) { return sum + (item.sources[k] || 0); }, 0);
    return itemText({ name: item.name, unit: item.unit, amount: total || null }, 1);
  }
  function shoppingExport() {
    return "Alışveriş listesi\n\n" + shopping.map(function (i) { return (i.done ? "[x] " : "[ ] ") + shoppingText(i); }).join("\n");
  }
  function renderShopping() {
    $("list-count").textContent = shopping.filter(function (i) { return !i.done; }).length;
    $("list-actions").hidden = !shopping.length;
    $("shopping").innerHTML = shopping.length
      ? shopping.map(function (i, n) {
        return '<li><label><input type="checkbox" data-index="' + n + '"' + (i.done ? " checked" : "") + "><span>" + esc(shoppingText(i)) + '</span></label><button type="button" data-remove="' + n + '" aria-label="' + esc(i.name) + ' öğesini sil">✕</button></li>';
      }).join("")
      : '<li class="empty">Listen boş. Tariflerdeki eksikleri ekleyebilir ya da elle yazabilirsin.</li>';
  }
  function changeShopping(next) {
    shopping = next;
    save("shopping", shopping);
    renderShopping();
  }

  /* ---------- Setup ---------- */

  function toggleHtml(values) {
    return values.map(function (v) { return '<label><input type="checkbox" value="' + esc(v) + '"><span>' + esc(v) + "</span></label>"; }).join("");
  }

  function setupTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
    function select(tab) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        $(t.getAttribute("aria-controls")).hidden = !on;
      });
      if (tab.id === "tab-fav") renderFavorites();
      if (tab.id === "tab-find") renderResults();
    }
    tabs.forEach(function (tab, n) {
      tab.addEventListener("click", function () { select(tab); });
      tab.addEventListener("keydown", function (e) {
        var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        var next = tabs[(n + step + tabs.length) % tabs.length];
        select(next);
        next.focus();
      });
    });
  }

  function init() {
    $("pantry").innerHTML = Object.keys(PANTRY).map(function (group) {
      return '<div class="pantry-group" role="group" aria-label="' + group + '"><p>' + group + "</p><div>" + PANTRY[group].map(function (i) {
        return '<button type="button" class="pick" data-name="' + i + '" aria-pressed="false">' + i + "</button>";
      }).join("") + "</div></div>";
    }).join("");
    $("diets").innerHTML = toggleHtml(DIETS);
    $("allergens").innerHTML = toggleHtml(Object.keys(ALLERGENS));

    fillForm(load("form", {}));
    renderShopping();
    renderFavorites();
    renderResults();
    setupTabs();

    $("form").addEventListener("submit", submit);
    $("form").addEventListener("change", saveForm);
    $("add-ingredient").addEventListener("click", function () {
      addIngredients($("ingredient").value);
      $("ingredient").value = "";
      $("ingredient").focus();
    });
    $("ingredient").addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== ",") return;
      e.preventDefault();
      addIngredients(e.target.value);
      e.target.value = "";
    });
    // Mobile keyboards often do not report the comma key, so split on input too.
    $("ingredient").addEventListener("input", function (e) {
      if (e.target.value.indexOf(",") === -1) return;
      addIngredients(e.target.value);
      e.target.value = "";
    });
    $("chips").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      removeIngredient(b.dataset.name);
      $("ingredient").focus({ preventScroll: true });
    });
    $("pantry").addEventListener("click", function (e) {
      var b = e.target.closest(".pick");
      if (!b) return;
      if (ingredients.indexOf(b.dataset.name) === -1) addIngredients(b.dataset.name);
      else removeIngredient(b.dataset.name);
    });
    $("sample").addEventListener("click", function () { $("error").innerHTML = ""; fillForm(SAMPLE); });
    $("reset").addEventListener("click", function () {
      $("error").innerHTML = "";
      results = [];
      save("results", results);
      renderResults();
      fillForm({});
    });

    $("results").addEventListener("click", onCardClick);
    $("favorites").addEventListener("click", onCardClick);

    $("manual-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("manual").value.trim();
      if (name) addToShopping(name, null, "", "manual");
      $("manual").value = "";
    });
    $("shopping").addEventListener("change", function (e) {
      var item = shopping[e.target.dataset.index];
      if (!item) return;
      item.done = e.target.checked;
      save("shopping", shopping);
      $("list-count").textContent = shopping.filter(function (i) { return !i.done; }).length;
    });
    $("shopping").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-remove]");
      if (b) changeShopping(shopping.filter(function (_, n) { return n !== Number(b.dataset.remove); }));
    });
    $("list-copy").addEventListener("click", async function (e) {
      var btn = e.currentTarget;
      flash(btn, (await window.Lab.copy(shoppingExport())) ? "✓ Kopyalandı" : "Kopyalanamadı");
    });
    $("list-download").addEventListener("click", function () { window.Lab.download("alisveris-listesi.txt", shoppingExport()); });
    $("list-print").addEventListener("click", function () { window.print(); });
    $("list-remove-checked").addEventListener("click", function () { changeShopping(shopping.filter(function (i) { return !i.done; })); });
    $("list-clear").addEventListener("click", function () {
      if (window.confirm("Alışveriş listesi tamamen silinsin mi?")) changeShopping([]);
    });
  }

  init();
})();
