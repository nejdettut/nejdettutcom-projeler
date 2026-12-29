(function () {
  "use strict";
  var SLUG = "haftalik-menu";
  var DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
  var MEALS = { kahvalti: "Kahvaltı", ogle: "Öğle", aksam: "Akşam" };
  var AISLES = {
    manav: "🥬 Manav", kasap: "🥩 Et, Tavuk, Balık", sut: "🧀 Süt ve Kahvaltılık", firin: "🍞 Fırın",
    bakliyat: "🫘 Bakliyat, Tahıl, Makarna", temel: "🫒 Yağ, Sos, Konserve", baharat: "🧂 Baharat", diger: "🛍️ Diğer"
  };

  function $(id) { return document.getElementById(id); }
  var esc = function (s) { return Lab.esc(s); };
  function lower(s) { return String(s).toLocaleLowerCase("tr-TR"); }
  function capital(s) { return s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1); }

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem("lab:" + SLUG + ":" + key)); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem("lab:" + SLUG + ":" + key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }

  // plan: { days: [{ <mealKey>: meal }], meals: [...], prefs, demo }
  var plan = load("plan", null);
  var checked = load("checked", {});
  var extras = load("extras", []);
  var working = false;

  /* ---------- Form ---------- */
  function readPrefs() {
    var people = Math.round(Number($("people").value));
    return {
      people: Math.min(12, Math.max(1, people || 1)),
      budget: $("budget").value,
      time: $("time").value,
      meals: Array.prototype.map.call(document.querySelectorAll('input[name="meal"]:checked'), function (c) { return c.value; }),
      likes: $("likes").value.trim(),
      dislikes: $("dislikes").value.trim()
    };
  }
  function writePrefs(p) {
    $("people").value = p.people; $("budget").value = p.budget; $("time").value = p.time;
    $("likes").value = p.likes || ""; $("dislikes").value = p.dislikes || "";
    document.querySelectorAll('input[name="meal"]').forEach(function (c) { c.checked = p.meals.indexOf(c.value) > -1; });
  }

  function prefLines(p) {
    return [
      "Kişi sayısı: " + p.people,
      "Bütçe: " + p.budget,
      "Öğün başına en fazla süre: " + p.time + " dakika",
      "Tercihler: " + (p.likes || "yok"),
      "Sevilmeyen/yenmeyen (kesinlikle kullanma): " + (p.dislikes || "yok")
    ].join("\n");
  }

  /* ---------- AI response handling ---------- */
  function cleanMeal(raw) {
    if (!raw || typeof raw.ad !== "string" || !raw.ad.trim() || !Array.isArray(raw.malzemeler)) return null;
    var items = raw.malzemeler.map(function (m) {
      if (!Array.isArray(m) || !m[0]) return null;
      var qty = Number(String(m[1]).replace(",", "."));
      return [String(m[0]).trim().slice(0, 60), qty > 0 ? qty : 0, String(m[2] || "").trim().slice(0, 20), AISLES[m[3]] ? m[3] : "diger"];
    }).filter(Boolean);
    if (!items.length) return null;
    return { name: raw.ad.trim().slice(0, 120), minutes: Math.round(Number(raw.sure)) || 0, recipe: String(raw.tarif || "").slice(0, 300), items: items };
  }

  async function askAI(input) {
    var data = await Lab.aiJSON(SLUG, input);
    if (data && data.hata) throw new Error(data.hata);
    return data;
  }

  // Keep each request small enough for the model's output limit (at most ~9 meals).
  function chunkDays(mealCount) {
    if (mealCount === 1) return [DAYS];
    if (mealCount === 2) return [DAYS.slice(0, 4), DAYS.slice(4)];
    return [DAYS.slice(0, 3), DAYS.slice(3, 5), DAYS.slice(5)];
  }

  async function fetchChunk(prefs, days, used) {
    var input = "İŞ: PLAN\nGünler: " + days.join(", ") + "\nÖğünler: " + prefs.meals.join(", ") + "\n" + prefLines(prefs) +
      "\nBu hafta zaten planlananlar (tekrar etme): " + (used.join("; ") || "yok");
    var data = await askAI(input);
    var list = Array.isArray(data.gunler) ? data.gunler : [];
    return days.map(function (name, i) {
      var found = list.filter(function (d) { return d && lower(d.gun || "") === lower(name); })[0] || list[i];
      var day = {};
      prefs.meals.forEach(function (key) {
        var raw = found && Array.isArray(found.ogunler) && found.ogunler.filter(function (o) { return o && o.ogun === key; })[0];
        var meal = cleanMeal(raw);
        if (!meal) throw new Error("Yapay zekâ menüyü eksik gönderdi, lütfen tekrar dene.");
        day[key] = meal;
      });
      return day;
    });
  }

  async function generate(prefs) {
    var chunks = chunkDays(prefs.meals.length), days = [], used = [];
    for (var i = 0; i < chunks.length; i++) {
      $("status").textContent = "Menü hazırlanıyor… (" + (i + 1) + "/" + chunks.length + ")";
      var part = await fetchChunk(prefs, chunks[i], used);
      part.forEach(function (d) {
        days.push(d);
        prefs.meals.forEach(function (k) { used.push(d[k].name); });
      });
    }
    return { days: days, meals: prefs.meals, prefs: prefs, demo: false };
  }

  async function replaceMeal(dayIndex, key, button) {
    if (working) return;
    var failure = "", current = plan, meal = current.days[dayIndex][key], label = button.innerHTML;
    setWorking(true);
    button.innerHTML = '<span class="spinner"></span> Aranıyor…';
    $("notice").hidden = true;
    try {
      var others = [];
      current.days.forEach(function (d) { current.meals.forEach(function (k) { if (d[k]) others.push(d[k].name); }); });
      var data = await askAI("İŞ: TEK ÖĞÜN\nGün: " + DAYS[dayIndex] + "\nÖğün: " + key + "\nDeğiştirilecek yemek: " + meal.name + "\n" +
        prefLines(current.prefs) + "\nBunlardan farklı olsun: " + others.join("; "));
      var next = cleanMeal(data.yemek);
      if (!next) throw new Error("Yeni öneri okunamadı, tekrar dene.");
      current.days[dayIndex][key] = next;
      save("plan", current);
    } catch (e) {
      failure = e.message || String(e);
      button.innerHTML = label;
    } finally {
      setWorking(false);
      renderAll();
      if (failure) { showNotice(failure); $("notice").scrollIntoView({ block: "center" }); }
      else refreshWarnings();
    }
  }

  function setWorking(value) {
    working = value;
    ["generate", "demo", "clear"].forEach(function (id) { $(id).disabled = value; });
    document.querySelectorAll("#plan button, #plan select").forEach(function (el) { el.disabled = value; });
  }

  /* ---------- Shopping list ---------- */
  function normalize(qty, unit) {
    var u = lower(unit);
    if (u === "kg") return [qty * 1000, "g"];
    if (u === "gr" || u === "gram") return [qty, "g"];
    if (u === "l" || u === "lt" || u === "litre") return [qty * 1000, "ml"];
    return [qty, u];
  }
  function formatQty(qty, unit) {
    if (!qty) return unit;
    if (unit === "g" && qty >= 1000) { qty /= 1000; unit = "kg"; }
    if (unit === "ml" && qty >= 1000) { qty /= 1000; unit = "L"; }
    return (Math.round(qty * 100) / 100).toLocaleString("tr-TR") + (unit ? " " + unit : "");
  }

  function shoppingList() {
    var map = {};
    plan.days.forEach(function (day) {
      plan.meals.forEach(function (key) {
        if (!day[key]) return;
        day[key].items.forEach(function (it) {
          var n = normalize(it[1], it[2]), id = lower(it[0]) + "|" + n[1];
          if (!map[id]) map[id] = { id: id, name: capital(it[0]), qty: 0, unit: n[1], aisle: it[3] };
          map[id].qty += n[0];
        });
      });
    });
    var items = Object.keys(map).map(function (id) { return map[id]; });
    extras.forEach(function (name) { items.push({ id: "extra|" + lower(name), name: name, qty: 0, unit: "", aisle: "diger", extra: true }); });
    return Object.keys(AISLES).map(function (aisle) {
      return {
        title: AISLES[aisle],
        items: items.filter(function (i) { return i.aisle === aisle; }).sort(function (a, b) { return a.name.localeCompare(b.name, "tr"); })
      };
    }).filter(function (g) { return g.items.length; });
  }

  // A ticked item stays ticked only while the required amount has not grown.
  function isChecked(item) { return item.id in checked && checked[item.id] >= item.qty; }

  /* ---------- Rendering ---------- */
  function showNotice(text) { $("notice").textContent = text; $("notice").hidden = !text; }

  function dislikedHits() {
    var words = lower(plan.prefs.dislikes || "").split(/[,;\n]+/).map(function (w) { return w.trim(); }).filter(function (w) { return w.length > 2; });
    var hits = [];
    plan.days.forEach(function (day, i) {
      plan.meals.forEach(function (key) {
        var meal = day[key]; if (!meal) return;
        var text = lower(meal.name + " " + meal.items.map(function (x) { return x[0]; }).join(" "));
        words.forEach(function (w) { if (text.indexOf(w) > -1) hits.push(DAYS[i] + " " + lower(MEALS[key]) + " (" + w + ")"); });
      });
    });
    return hits;
  }

  function renderPlan() {
    $("plan").innerHTML = plan.days.map(function (day, i) {
      return '<article class="day"><h3>' + DAYS[i] + "</h3>" + plan.meals.map(function (key) {
        var m = day[key];
        return '<div class="meal" draggable="true" data-day="' + i + '" data-meal="' + key + '">' +
          '<span class="kind">' + MEALS[key] + (m.minutes ? " · " + m.minutes + " dk" : "") + "</span><h4>" + esc(m.name) + "</h4>" +
          "<details><summary>Malzemeler ve yapılışı</summary><ul>" + m.items.map(function (x) {
            return "<li>" + esc(x[0]) + " — " + esc(formatQty(x[1], x[2])) + "</li>";
          }).join("") + "</ul>" + (m.recipe ? "<p>" + esc(m.recipe) + "</p>" : "") + "</details>" +
          '<div class="row"><select aria-label="' + DAYS[i] + " " + MEALS[key] + ' yemeğini güne taşı" class="move"><option value="">Güne taşı…</option>' +
          DAYS.map(function (d, j) { return j === i ? "" : '<option value="' + j + '">' + d + "</option>"; }).join("") +
          '</select><button type="button" class="ghost swap" aria-label="' + DAYS[i] + " " + MEALS[key] + ' için başka yemek öner">Başka öner</button></div></div>';
      }).join("") + "</article>";
    }).join("");
  }

  function renderList() {
    var groups = shoppingList(), total = 0, done = 0;
    $("list").innerHTML = groups.map(function (g) {
      return '<div class="aisle"><h3>' + g.title + "</h3>" + g.items.map(function (it) {
        total++; if (isChecked(it)) done++;
        return '<label class="item"><input type="checkbox" data-id="' + esc(it.id) + '" data-qty="' + it.qty + '"' + (isChecked(it) ? " checked" : "") + ">" +
          "<span>" + esc(it.name) + "</span><b>" + esc(formatQty(it.qty, it.unit)) + "</b></label>";
      }).join("") + "</div>";
    }).join("");
    updateProgress(done, total);
  }
  function updateProgress(done, total) {
    $("progress").textContent = plan.prefs.people + " kişilik · " + total + " ürün, " + done + " tanesi alındı.";
  }

  function renderAll() {
    $("output").hidden = !plan;
    $("empty").hidden = !!plan;
    if (!plan) return;
    renderPlan();
    renderList();
  }

  function refreshWarnings() {
    var messages = [];
    if (plan && plan.demo) messages.push("Bu bir örnek haftadır (3 kişilik, yalnızca akşam). “Başka öner” yapay zekâya bağlanır.");
    if (plan) {
      var hits = dislikedHits();
      if (hits.length) messages.push("Dikkat: istemediğin malzeme geçiyor olabilir: " + hits.join(", ") + ".");
    }
    showNotice(messages.join(" "));
  }

  function moveMeal(from, to, key) {
    if (working || from === to) return;
    var a = plan.days[from][key];
    plan.days[from][key] = plan.days[to][key];
    plan.days[to][key] = a;
    save("plan", plan);
    renderAll();
    refreshWarnings();
  }

  /* ---------- Export ---------- */
  function asText() {
    var out = ["🗓️ HAFTALIK YEMEK PLANI (" + plan.prefs.people + " kişilik)", ""];
    plan.days.forEach(function (day, i) {
      out.push(DAYS[i]);
      plan.meals.forEach(function (k) { out.push("  " + MEALS[k] + ": " + day[k].name); });
    });
    out.push("", "🛒 ALIŞVERİŞ LİSTESİ");
    shoppingList().forEach(function (g) {
      out.push("", g.title);
      g.items.forEach(function (it) {
        var q = formatQty(it.qty, it.unit);
        out.push((isChecked(it) ? "☑ " : "☐ ") + it.name + (q ? " — " + q : ""));
      });
    });
    out.push("", "nejdettut.com Projeler · Diyet veya tıbbi tavsiye değildir.");
    return out.join("\n");
  }

  async function flash(button, text) {
    var label = button.textContent;
    if (button.dataset.busy) return;
    button.dataset.busy = "1"; button.textContent = text;
    setTimeout(function () { button.textContent = label; delete button.dataset.busy; }, 1800);
  }
  async function copyText(button) {
    flash(button, (await Lab.copy(asText())) ? "Kopyalandı ✓" : "Kopyalanamadı, .txt indir");
  }

  function setPlan(next) {
    plan = next; checked = {};
    save("plan", plan); save("checked", checked);
    renderAll(); refreshWarnings();
  }

  /* ---------- Demo data ---------- */
  var SAMPLE_PREFS = { people: 3, budget: "orta", time: "40", meals: ["aksam"], likes: "Sebze ağırlıklı olsun, haftada bir balık", dislikes: "sakatat, pırasa" };

  function demoPlan() {
    function m(name, minutes, recipe, items) { return { name: name, minutes: minutes, recipe: recipe, items: items }; }
    var dinners = [
      m("Mercimek çorbası ve peynirli gözleme", 40, "Mercimeği soğan ve havuçla pişirip blenderdan geçir; yufkaya peynir koyup tavada kızart.",
        [["Kırmızı mercimek", 200, "g", "bakliyat"], ["Soğan", 1, "adet", "manav"], ["Havuç", 1, "adet", "manav"], ["Yufka", 2, "adet", "firin"], ["Beyaz peynir", 200, "g", "sut"]]),
      m("Tavuk sote ve bulgur pilavı", 40, "Tavuğu biberle sotele; bulguru domatesli suda demle.",
        [["Tavuk göğsü", 500, "g", "kasap"], ["Yeşil biber", 3, "adet", "manav"], ["Domates", 3, "adet", "manav"], ["Pilavlık bulgur", 250, "g", "bakliyat"], ["Soğan", 1, "adet", "manav"]]),
      m("Zeytinyağlı taze fasulye, pirinç pilavı ve cacık", 40, "Fasulyeyi soğan ve domatesle düdüklüde pişir; cacığı yoğurtla hazırla.",
        [["Taze fasulye", 750, "g", "manav"], ["Domates", 2, "adet", "manav"], ["Soğan", 1, "adet", "manav"], ["Pirinç", 200, "g", "bakliyat"], ["Yoğurt", 500, "g", "sut"], ["Salatalık", 2, "adet", "manav"], ["Zeytinyağı", 100, "ml", "temel"]]),
      m("Fırında sebzeli köfte", 40, "Köfteleri patates dilimleriyle tepsiye dizip salçalı sosla fırınla.",
        [["Dana kıyma", 400, "g", "kasap"], ["Patates", 4, "adet", "manav"], ["Soğan", 1, "adet", "manav"], ["Domates salçası", 2, "yemek kaşığı", "temel"], ["Köfte baharatı", 1, "paket", "baharat"]]),
      m("Fırında hamsi ve roka salatası", 35, "Hamsiyi mısır ununa bulayıp fırınla; roka, soğan ve limonla salata yap.",
        [["Hamsi", 1, "kg", "kasap"], ["Mısır unu", 100, "g", "bakliyat"], ["Roka", 2, "demet", "manav"], ["Limon", 2, "adet", "manav"], ["Soğan", 1, "adet", "manav"]]),
      m("Kıymalı makarna ve mevsim salatası", 30, "Kıymayı soğan ve salçayla kavurup haşlanmış makarnaya ekle.",
        [["Makarna", 500, "g", "bakliyat"], ["Dana kıyma", 200, "g", "kasap"], ["Domates salçası", 1, "yemek kaşığı", "temel"], ["Marul", 1, "adet", "manav"], ["Salatalık", 2, "adet", "manav"]]),
      m("Menemen ve yoğurtlu semizotu", 25, "Biber ve domatesi pişirip yumurta kır; semizotunu yoğurtla karıştır.",
        [["Yumurta", 6, "adet", "sut"], ["Domates", 4, "adet", "manav"], ["Yeşil biber", 3, "adet", "manav"], ["Semizotu", 1, "demet", "manav"], ["Yoğurt", 500, "g", "sut"], ["Ekmek", 1, "adet", "firin"]])
    ];
    return { days: dinners.map(function (d) { return { aksam: d }; }), meals: ["aksam"], prefs: SAMPLE_PREFS, demo: true };
  }

  function confirmReplace() { return !plan || plan.demo || confirm("Mevcut planın ve işaretlerin yenisiyle değişsin mi?"); }

  /* ---------- Events ---------- */
  $("form").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (working) return;
    var prefs = readPrefs();
    if (!prefs.meals.length) { $("error").innerHTML = '<div class="alert err">En az bir öğün seç.</div>'; return; }
    if (!confirmReplace()) return;
    writePrefs(prefs); save("prefs", prefs);
    await Lab.busy($("generate"), async function () {
      setWorking(true);
      var next = await generate(prefs);
      setPlan(next);
      $("output").scrollIntoView({ behavior: "smooth" });
    }, $("error"));
    $("status").textContent = "";
    setWorking(false);
  });

  $("fill").addEventListener("click", function () { writePrefs(SAMPLE_PREFS); $("error").innerHTML = ""; });
  $("demo").addEventListener("click", function () {
    if (!confirmReplace()) return;
    writePrefs(SAMPLE_PREFS); $("error").innerHTML = "";
    setPlan(demoPlan());
    $("output").scrollIntoView({ behavior: "smooth" });
  });

  $("plan").addEventListener("click", function (e) {
    var b = e.target.closest(".swap"); if (!b) return;
    var card = b.closest(".meal");
    replaceMeal(Number(card.dataset.day), card.dataset.meal, b);
  });
  $("plan").addEventListener("change", function (e) {
    if (!e.target.classList.contains("move") || !e.target.value) return;
    var card = e.target.closest(".meal"), to = Number(e.target.value), key = card.dataset.meal;
    moveMeal(Number(card.dataset.day), to, key);
    var moved = document.querySelector('.meal[data-day="' + to + '"][data-meal="' + key + '"] .move');
    if (moved) moved.focus();
  });

  var dragged = null;
  function dropTarget(e) {
    var card = e.target.closest(".meal");
    return dragged && card && card.dataset.meal === dragged.meal ? card : null;
  }
  $("plan").addEventListener("dragstart", function (e) {
    var card = e.target.closest(".meal"); if (!card) return;
    dragged = { day: Number(card.dataset.day), meal: card.dataset.meal };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", card.querySelector("h4").textContent);
  });
  $("plan").addEventListener("dragover", function (e) { var c = dropTarget(e); if (c) { e.preventDefault(); c.classList.add("over"); } });
  $("plan").addEventListener("dragleave", function (e) { var c = e.target.closest(".meal"); if (c && !c.contains(e.relatedTarget)) c.classList.remove("over"); });
  $("plan").addEventListener("drop", function (e) {
    var c = dropTarget(e); if (!c) return;
    e.preventDefault();
    moveMeal(dragged.day, Number(c.dataset.day), dragged.meal);
    dragged = null;
  });
  $("plan").addEventListener("dragend", function () { dragged = null; });

  $("list").addEventListener("change", function (e) {
    var box = e.target; if (box.type !== "checkbox") return;
    if (box.checked) checked[box.dataset.id] = Number(box.dataset.qty); else delete checked[box.dataset.id];
    save("checked", checked);
    updateProgress($("list").querySelectorAll("input:checked").length, $("list").querySelectorAll("input").length);
  });
  $("addForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("extra").value.trim();
    if (!name || extras.some(function (x) { return lower(x) === lower(name); })) return;
    extras.push(capital(name)); save("extras", extras);
    $("extra").value = ""; renderList();
  });

  $("copy").addEventListener("click", function () { copyText(this); });
  $("share").addEventListener("click", async function () {
    if (!navigator.share) { copyText(this); return; }
    try { await navigator.share({ title: "Haftalık yemek planı", text: asText() }); }
    catch (e) { if (e.name !== "AbortError") copyText(this); }
  });
  $("download").addEventListener("click", function () { Lab.download("haftalik-menu.txt", asText()); });
  $("print").addEventListener("click", function () { window.print(); });
  $("clear").addEventListener("click", function () {
    if (!confirm("Plan, işaretler ve eklediğin ürünler silinsin mi?")) return;
    plan = null; checked = {}; extras = [];
    save("plan", plan); save("checked", checked); save("extras", extras);
    showNotice(""); renderAll();
  });

  var savedPrefs = load("prefs", null) || (plan && plan.prefs);
  if (savedPrefs && savedPrefs.meals) writePrefs(savedPrefs);
  try { renderAll(); if (plan) refreshWarnings(); }
  catch (e) { plan = null; save("plan", null); renderAll(); }
})();
