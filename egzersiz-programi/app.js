(function () {
  "use strict";
  var SLUG = "egzersiz-programi";
  var KEY = "lab:" + SLUG + ":";
  var DISCLAIMER = "Genel bilgilendirme amaçlıdır, tıbbi öneri değildir. Sağlık sorunun varsa doktoruna danış; ağrı olursa dur.";
  var WEEKDAYS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
  var DAY_NAMES = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
  var RED_FLAGS = /(göğ(üs|s)[a-zçğıöşü]*\s*(ağrı|sıkış|baskı)|göğsüm|kalp|bayıl|tansiyon|hamile|gebe|ameliyat|fıtık|kırık|nefes darlı)/i;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return Lab.esc(s); };

  // ---------- storage ----------
  function load(name, fallback) {
    try { var v = JSON.parse(localStorage.getItem(KEY + name)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function save(name, value) {
    try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }

  var state = { plan: load("plan", null), log: load("log", {}), checks: load("checks", {}), sound: load("sound", true) };

  // ---------- dates and streak ----------
  function dateKey(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function monday(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }
  function weekKey() { return dateKey(monday(new Date())); }
  function weekEntry(key) { return state.log[key] || { target: 0, done: {} }; }
  function weekMet(key) {
    var w = weekEntry(key);
    return w.target > 0 && Object.keys(w.done).length >= w.target;
  }
  // Consecutive weeks that reached the target. An unfinished current week does not break the streak.
  function streak() {
    var cursor = monday(new Date()), count = 0;
    if (weekMet(dateKey(cursor))) count++;
    cursor.setDate(cursor.getDate() - 7);
    while (weekMet(dateKey(cursor))) { count++; cursor.setDate(cursor.getDate() - 7); }
    return count;
  }
  function isDone(i) { return !!weekEntry(weekKey()).done[i]; }
  function setDone(i, done) {
    var k = weekKey(), w = weekEntry(k);
    w.target = state.plan.days.length;
    if (done) w.done[i] = dateKey(new Date()); else delete w.done[i];
    state.log[k] = w;
    save("log", state.log);
  }
  function dayChecks(i) {
    var k = weekKey();
    if (state.checks.week !== k) state.checks = { week: k, days: {} };
    return state.checks.days[i] || (state.checks.days[i] = {});
  }

  // ---------- plan normalisation ----------
  function text(v, max) { return String(v == null ? "" : v).trim().slice(0, max || 240); }
  function num(v, min, max, def) {
    var n = Math.round(Number(v));
    return isFinite(n) && n >= min ? Math.min(n, max) : def;
  }
  function list(v) { return Array.isArray(v) ? v.filter(Boolean) : []; }
  function moves(v) {
    return list(v).slice(0, 6).map(function (m) {
      return { name: text(m.name, 80), seconds: num(m.seconds, 5, 600, 30), cue: text(m.cue) };
    }).filter(function (m) { return m.name; });
  }
  function normalize(raw, days) {
    var sessions = list(raw && raw.sessions).slice(0, 6).map(function (s) {
      return {
        name: text(s.name, 80) || "Antrenman",
        focus: text(s.focus, 120),
        exercises: list(s.exercises).slice(0, 8).map(function (e) {
          var seconds = num(e.seconds, 5, 1800, 0);
          return {
            name: text(e.name, 80), sets: num(e.sets, 1, 8, 1), seconds: seconds,
            reps: seconds ? "" : text(e.reps, 40) || "10", rest: num(e.rest, 0, 300, 30),
            cue: text(e.cue), easier: text(e.easier, 160), harder: text(e.harder, 160),
          };
        }).filter(function (e) { return e.name; }),
      };
    }).filter(function (s) { return s.exercises.length; });
    if (!sessions.length) throw new Error("Yapay zekâ geçerli bir plan üretemedi, tekrar dene.");
    var schedule = list([].concat(raw.schedule).map(function (x) { return String(x); }));
    var out = [];
    for (var i = 0; i < days; i++) {
      var idx = Number(schedule[i]);
      out.push(schedule[i] !== undefined && sessions[idx] ? idx : i % sessions.length);
    }
    return {
      title: text(raw.title, 100) || "Haftalık planın", summary: text(raw.summary, 500),
      warmup: moves(raw.warmup), cooldown: moves(raw.cooldown), sessions: sessions, days: out,
      tips: list(raw.tips).slice(0, 5).map(function (t) { return text(t, 240); }),
    };
  }

  // ---------- timer steps ----------
  function buildSteps(plan, session) {
    var steps = [];
    function prep(name, cue) { steps.push({ type: "prep", phase: "Hazırlan", name: name, seconds: 8, cue: cue }); }
    plan.warmup.forEach(function (m) { prep(m.name, m.cue); steps.push({ type: "work", phase: "Isınma", name: m.name, seconds: m.seconds, cue: m.cue }); });
    session.exercises.forEach(function (e, ei) {
      prep(e.name, e.cue);
      for (var s = 1; s <= e.sets; s++) {
        steps.push({ type: "work", phase: "Çalış · Set " + s + "/" + e.sets, name: e.name, seconds: e.seconds, reps: e.reps, cue: e.cue, exercise: ei, lastSet: s === e.sets });
        var last = s === e.sets && ei === session.exercises.length - 1;
        if (e.rest && !last) steps.push({ type: "rest", phase: "Dinlen", name: "Nefeslen", seconds: e.rest, cue: "" });
      }
    });
    plan.cooldown.forEach(function (m) { prep(m.name, m.cue); steps.push({ type: "work", phase: "Soğuma", name: m.name, seconds: m.seconds, cue: m.cue }); });
    return steps;
  }
  function estimateMinutes(plan, session) {
    var total = buildSteps(plan, session).reduce(function (sum, s) { return sum + (s.seconds || 40); }, 0);
    return Math.max(1, Math.round(total / 60));
  }

  // ---------- rendering ----------
  function dose(e) {
    return e.sets + " set × " + (e.seconds ? e.seconds + " sn" : e.reps + " tekrar") + (e.rest ? " · " + e.rest + " sn dinlenme" : "");
  }
  function moveList(title, items) {
    if (!items.length) return "";
    return "<details><summary>" + title + " (" + items.length + " hareket)</summary>" + items.map(function (m) {
      return "<p><strong>" + esc(m.name) + "</strong> · " + m.seconds + " sn<br>" + esc(m.cue) + "</p>";
    }).join("") + "</details>";
  }
  function weekday(i) {
    var map = WEEKDAYS[state.plan.days.length];
    return map ? DAY_NAMES[map[i]] : "Gün " + (i + 1);
  }
  function renderStats() {
    var box = $("stats");
    box.hidden = !state.plan;
    if (!state.plan) return;
    var done = Object.keys(weekEntry(weekKey()).done).length;
    var total = Object.keys(state.log).reduce(function (s, k) { return s + Object.keys(state.log[k].done).length; }, 0);
    box.innerHTML = '<div class="stat"><b>' + done + "/" + state.plan.days.length + "</b>bu hafta</div>" +
      '<div class="stat"><b>🔥 ' + streak() + "</b>haftalık seri</div>" +
      '<div class="stat"><b>' + total + "</b>toplam antrenman</div>";
  }
  function renderPlan() {
    var p = state.plan, box = $("plan");
    renderStats();
    if (!p) { box.innerHTML = '<div class="card muted">Henüz bir planın yok. Formu doldurup “Planımı oluştur” düğmesine bas veya hazır örneği incele.</div>'; return; }
    var cards = p.days.map(function (sessionIndex, i) {
      var s = p.sessions[sessionIndex], checks = dayChecks(i), done = isDone(i);
      return '<article class="card day' + (done ? " done" : "") + '" data-day="' + i + '">' +
        '<span class="pill">' + weekday(i) + " · yaklaşık " + estimateMinutes(p, s) + " dk</span>" + (done ? ' <span class="pill">✓ Tamamlandı</span>' : "") +
        "<h3>" + esc(s.name) + '</h3><div class="small muted">' + esc(s.focus) + "</div>" +
        moveList("Isınma", p.warmup) +
        '<ul class="exercises">' + s.exercises.map(function (e, j) {
          return '<li class="exercise"><label><input type="checkbox" data-check="' + j + '"' + (checks[j] ? " checked" : "") + '><span><span class="ex-name">' + esc(e.name) + '</span><span class="ex-dose">' + esc(dose(e)) + "</span></span></label>" +
            "<details><summary>Nasıl yapılır?</summary><p>" + esc(e.cue) + "</p>" +
            (e.easier ? "<p><strong>Daha kolay:</strong> " + esc(e.easier) + "</p>" : "") +
            (e.harder ? "<p><strong>Daha zor:</strong> " + esc(e.harder) + "</p>" : "") + "</details></li>";
        }).join("") + "</ul>" + moveList("Soğuma", p.cooldown) +
        '<button type="button" class="btn" data-start>▶ Sayaçla başlat</button>' +
        '<button type="button" class="btn ghost" data-done aria-pressed="' + done + '">' + (done ? "İşareti kaldır" : "Antrenmanı tamamladım") + "</button></article>";
    }).join("");
    box.innerHTML = '<div class="card plan-head"><h2>' + esc(p.title) + "</h2><p>" + esc(p.summary) + "</p>" +
      (p.tips.length ? "<ul>" + p.tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
      '<p class="small muted">' + DISCLAIMER + "</p>" +
      '<div class="row export no-print"><button type="button" class="btn ghost" data-export="copy">Kopyala</button><button type="button" class="btn ghost" data-export="txt">.txt indir</button><button type="button" class="btn ghost" data-export="print">Yazdır</button><button type="button" class="btn ghost" data-export="delete">Planı sil</button></div></div>' +
      '<div class="days">' + cards + "</div>";
  }
  // Re-render while keeping keyboard focus on the control that was used.
  function rerender(day, selector) {
    var open = [];
    document.querySelectorAll("#plan details").forEach(function (d, i) { if (d.open) open.push(i); });
    renderPlan();
    var all = document.querySelectorAll("#plan details");
    open.forEach(function (i) { if (all[i]) all[i].open = true; });
    var el = document.querySelector('[data-day="' + day + '"] ' + selector);
    if (el) el.focus({ preventScroll: true });
  }

  function planText() {
    var p = state.plan, out = [p.title, p.summary, ""];
    function addMoves(title, items) {
      if (!items.length) return;
      out.push(title + ":");
      items.forEach(function (m) { out.push("- " + m.name + " (" + m.seconds + " sn): " + m.cue); });
    }
    p.days.forEach(function (si, i) {
      var s = p.sessions[si];
      out.push("=== " + weekday(i) + ": " + s.name + " ===");
      addMoves("Isınma", p.warmup);
      s.exercises.forEach(function (e, j) {
        out.push((j + 1) + ". " + e.name + " | " + dose(e));
        out.push("   " + e.cue);
        if (e.easier) out.push("   Daha kolay: " + e.easier);
        if (e.harder) out.push("   Daha zor: " + e.harder);
      });
      addMoves("Soğuma", p.cooldown);
      out.push("");
    });
    p.tips.forEach(function (t) { out.push("* " + t); });
    out.push("", DISCLAIMER);
    return out.join("\n");
  }

  // ---------- sound ----------
  var audio = null;
  function initAudio() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!audio && Ctx) audio = new Ctx();
      if (audio && audio.state === "suspended") audio.resume();
    } catch (e) { audio = null; }
  }
  function beep(freq, duration, delay) {
    if (!state.sound || !audio) return;
    var t = audio.currentTime + (delay || 0), osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain); gain.connect(audio.destination);
    osc.start(t); osc.stop(t + duration + 0.05);
  }

  // ---------- timer ----------
  var run = null, wakeLock = null;
  function clockText(sec) { return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); }
  function keepAwake() {
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (l) {
      if (run) wakeLock = l; else l.release();
    }).catch(function () {});
  }
  function releaseAwake() { if (wakeLock) wakeLock.release().catch(function () {}); wakeLock = null; }

  function startTimer(day) {
    var session = state.plan.sessions[state.plan.days[day]];
    initAudio();
    run = { day: day, steps: buildSteps(state.plan, session), index: 0, worked: 0, paused: false, finished: false, interval: setInterval(tick, 200) };
    $("timer").showModal();
    keepAwake();
    showStep(0);
    $("mainBtn").focus();
  }
  function showStep(i) {
    var s = run.steps[i];
    run.index = i; run.paused = false; run.finished = false;
    run.remaining = s.seconds || 0; run.endAt = Date.now() + run.remaining * 1000; run.startedAt = Date.now();
    var next = run.steps.slice(i + 1).find(function (x) { return x.type === "work"; });
    $("timerCount").textContent = "Adım " + (i + 1) + "/" + run.steps.length;
    $("timerBar").value = i / run.steps.length;
    $("timerPhase").textContent = s.phase;
    $("timerName").textContent = s.name;
    $("timerCue").textContent = s.seconds ? s.cue : "Hedef: " + s.reps + " tekrar. " + s.cue;
    $("timerNext").textContent = next ? "Sıradaki: " + next.name : "Son adım";
    $("prevBtn").hidden = $("skipBtn").hidden = false;
    paintClock();
  }
  function paintClock() {
    var s = run.steps[run.index];
    // Repetition sets have no countdown: show elapsed time until the user confirms.
    $("timerClock").textContent = clockText(s.seconds ? run.remaining : Math.floor((Date.now() - run.startedAt) / 1000));
    $("mainBtn").textContent = !s.seconds ? "✓ Seti bitirdim" : run.paused ? "Devam et" : "Duraklat";
  }
  function tick() {
    if (!run || run.paused || run.finished) return;
    var s = run.steps[run.index];
    if (!s.seconds) { paintClock(); return; }
    var left = Math.max(0, Math.ceil((run.endAt - Date.now()) / 1000));
    if (left === run.remaining) return;
    run.remaining = left;
    if (left === 0) { advance(); return; }
    if (left <= 3) beep(660, 0.15);
    paintClock();
  }
  function advance(skipped) {
    var s = run.steps[run.index];
    if (!skipped && s.type === "work") run.worked++;
    if (!skipped && s.lastSet) { dayChecks(run.day)[s.exercise] = true; save("checks", state.checks); }
    if (run.index + 1 >= run.steps.length) { finish(); return; }
    showStep(run.index + 1);
    beep(run.steps[run.index].type === "work" ? 990 : 520, 0.4);
  }
  function finish() {
    run.finished = true;
    // Skipping through every step must not count as a workout.
    if (run.worked) setDone(run.day, true);
    releaseAwake();
    [660, 880, 1100].forEach(function (f, i) { beep(f, 0.25, i * 0.25); });
    $("timerBar").value = 1;
    $("timerPhase").textContent = "Bitti";
    $("timerName").textContent = run.worked ? "Tebrikler! 🎉" : "Adımlar atlandı";
    $("timerClock").textContent = "✓";
    $("timerCue").textContent = run.worked ? "Antrenman bu haftaya işlendi. Su içmeyi unutma." : "Hiçbir hareket yapılmadığı için antrenman işaretlenmedi.";
    $("timerNext").textContent = "";
    $("mainBtn").textContent = "Plana dön";
    $("prevBtn").hidden = $("skipBtn").hidden = true;
    $("mainBtn").focus();
  }
  function stopTimer() {
    if (!run) return;
    clearInterval(run.interval);
    var day = run.day;
    run = null;
    releaseAwake();
    rerender(day, "[data-start]");
  }

  $("mainBtn").addEventListener("click", function () {
    if (!run) return;
    initAudio();
    if (run.finished) { $("timer").close(); return; }
    var s = run.steps[run.index];
    if (!s.seconds) { advance(); return; }
    if (run.paused) run.endAt = Date.now() + run.remaining * 1000;
    else run.remaining = Math.max(1, Math.ceil((run.endAt - Date.now()) / 1000));
    run.paused = !run.paused;
    paintClock();
  });
  $("skipBtn").addEventListener("click", function () { if (run) advance(true); });
  $("prevBtn").addEventListener("click", function () { if (run) showStep(Math.max(0, run.index - 1)); });
  $("closeBtn").addEventListener("click", function () { $("timer").close(); });
  $("timer").addEventListener("close", stopTimer);
  function paintSound() {
    $("soundBtn").textContent = state.sound ? "🔊 Ses açık" : "🔇 Ses kapalı";
    $("soundBtn").setAttribute("aria-pressed", String(state.sound));
  }
  $("soundBtn").addEventListener("click", function () { state.sound = !state.sound; save("sound", state.sound); paintSound(); initAudio(); beep(880, 0.2); });
  document.addEventListener("visibilitychange", function () { if (run && !run.finished && document.visibilityState === "visible") keepAwake(); });

  // ---------- plan events ----------
  $("plan").addEventListener("change", function (ev) {
    var box = ev.target.closest("[data-check]");
    if (!box) return;
    var day = Number(box.closest("[data-day]").dataset.day), j = Number(box.dataset.check);
    var checks = dayChecks(day);
    checks[j] = box.checked;
    save("checks", state.checks);
    var total = state.plan.sessions[state.plan.days[day]].exercises.length;
    var all = Object.keys(checks).filter(function (k) { return checks[k]; }).length === total;
    if (all && !isDone(day)) {
      setDone(day, true);
      rerender(day, '[data-check="' + j + '"]');
    }
  });
  $("plan").addEventListener("click", function (ev) {
    var btn = ev.target.closest("button");
    if (!btn) return;
    var card = btn.closest("[data-day]"), day = card ? Number(card.dataset.day) : -1;
    if (btn.hasAttribute("data-start")) startTimer(day);
    else if (btn.hasAttribute("data-done")) { setDone(day, !isDone(day)); rerender(day, "[data-done]"); }
    else if (btn.dataset.export === "copy") Lab.copy(planText()).then(function (ok) { btn.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı"; });
    else if (btn.dataset.export === "txt") Lab.download("egzersiz-planim.txt", "\ufeff" + planText());
    else if (btn.dataset.export === "print") window.print();
    else if (btn.dataset.export === "delete" && window.confirm("Planı silmek istiyor musun? Antrenman geçmişin ve serin korunur.")) setPlan(null);
  });

  function setPlan(plan) {
    state.plan = plan;
    state.checks = { week: weekKey(), days: {} };
    save("plan", plan);
    save("checks", state.checks);
    renderPlan();
  }
  function showPlan(plan) {
    setPlan(plan);
    $("stats").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- form ----------
  var FIELDS = ["goal", "level", "days", "minutes", "equipment", "limits"];
  function formValues() {
    var v = {};
    FIELDS.forEach(function (f) { v[f] = $(f).value.trim(); });
    return v;
  }
  function fill(v) { FIELDS.forEach(function (f) { if (v[f] != null) $(f).value = v[f]; }); }

  $("planForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = formValues();
    save("form", v);
    if (RED_FLAGS.test(v.limits) && !window.confirm("Yazdığın durum için egzersize başlamadan önce mutlaka doktor onayı almalısın. Onayın varsa veya alacaksan devam et.")) return;
    var input = "Hedef: " + v.goal + "\nSeviye: " + v.level + "\nHaftalık gün sayısı: " + v.days + "\nGünlük süre (dakika): " + v.minutes +
      "\nEkipman: " + v.equipment + "\nKısıtlar: " + (v.limits || "Belirtilmedi");
    $("loading").hidden = false;
    Lab.busy($("generateBtn"), async function () {
      var raw = await Lab.aiJSON(SLUG, input);
      if (raw && raw.error) throw new Error(text(raw.error, 400));
      showPlan(normalize(raw, Number(v.days)));
    }, $("errorBox")).then(function () { $("loading").hidden = true; });
  });
  $("sampleBtn").addEventListener("click", function () {
    fill({ goal: "Genel sağlık", level: "Başlangıç", days: "3", minutes: "20", equipment: "Yok", limits: "Masa başında çalışıyorum, dizim hassas; zıplamalı hareket istemiyorum." });
  });

  // ---------- demo plan ----------
  function ex(name, sets, reps, seconds, rest, cue, easier, harder) {
    return { name: name, sets: sets, reps: reps, seconds: seconds, rest: rest, cue: cue, easier: easier, harder: harder };
  }
  var DEMO = {
    title: "Örnek plan: 3 gün, ekipmansız başlangıç",
    summary: "Zıplama içermeyen, tüm vücudu çalıştıran hazır bir örnek. Kendi bilgilerinle plan oluşturduğunda bunun yerini alır.",
    warmup: [
      { name: "Yerinde yürüyüş", seconds: 60, cue: "Kollarını da sallayarak rahat tempoda yürü." },
      { name: "Omuz çevirme", seconds: 30, cue: "Omuzlarını geniş daireler çizerek geriye çevir." },
    ],
    sessions: [
      { name: "Tüm vücut A", focus: "Bacak, itiş ve gövde", exercises: [
        ex("Sandalyeye oturup kalkma", 2, "10", 0, 40, "Ağırlığını topuklarına ver, dizlerin ayak ucu yönünde olsun.", "Ellerinle destek al.", "Sandalyeye dokunup hemen kalk."),
        ex("Duvarda şınav", 2, "10", 0, 40, "Baştan topuğa düz bir çizgi koru.", "Duvara daha yakın dur.", "Masa kenarında eğimli şınav yap."),
        ex("Köprü", 2, "12", 0, 30, "Kalçanı sıkarak kaldır, belini aşırı kavislendirme.", "Daha az yükselt.", "Üstte 3 saniye bekle."),
        ex("Kuş-köpek", 2, "", 30, 30, "Karşı kol ve bacağını uzatırken kalçanı sabit tut.", "Yalnızca bacağını uzat.", "Uzatınca 3 saniye bekle."),
      ] },
      { name: "Tüm vücut B", focus: "Denge, sırt ve gövde", exercises: [
        ex("Destekli geri adım", 2, "her bacak 8", 0, 40, "Duvara tutun, gövdeni dik tutarak geriye adım at.", "Adımı kısalt.", "Destek almadan yap."),
        ex("Yüzüstü kol kaldırma", 2, "10", 0, 30, "Kürek kemiklerini birbirine yaklaştır, boynunu uzun tut.", "Kollarını yanda tut.", "Üstte 2 saniye bekle."),
        ex("Dizler üstünde plank", 3, "", 20, 30, "Karnını hafif sık, nefesini tutma.", "Ellerini sandalyeye koy.", "Dizlerini yerden kaldır."),
        ex("Parmak ucunda yükselme", 2, "15", 0, 30, "Yavaş yüksel, daha yavaş in.", "İki elle destek al.", "Tek ayakla yap."),
      ] },
    ],
    schedule: [0, 1, 0],
    cooldown: [
      { name: "Arka bacak esnetme", seconds: 45, cue: "Sırtını düz tutup öne eğil, zorlamadan bekle." },
      { name: "Göğüs esnetme", seconds: 45, cue: "Kapı kenarına ön kolunu koy, hafifçe öne gel." },
    ],
    tips: ["Antrenman günleri arasında mümkünse bir gün dinlen.", "Konuşabileceğin ama şarkı söyleyemeyeceğin tempo iyi bir ölçüdür."],
  };
  $("demoBtn").addEventListener("click", function () {
    $("errorBox").innerHTML = "";
    showPlan(normalize(DEMO, 3));
  });

  fill(load("form", {}));
  paintSound();
  renderPlan();
})();
