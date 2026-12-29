// Nefes ve Mola Asistanı — guided breathing, work/break timer, micro-breaks, local stats.
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var PREFIX = "lab:nefes-ve-mola:";

  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(PREFIX + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }
  function clamp(value, min, max, fallback) {
    var n = Math.round(Number(value));
    if (value === "" || !isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }
  function formatClock(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  }

  /* ---------- Preferences ---------- */
  var reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var prefs = load("prefs", {});
  if (typeof prefs.sound !== "boolean") prefs.sound = false;
  if (typeof prefs.calm !== "boolean") prefs.calm = reducedQuery.matches;

  /* ---------- Sound ---------- */
  var audioCtx = null;
  function unlockAudio() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
  }
  function tone(freq, duration, delay) {
    if (!prefs.sound || !audioCtx) return;
    var t = audioCtx.currentTime + (delay || 0);
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }
  function chime() { tone(523.25, 0.9, 0); tone(659.25, 0.9, 0.25); tone(783.99, 1.2, 0.5); }

  /* ---------- Notifications ---------- */
  var swRegistration = null;
  var notifySupported = "Notification" in window;
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/nefes-ve-mola/sw.js").then(function (r) { swRegistration = r; }, function () {});
  }
  function notify(title, body) {
    if (!notifySupported || Notification.permission !== "granted" || prefs.notify === false) return;
    var options = { body: body, tag: "nefes-ve-mola", renotify: true };
    if (swRegistration && swRegistration.active) {
      swRegistration.showNotification(title, options).catch(function () {});
    } else {
      try { new Notification(title, options); } catch (e) { /* in-page notice is the fallback */ }
    }
  }
  function renderNotifyState() {
    var text, button = $("notifyBtn");
    button.hidden = false;
    if (!notifySupported) {
      text = "Bu tarayıcı bildirimleri desteklemiyor. Uyarılar sayfada ve (açıksa) sesle gelir.";
      button.hidden = true;
    } else if (Notification.permission === "denied") {
      text = "Bildirim izni engellenmiş. Adres çubuğundaki site ayarlarından izin verebilirsin.";
      button.hidden = true;
    } else if (Notification.permission === "granted") {
      var on = prefs.notify !== false;
      text = on ? "Tarayıcı bildirimleri açık." : "Tarayıcı bildirimleri kapalı.";
      button.textContent = on ? "Bildirimleri kapat" : "Bildirimleri aç";
    } else {
      text = "İstersen mola zamanı tarayıcı bildirimi de gönderilebilir.";
      button.textContent = "Bildirimleri aç";
    }
    $("notifyStatus").textContent = text;
  }

  /* ---------- Stats ---------- */
  var demoStats = null;
  function dayKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  }
  function emptyDay() { return { focusSec: 0, rounds: 0, micro: 0, breathSec: 0, breaths: 0 }; }
  function addStats(patch) {
    var all = load("stats", {});
    var key = dayKey(new Date());
    var day = Object.assign(emptyDay(), all[key]);
    Object.keys(patch).forEach(function (k) { day[k] += patch[k]; });
    all[key] = day;
    Object.keys(all).sort().slice(0, -90).forEach(function (old) { delete all[old]; });
    save("stats", all);
    renderStats();
  }
  function lastDays(source, count) {
    var days = [];
    for (var i = count - 1; i >= 0; i--) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ date: d, key: dayKey(d), data: Object.assign(emptyDay(), source[dayKey(d)]) });
    }
    return days;
  }
  function minutes(sec) { return Math.round(sec / 60); }
  function renderStats() {
    var source = demoStats || load("stats", {});
    var days = lastDays(source, 7);
    var today = days[6].data;
    $("todayStats").innerHTML = [
      [minutes(today.focusSec) + " dk", "Bugün odaklanma"],
      [today.rounds, "Tamamlanan tur"],
      [today.micro, "Mikro mola"],
      [minutes(today.breathSec) + " dk", "Nefes (" + today.breaths + " oturum)"]
    ].map(function (s) { return '<div class="stat"><b>' + s[0] + "</b><span>" + s[1] + "</span></div>"; }).join("");

    var max = Math.max.apply(null, days.map(function (d) { return d.data.focusSec; }).concat(60));
    $("chart").innerHTML = days.map(function (d) {
      var name = d.date.toLocaleDateString("tr-TR", { weekday: "short" });
      var height = Math.round((d.data.focusSec / max) * 110);
      return "<div><span>" + minutes(d.data.focusSec) + '</span><i style="height:' + height + 'px"></i><span>' + name + "</span></div>";
    }).join("");
    $("chart").setAttribute("role", "img");
    $("chart").setAttribute("aria-label", "Son 7 günün odak süreleri; ayrıntılar aşağıdaki tabloda.");

    $("statTable").innerHTML = "<tr><th>Gün</th><th>Odak (dk)</th><th>Tur</th><th>Mola</th><th>Nefes (dk)</th></tr>" +
      days.slice().reverse().map(function (d) {
        return "<tr><td>" + d.date.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) + "</td><td>" +
          minutes(d.data.focusSec) + "</td><td>" + d.data.rounds + "</td><td>" + d.data.micro + "</td><td>" + minutes(d.data.breathSec) + "</td></tr>";
      }).join("");

    $("emptyStats").hidden = Object.keys(source).length > 0;
    $("demoBanner").hidden = !demoStats;
  }
  function makeDemoStats() {
    var out = {};
    [[75, 3, 4, 3, 1], [100, 4, 5, 6, 2], [50, 2, 2, 0, 0], [125, 5, 6, 4, 1], [25, 1, 1, 5, 1], [0, 0, 0, 3, 1], [75, 3, 3, 4, 1]].forEach(function (v, i) {
      var d = new Date();
      d.setDate(d.getDate() - (6 - i));
      out[dayKey(d)] = { focusSec: v[0] * 60, rounds: v[1], micro: v[2], breathSec: v[3] * 60, breaths: v[4] };
    });
    return out;
  }
  function statsText() {
    var days = lastDays(demoStats || load("stats", {}), 7);
    return "Nefes ve Mola Asistanı — son 7 gün\n" + days.map(function (d) {
      return d.date.toLocaleDateString("tr-TR") + ": " + minutes(d.data.focusSec) + " dk odak, " + d.data.rounds + " tur, " +
        d.data.micro + " mikro mola, " + minutes(d.data.breathSec) + " dk nefes";
    }).join("\n");
  }
  function statsCsv() {
    var source = demoStats || load("stats", {});
    var rows = Object.keys(source).sort().map(function (key) {
      var d = Object.assign(emptyDay(), source[key]);
      return [key, minutes(d.focusSec), d.rounds, d.micro, minutes(d.breathSec), d.breaths].join(";");
    });
    return "\ufeffTarih;Odak (dk);Tur;Mikro mola;Nefes (dk);Nefes oturumu\n" + rows.join("\n") + "\n";
  }

  /* ---------- Tabs ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  function showTab(name, focus) {
    if (!tabs.some(function (t) { return t.dataset.tab === name; })) name = "nefes";
    tabs.forEach(function (t) {
      var active = t.dataset.tab === name;
      t.setAttribute("aria-selected", String(active));
      t.tabIndex = active ? 0 : -1;
      $("panel-" + t.dataset.tab).hidden = !active;
      if (active && focus) t.focus();
    });
    if (name !== "nefes" && breath.state === "running") pauseBreath();
    if (name === "istatistik") renderStats();
    history.replaceState(null, "", "#" + name);
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { showTab(t.dataset.tab); });
    t.addEventListener("keydown", function (e) {
      var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      showTab(tabs[(i + step + tabs.length) % tabs.length].dataset.tab, true);
    });
  });

  /* ---------- Breathing ---------- */
  var PATTERNS = {
    box: { name: "Kutu nefesi 4-4-4-4", note: "Dengeli ritim; sınav ya da toplantı öncesi toparlanmak için.", steps: [4, 4, 4, 4] },
    "478": { name: "4-7-8 nefesi", note: "Yavaşlamak ve gevşemek için; yeni başlıyorsan 4 turla sınırla.", steps: [4, 7, 8, 0] },
    exhale: { name: "Uzun nefes verme 4-6", note: "Nefes tutmadan, verişi uzatarak sakinleşme. Başlamak için en kolayı.", steps: [4, 0, 6, 0] },
    custom: { name: "Kendi düzenim", note: "Saniyeleri kendin belirle.", steps: null }
  };
  var PHASES = [
    { name: "Nefes al", freq: 440 },
    { name: "Tut", freq: 392 },
    { name: "Nefes ver", freq: 329.63 },
    { name: "Bekle", freq: 293.66 }
  ];
  var PREP = 3;
  var breath = { state: "idle", elapsed: 0, last: 0, frame: 0, steps: [], cycles: 0, phase: -2 };
  var wakeLock = null;

  function patternId() { return document.querySelector('input[name="pattern"]:checked').value; }
  function currentSteps() {
    var id = patternId();
    if (id !== "custom") return PATTERNS[id].steps;
    var c = custom();
    return [c[0], c[1], c[2], c[3]];
  }
  function custom() {
    return [clamp($("cIn").value, 2, 12, 4), clamp($("cHold1").value, 0, 12, 0), clamp($("cOut").value, 2, 15, 6), clamp($("cHold2").value, 0, 12, 0)];
  }
  function plannedCycles(steps) {
    var value = $("breathLength").value;
    var len = steps.reduce(function (a, b) { return a + b; }, 0);
    return value.charAt(0) === "c" ? Number(value.slice(1)) : Math.ceil((Number(value.slice(1)) * 60) / len);
  }
  function renderBreathInfo() {
    var steps = currentSteps();
    var cycles = plannedCycles(steps);
    var total = cycles * steps.reduce(function (a, b) { return a + b; }, 0);
    $("breathInfo").textContent = cycles + " tur · yaklaşık " + formatClock(total) + " · " +
      steps.map(function (s, i) { return s ? PHASES[i].name.toLocaleLowerCase("tr-TR") + " " + s + " sn" : ""; }).filter(Boolean).join(", ");
  }
  function setOrb(scale) { $("orb").style.transform = "scale(" + (prefs.calm ? 0.85 : scale) + ")"; }
  function lockSettings(locked) {
    document.querySelectorAll('input[name="pattern"], #breathLength, #customFields input').forEach(function (el) { el.disabled = locked; });
    $("breathStop").disabled = !locked;
  }
  function requestWake() {
    if (!navigator.wakeLock) return;
    navigator.wakeLock.request("screen").then(function (lock) {
      if (breath.state === "running") wakeLock = lock; else lock.release();
    }, function () {});
  }
  function releaseWake() { if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; } }

  function runBreath() {
    breath.state = "running";
    breath.last = performance.now();
    $("breathStart").textContent = "Duraklat";
    lockSettings(true);
    requestWake();
    breath.frame = requestAnimationFrame(breathTick);
  }
  function startBreath() {
    breath.steps = currentSteps();
    breath.cycles = plannedCycles(breath.steps);
    breath.elapsed = 0;
    breath.phase = -2;
    runBreath();
  }
  function pauseBreath() {
    cancelAnimationFrame(breath.frame);
    breath.state = "paused";
    $("breathStart").textContent = "Devam et";
    $("phaseName").textContent = "Duraklatıldı";
    $("phaseLive").textContent = "Duraklatıldı";
    breath.phase = -2;
    releaseWake();
  }
  function stopBreath(completed) {
    cancelAnimationFrame(breath.frame);
    var done = Math.max(0, breath.elapsed - PREP);
    var cycleLen = breath.steps.reduce(function (a, b) { return a + b; }, 0);
    if (completed) done = breath.cycles * cycleLen;
    if (breath.state !== "idle" && done >= 10) {
      addStats({ breathSec: Math.round(done), breaths: completed || done >= 30 ? 1 : 0 });
    }
    breath.state = "idle";
    breath.elapsed = 0;
    releaseWake();
    lockSettings(false);
    $("breathStart").textContent = "Başla";
    $("phaseName").textContent = completed ? "Tamamlandı" : "Hazır";
    $("phaseCount").textContent = "";
    $("phaseLive").textContent = completed ? "Egzersiz tamamlandı" : "Egzersiz bitirildi";
    setOrb(0.5);
    if (completed) chime();
  }
  function breathTick(now) {
    breath.elapsed += Math.max(0, now - breath.last) / 1000;
    breath.last = now;
    if (breath.elapsed < PREP) {
      $("phaseName").textContent = "Hazırlan";
      $("phaseCount").textContent = String(Math.ceil(PREP - breath.elapsed));
      setOrb(0.5);
      breath.frame = requestAnimationFrame(breathTick);
      return;
    }
    var steps = breath.steps;
    var cycleLen = steps.reduce(function (a, b) { return a + b; }, 0);
    var t = breath.elapsed - PREP;
    if (t >= breath.cycles * cycleLen) { stopBreath(true); return; }
    var cycle = Math.floor(t / cycleLen);
    var inCycle = t % cycleLen;
    var index = 0;
    while (inCycle >= steps[index]) { inCycle -= steps[index]; index++; }
    var progress = inCycle / steps[index];
    var eased = 0.5 - Math.cos(Math.PI * progress) / 2;
    var scale = index === 0 ? 0.5 + 0.5 * eased : index === 1 ? 1 : index === 2 ? 1 - 0.5 * eased : 0.5;
    setOrb(scale);
    $("phaseCount").textContent = String(Math.ceil(steps[index] - inCycle));
    var phaseKey = cycle * 4 + index;
    if (phaseKey !== breath.phase) {
      breath.phase = phaseKey;
      $("phaseName").textContent = PHASES[index].name;
      $("phaseLive").textContent = PHASES[index].name;
      $("breathInfo").textContent = "Tur " + (cycle + 1) + " / " + breath.cycles;
      tone(PHASES[index].freq, 0.8);
    }
    breath.frame = requestAnimationFrame(breathTick);
  }

  function initBreathing() {
    var saved = load("breath", {});
    var chosen = PATTERNS[saved.pattern] ? saved.pattern : "exhale";
    $("patternList").innerHTML = Object.keys(PATTERNS).sort(function (a, b) {
      var order = ["box", "478", "exhale", "custom"];
      return order.indexOf(a) - order.indexOf(b);
    }).map(function (id) {
      return '<label><input type="radio" name="pattern" value="' + id + '"' + (id === chosen ? " checked" : "") + "><span>" +
        PATTERNS[id].name + "<span>" + PATTERNS[id].note + "</span></span></label>";
    }).join("");
    if (saved.custom) ["cIn", "cHold1", "cOut", "cHold2"].forEach(function (id, i) { $(id).value = saved.custom[i]; });
    $("breathLength").value = saved.length || "m3";
    if (!$("breathLength").value) $("breathLength").value = "m3";

    function changed(event) {
      var target = event && event.target;
      if (target && target.name === "pattern" && target.value === "478") $("breathLength").value = "c4";
      $("customFields").hidden = patternId() !== "custom";
      save("breath", { pattern: patternId(), length: $("breathLength").value, custom: custom() });
      $("phaseName").textContent = "Hazır";
      renderBreathInfo();
    }
    $("patternList").addEventListener("change", changed);
    $("breathLength").addEventListener("change", changed);
    $("customFields").addEventListener("change", function () {
      custom().forEach(function (v, i) { $(["cIn", "cHold1", "cOut", "cHold2"][i]).value = v; });
      changed();
    });
    $("customFields").hidden = chosen !== "custom";
    renderBreathInfo();

    $("breathStart").addEventListener("click", function () {
      unlockAudio();
      if (breath.state === "idle") startBreath();
      else if (breath.state === "running") pauseBreath();
      else runBreath();
    });
    $("breathStop").addEventListener("click", function () { stopBreath(false); renderBreathInfo(); });

    $("soundToggle").checked = prefs.sound;
    $("soundToggle").addEventListener("change", function () {
      prefs.sound = this.checked;
      save("prefs", prefs);
      if (prefs.sound) { unlockAudio(); tone(440, 0.6); }
    });
    $("calmToggle").checked = prefs.calm;
    $("calmToggle").addEventListener("change", function () {
      prefs.calm = this.checked;
      save("prefs", prefs);
      setOrb(0.5);
    });
    setOrb(0.5);
    // Animation frames stop in hidden tabs, so pause instead of jumping ahead.
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && breath.state === "running") pauseBreath();
    });
  }

  /* ---------- Exercises ---------- */
  function figure(inner) {
    return '<svg viewBox="0 0 200 140" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect width="200" height="140" rx="16" fill="#34D399" opacity=".13"/>' + inner + "</svg>";
  }
  var BODY = 'stroke="#059669" stroke-width="7"';
  var ARROW = 'stroke="#F59E0B" stroke-width="4"';
  var EXERCISES = [
    {
      id: "eyes", title: "Göz: 20-20-20", short: "Ekrandan uzaklaş, gözlerini dinlendir.",
      steps: ["Yaklaşık 6 metre (20 feet) uzaktaki bir noktaya bak.", "En az 20 saniye oraya bakmayı sürdür.", "Kalan sürede birkaç kez yavaşça göz kırp ve gözlerini kapatıp dinlendir."],
      art: figure('<path d="M24 70q40-38 80 0q-40 38-80 0z" ' + BODY + '/><circle cx="64" cy="70" r="13" fill="#059669"/><path d="M112 70h42M144 60l12 10-12 10" ' + ARROW + '/><path d="M168 98l12-46 12 46z" fill="#059669"/><path d="M180 98v14" ' + BODY + "/>")
    },
    {
      id: "neck", title: "Boyun yana esnetme", short: "Boyundaki gerginliği yumuşakça azalt.",
      steps: ["Dik otur, omuzlarını serbest bırak.", "Başını yavaşça sağa, kulağın omzuna yaklaşacak şekilde eğ; 15–20 saniye bekle.", "Ortaya dön ve sol tarafa tekrarla. Başını daire çizerek hızla çevirme."],
      art: figure('<circle cx="116" cy="44" r="19" fill="#059669"/><path d="M100 70l8-10M100 70v56M56 90q44-34 88 0" ' + BODY + '/><path d="M126 16q30 6 32 34M150 42l8 10 8-11" ' + ARROW + "/>")
    },
    {
      id: "shoulders", title: "Omuz yuvarlama", short: "Kambur durmaya karşı omuzları çalıştır.",
      steps: ["Kollarını yanlara serbest bırak.", "Omuzlarını kulaklarına doğru kaldır, geriye ve aşağıya doğru yuvarla.", "Yavaşça 10 kez geriye, sonra 5 kez öne tekrarla."],
      art: figure('<circle cx="100" cy="36" r="18" fill="#059669"/><path d="M100 60v66M62 78q38-22 76 0M62 78l-8 46M138 78l8 46" ' + BODY + '/><path d="M46 70a18 18 0 1 1 6 16M40 62l5 10 10-4M154 70a18 18 0 1 0-6 16M160 62l-5 10-10-4" ' + ARROW + "/>")
    },
    {
      id: "chest", title: "Göğüs açma", short: "Ekrana eğilmenin tersi yönde esne.",
      steps: ["Ayağa kalk ya da sandalyenin ucuna otur.", "Ellerini belinin arkasında birleştir ya da kollarını iki yana geriye doğru aç.", "Göğsünü hafifçe öne ver, normal nefes alarak 20 saniye bekle; 2 kez tekrarla."],
      art: figure('<circle cx="100" cy="34" r="17" fill="#059669"/><path d="M100 56v48M100 104l-16 28M100 104l16 28M100 66L68 76 40 62M100 66l32 10 28-14" ' + BODY + '/><path d="M44 92L20 84M26 78l-9 6 6 9M156 92l24-8M174 78l9 6-6 9" ' + ARROW + "/>")
    },
    {
      id: "wrists", title: "Bilek esnetme", short: "Klavye ve fareden yorulan eller için.",
      steps: ["Bir kolunu öne uzat, avucun ileri baksın, parmakların yukarıda.", "Diğer elinle parmaklarını nazikçe kendine doğru çek; 15 saniye bekle.", "Parmakları aşağı çevirip tekrarla, sonra diğer ele geç."],
      art: figure('<path d="M20 92h90M112 92V40M126 92V48M140 92V56M112 92h28" ' + BODY + '/><path d="M164 44q-22-20-40-16M134 20l-12 9 11 10" ' + ARROW + "/>")
    },
    {
      id: "stand", title: "Ayağa kalk ve uzan", short: "Uzun oturmayı böl, kan dolaşımını canlandır.",
      steps: ["Sandalyeden kalk, ayaklarını kalça genişliğinde aç.", "Kollarını yukarı uzatıp boyunu uzatır gibi esne; 10 saniye tut.", "Birkaç adım yürü ya da yerinde say, bir bardak su iç."],
      art: figure('<circle cx="100" cy="46" r="15" fill="#059669"/><path d="M100 66v40M100 106l-18 28M100 106l18 28M100 74L76 52l4-32M100 74l24-22-4-32" ' + BODY + '/><path d="M52 58V22M44 30l8-10 8 10M148 58V22M140 30l8-10 8 10" ' + ARROW + "/>")
    }
  ];
  var ex = { current: null, running: false, endAt: 0, timer: 0 };
  var EX_SECONDS = 60;

  function openExercise(id) {
    ex.current = EXERCISES.filter(function (e) { return e.id === id; })[0];
    resetExercise();
    $("exTitle").textContent = ex.current.title;
    $("exArt").innerHTML = ex.current.art;
    $("exSteps").innerHTML = ex.current.steps.map(function (s) { return "<li>" + s + "</li>"; }).join("");
    if (!$("exDialog").open) $("exDialog").showModal();
    $("exStart").focus();
  }
  function resetExercise() {
    clearInterval(ex.timer);
    ex.running = false;
    $("exClock").textContent = formatClock(EX_SECONDS);
    $("exBar").style.width = "0";
    $("exStatus").textContent = "";
    $("exStart").textContent = "Başla";
    $("exStart").disabled = false;
  }
  function exerciseTick() {
    var left = (ex.endAt - Date.now()) / 1000;
    $("exClock").textContent = formatClock(left);
    $("exBar").style.width = Math.min(100, (1 - left / EX_SECONDS) * 100) + "%";
    if (left > 0) return;
    clearInterval(ex.timer);
    ex.running = false;
    $("exStatus").textContent = "Harika, mola tamamlandı.";
    $("exStart").textContent = "Tamamlandı";
    addStats({ micro: 1 });
    chime();
  }
  function initExercises() {
    $("exerciseList").innerHTML = EXERCISES.map(function (e) {
      return '<article class="card ex-card"><div class="ex-art">' + e.art + "</div><h2>" + e.title + '</h2><p class="muted small">' + e.short +
        '</p><button type="button" class="btn ghost small-btn" data-ex="' + e.id + '" aria-label="' + e.title + ' molasını aç">1 dakika uygula</button></article>';
    }).join("");
    $("exerciseList").addEventListener("click", function (e) {
      var button = e.target.closest("[data-ex]");
      if (button) openExercise(button.dataset.ex);
    });
    $("exStart").addEventListener("click", function () {
      unlockAudio();
      ex.running = true;
      ex.endAt = Date.now() + EX_SECONDS * 1000;
      this.disabled = true;
      this.textContent = "Sürüyor…";
      $("exStatus").textContent = "Adımları sakince uygula.";
      ex.timer = setInterval(exerciseTick, 250);
    });
    $("exClose").addEventListener("click", function () { $("exDialog").close(); });
    $("exDialog").addEventListener("close", resetExercise);
  }
  function nextExercise() {
    var i = load("exerciseIndex", 0) % EXERCISES.length;
    save("exerciseIndex", i + 1);
    return EXERCISES[i];
  }

  /* ---------- Work / break timer ---------- */
  var MODE_NAMES = { work: "Çalışma", short: "Kısa mola", long: "Uzun mola" };
  var SETTING_FIELDS = { work: ["sWork", 1, 180, 25], short: ["sShort", 1, 60, 5], long: ["sLong", 1, 90, 15], every: ["sEvery", 2, 12, 4] };
  var settings = Object.assign({ work: 25, short: 5, long: 15, every: 4, micro: 20, auto: false }, load("settings", {}));
  var timer = load("timer", null);

  function modeSeconds(mode) { return settings[mode] * 60; }
  function freshTimer(mode, round) {
    return { mode: mode, status: "idle", total: modeSeconds(mode), remaining: modeSeconds(mode), endAt: 0, round: round || 0, microMark: 1 };
  }
  if (!timer || !MODE_NAMES[timer.mode]) timer = freshTimer("work", 0);

  function remainingNow() { return timer.status === "running" ? Math.max(0, (timer.endAt - Date.now()) / 1000) : timer.remaining; }
  function saveTimer() { save("timer", timer); }

  var baseTitle = document.title;
  var shown = "";
  function renderTimer() {
    var left = remainingNow();
    var text = formatClock(left);
    var signature = text + timer.mode + timer.status + timer.round;
    if (signature === shown) return;
    shown = signature;
    $("clock").textContent = text;
    $("modePill").textContent = MODE_NAMES[timer.mode];
    $("timerBar").style.width = (1 - left / timer.total) * 100 + "%";
    $("timerStart").textContent = timer.status === "running" ? "Duraklat" : timer.status === "paused" ? "Devam et" :
      timer.mode === "work" ? "Başlat" : "Molayı başlat";
    $("roundInfo").textContent = "Tamamlanan tur: " + timer.round + " · Uzun mola her " + settings.every + " turda bir";
    var active = timer.status !== "idle";
    $("tabClock").textContent = active ? text : "";
    document.title = active ? text + " · " + MODE_NAMES[timer.mode] : baseTitle;
  }

  var noticeHandler = null;
  function showNotice(text, actionLabel, handler) {
    $("noticeText").textContent = text;
    $("noticeAction").hidden = !actionLabel;
    $("noticeAction").textContent = actionLabel || "";
    noticeHandler = handler || null;
    $("notice").hidden = false;
  }
  function hideNotice() { $("notice").hidden = true; }

  function startTimer() {
    timer.status = "running";
    timer.endAt = Date.now() + timer.remaining * 1000;
    saveTimer();
    renderTimer();
  }
  function pauseTimer() {
    timer.remaining = remainingNow();
    timer.status = "paused";
    saveTimer();
    renderTimer();
  }
  function creditFocus(seconds, finished) {
    if (timer.mode !== "work" || seconds < 1) return;
    addStats({ focusSec: Math.round(seconds), rounds: finished ? 1 : 0 });
  }
  function advance(finished) {
    var round = timer.round;
    var next = "work";
    if (timer.mode === "work") {
      if (finished) round += 1;
      next = finished && round % settings.every === 0 ? "long" : "short";
    }
    timer = freshTimer(next, round);
    saveTimer();
    shown = "";
  }
  function completePhase() {
    var finishedMode = timer.mode;
    creditFocus(timer.total, true);
    advance(true);
    var message = finishedMode === "work"
      ? "Çalışma turu bitti. Şimdi " + MODE_NAMES[timer.mode].toLocaleLowerCase("tr-TR") + " zamanı."
      : "Mola bitti. Yeni çalışma turuna hazır mısın?";
    if (settings.auto) startTimer(); else renderTimer();
    chime();
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(200);
    notify("Nefes ve Mola Asistanı", message);
    var label = settings.auto ? "" : timer.mode === "work" ? "Çalışmaya başla" : "Molayı başlat";
    showNotice(message, label, function () { unlockAudio(); startTimer(); });
  }
  function checkTimer() {
    if (timer.status !== "running") return;
    // Another open tab may already have handled this phase.
    var stored = load("timer", null);
    if (stored && (stored.endAt !== timer.endAt || stored.status !== timer.status)) {
      timer = stored;
      shown = "";
      renderTimer();
      return;
    }
    var left = remainingNow();
    if (left <= 0) { completePhase(); return; }
    var every = settings.micro * 60;
    var elapsed = timer.total - left;
    if (timer.mode === "work" && every > 0 && elapsed >= timer.microMark * every) {
      timer.microMark = Math.floor(elapsed / every) + 1;
      saveTimer();
      if (left > 60) suggestMicroBreak();
    }
    renderTimer();
  }
  function suggestMicroBreak() {
    var suggestion = nextExercise();
    var message = "1 dakikalık mikro mola: " + suggestion.title;
    tone(659.25, 0.8);
    notify("Mikro mola zamanı", suggestion.title + " — " + suggestion.short);
    showNotice(message, "Uygula", function () { openExercise(suggestion.id); });
  }

  function startTicker() {
    // A worker keeps ticking more reliably than the page itself in background tabs.
    try {
      var url = URL.createObjectURL(new Blob(["setInterval(function(){postMessage(0)},250)"], { type: "text/javascript" }));
      var worker = new Worker(url);
      worker.onmessage = checkTimer;
    } catch (e) {
      setInterval(checkTimer, 250);
    }
    document.addEventListener("visibilitychange", checkTimer);
  }

  function fillSettings() {
    Object.keys(SETTING_FIELDS).forEach(function (k) { $(SETTING_FIELDS[k][0]).value = settings[k]; });
    $("sMicro").value = String(settings.micro);
    $("sAuto").checked = settings.auto;
  }
  function applySettings() {
    Object.keys(SETTING_FIELDS).forEach(function (k) {
      var f = SETTING_FIELDS[k];
      settings[k] = clamp($(f[0]).value, f[1], f[2], f[3]);
    });
    settings.micro = Number($("sMicro").value);
    settings.auto = $("sAuto").checked;
    save("settings", settings);
    if (timer.status === "idle") { timer = freshTimer(timer.mode, timer.round); saveTimer(); }
    else if (settings.micro) timer.microMark = Math.floor((timer.total - remainingNow()) / (settings.micro * 60)) + 1;
    fillSettings();
    shown = "";
    renderTimer();
  }

  function initTimer() {
    fillSettings();
    ["sWork", "sShort", "sLong", "sEvery", "sMicro", "sAuto"].forEach(function (id) { $(id).addEventListener("change", applySettings); });
    document.querySelectorAll("[data-preset]").forEach(function (button) {
      button.addEventListener("click", function () {
        var v = button.dataset.preset.split(",");
        ["sWork", "sShort", "sLong", "sEvery"].forEach(function (id, i) { $(id).value = v[i]; });
        applySettings();
      });
    });
    $("timerStart").addEventListener("click", function () {
      unlockAudio();
      hideNotice();
      if (timer.status === "running") pauseTimer(); else startTimer();
    });
    $("timerSkip").addEventListener("click", function () {
      hideNotice();
      creditFocus(timer.total - remainingNow(), false);
      advance(false);
      renderTimer();
    });
    $("timerReset").addEventListener("click", function () {
      hideNotice();
      creditFocus(timer.total - remainingNow(), false);
      timer = freshTimer("work", 0);
      saveTimer();
      shown = "";
      renderTimer();
    });
    $("taskInput").value = load("task", "");
    $("taskInput").addEventListener("input", function () { save("task", this.value); });
    $("noticeClose").addEventListener("click", hideNotice);
    $("noticeAction").addEventListener("click", function () {
      var handler = noticeHandler;
      hideNotice();
      if (handler) handler();
    });
    $("notifyBtn").addEventListener("click", function () {
      if (Notification.permission === "granted") {
        prefs.notify = prefs.notify === false;
        save("prefs", prefs);
        renderNotifyState();
      } else {
        Notification.requestPermission().then(function () {
          prefs.notify = true;
          save("prefs", prefs);
          renderNotifyState();
        });
      }
    });
    $("notifyTest").addEventListener("click", function () {
      unlockAudio();
      chime();
      notify("Nefes ve Mola Asistanı", "Bildirimler çalışıyor.");
      showNotice(prefs.sound ? "Deneme uyarısı: ses ve sayfa içi uyarı çalışıyor." :
        "Deneme uyarısı. Ses duymak için Nefes sekmesinden \"Yumuşak sesler\" seçeneğini aç.");
    });
    window.addEventListener("storage", function (e) {
      if (e.key !== PREFIX + "timer") return;
      var stored = load("timer", null);
      if (stored) { timer = stored; shown = ""; renderTimer(); }
    });
    renderNotifyState();
    renderTimer();
    checkTimer();
    startTicker();
  }

  function initStats() {
    $("demoBtn").addEventListener("click", function () { demoStats = makeDemoStats(); renderStats(); });
    $("demoExit").addEventListener("click", function () { demoStats = null; renderStats(); });
    $("copyStats").addEventListener("click", function () {
      Lab.copy(statsText()).then(function (ok) { $("statMsg").textContent = ok ? "Özet panoya kopyalandı." : "Kopyalanamadı. CSV indirmeyi deneyebilirsin."; });
    });
    $("csvStats").addEventListener("click", function () {
      Lab.download("nefes-mola-istatistik.csv", statsCsv(), "text/csv;charset=utf-8");
    });
    $("clearStats").addEventListener("click", function () {
      if (!window.confirm("Tüm istatistik kayıtları silinsin mi?")) return;
      demoStats = null;
      save("stats", {});
      renderStats();
      $("statMsg").textContent = "Kayıtlar silindi.";
    });
    renderStats();
  }

  initBreathing();
  initExercises();
  initTimer();
  initStats();
  showTab(location.hash.slice(1) || "nefes");
  window.addEventListener("hashchange", function () { showTab(location.hash.slice(1)); });
})();
