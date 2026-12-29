// İş Mülakatı Simülatörü — nejdettut.com Projeler Lab
(function () {
  "use strict";

  var SLUG = "mulakat-simulatoru";
  var TOTAL = 6;
  var TYPES = ["davranışsal", "teknik", "davranışsal", "teknik", "davranışsal", "teknik"];
  var SESSION_KEY = "lab:" + SLUG + ":session";
  var PAST_KEY = "lab:" + SLUG + ":past";
  var SKIPPED = "(Aday bu soruyu cevaplamadan geçti.)";
  var SAMPLE = {
    position: "Ön yüz geliştirici",
    seniority: "Junior (0-2 yıl)",
    sector: "E-ticaret",
    jobAd: "React ve TypeScript bilen, REST API ile çalışmış, erişilebilirlik ve performansa önem veren, ekip çalışmasına yatkın bir ön yüz geliştirici arıyoruz. Git kullanımı şart; test yazma deneyimi tercih sebebidir."
  };

  var $ = function (id) { return document.getElementById(id); };
  var els = {};
  ["setup", "setup-form", "position", "seniority", "sector", "job-ad", "start-btn", "sample-btn", "setup-error", "past", "past-list", "clear-past",
    "interview", "progress", "progress-text", "log", "pending", "pending-text", "interview-error", "answer-form", "answer", "count",
    "mic-status", "mic-btn", "send-btn", "skip-btn", "next-btn", "finish-btn", "quit-btn", "report", "scorecard",
    "download-btn", "copy-btn", "print-btn", "restart-btn"].forEach(function (id) { els[id] = $(id); });

  // state.turns: [{question, type, answer, feedback}]
  var state = null;
  var loading = false;
  var runId = 0; // bumps on quit/restart so late AI answers are ignored

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v || fallback; } catch (e) { return fallback; }
  }
  function store(key, value) {
    try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }
  function save() { store(SESSION_KEY, state); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function str(v) { return typeof v === "string" ? v.trim() : ""; }
  function list(v) { return (Array.isArray(v) ? v : []).map(str).filter(Boolean); }
  function score(v) {
    var n = Number(v);
    if (v === null || v === "" || !isFinite(n)) throw new Error("Karne eksik geldi, tekrar dene.");
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  function answeredCount() { return state.turns.filter(function (t) { return t.answer !== null; }).length; }
  function current() { return state.turns[state.turns.length - 1] || null; }

  /* ---------- AI requests ---------- */

  function setupBlock() {
    var s = state.setup;
    return "Pozisyon: " + s.position + "\nDeneyim: " + s.seniority + "\nSektör: " + s.sector +
      "\nİş ilanı: " + (s.jobAd ? "\n\"\"\"\n" + s.jobAd + "\n\"\"\"" : "(verilmedi)");
  }

  function historyFor(turns) {
    var h = [];
    turns.forEach(function (t) {
      h.push({ role: "assistant", content: t.question });
      h.push({ role: "user", content: t.answer });
    });
    return h;
  }

  async function ask(input, history) {
    var data = await Lab.aiJSON(SLUG, input, { history: history });
    if (!data || typeof data !== "object") throw new Error("Yapay zekânın yanıtı okunamadı, tekrar dene.");
    if (str(data.ret)) throw new Error(str(data.ret));
    return data;
  }

  async function fetchFirstQuestion() {
    var d = await ask("GÖREV: SORU\n" + setupBlock() + "\nSoru numarası: 1/" + TOTAL + "\nSoru türü: " + TYPES[0] + " (ısınma sorusu)", []);
    if (!str(d.soru)) throw new Error("Soru alınamadı, tekrar dene.");
    return str(d.soru);
  }

  // Sends the last answer; returns feedback and (unless last) the next question.
  async function fetchFeedback() {
    var i = state.turns.length - 1;
    var t = state.turns[i];
    var isLast = i + 1 >= TOTAL;
    var input = "GÖREV: " + (isLast ? "SON_GERI_BILDIRIM" : "GERI_BILDIRIM_VE_SORU") + "\n" + setupBlock() +
      "\n\nCevaplanan soru (" + (i + 1) + "/" + TOTAL + "): " + t.question +
      "\nAdayın cevabı:\n\"\"\"\n" + t.answer + "\n\"\"\"" +
      (isLast ? "" : "\n\nSonraki soru numarası: " + (i + 2) + "/" + TOTAL + "\nSonraki soru türü: " + TYPES[i + 1] +
        "\nDaha önce sorulan soruları tekrarlama:\n" + state.turns.map(function (x) { return "- " + x.question; }).join("\n"));
    var d = await ask(input, historyFor(state.turns.slice(0, i)));
    if (!str(d.geri_bildirim) || (!isLast && !str(d.soru))) throw new Error("Yanıt eksik geldi, tekrar dene.");
    return { feedback: str(d.geri_bildirim), next: isLast ? "" : str(d.soru) };
  }

  async function fetchScorecard() {
    var done = state.turns.filter(function (t) { return t.answer !== null; });
    var input = "GÖREV: KARNE\n" + setupBlock() + "\nCevaplanan soru sayısı: " + done.length + "/" + TOTAL + "\n\n" +
      done.map(function (t, i) {
        return "Soru " + (i + 1) + " (" + t.type + "): " + t.question + "\nCevap " + (i + 1) + ":\n\"\"\"\n" + t.answer + "\n\"\"\"";
      }).join("\n\n");
    var d = await ask(input, []);
    var star = d.star || {};
    var weak = d.en_zayif_soru || {};
    return {
      overall: score(d.genel_puan),
      summary: str(d.ozet),
      scores: [
        { label: "İletişim", value: score((d.iletisim || {}).puan), note: str((d.iletisim || {}).yorum) },
        { label: "Derinlik", value: score((d.derinlik || {}).puan), note: str((d.derinlik || {}).yorum) },
        { label: "STAR yapısı", value: score(star.puan), note: str(star.yorum) }
      ],
      strengths: list(d.guclu_yonler),
      improvements: list(d.gelisim_alanlari),
      weakQuestion: str(weak.soru),
      weakReason: str(weak.neden),
      modelAnswer: str(weak.ornek_cevap)
    };
  }

  /* ---------- Rendering ---------- */

  function show(view) {
    ["setup", "interview", "report"].forEach(function (v) {
      els[v].hidden = v !== view;
      var step = $("step-" + v);
      if (v === view) step.setAttribute("aria-current", "step"); else step.removeAttribute("aria-current");
    });
  }

  function setError(box, message, retry) {
    box.innerHTML = "";
    if (!message) return;
    var a = el("div", "alert err", message);
    if (retry) {
      var b = el("button", "btn ghost", "Tekrar dene");
      b.type = "button";
      b.addEventListener("click", retry);
      a.appendChild(document.createElement("br"));
      a.appendChild(b);
    }
    box.appendChild(a);
  }

  function setLoading(on, text) {
    loading = on;
    els.pending.hidden = !on;
    els["pending-text"].textContent = on ? text : "";
    els["start-btn"].disabled = on;
  }

  function bubble(cls, who, text) {
    var b = el("div", "bubble " + cls);
    var head = el("div", "who");
    head.appendChild(el("span", "", who));
    b.appendChild(head);
    b.appendChild(el("div", "", text));
    return b;
  }

  function renderInterview() {
    els.log.innerHTML = "";
    state.turns.forEach(function (t, i) {
      var q = bubble("question", "Mülakatçı · Soru " + (i + 1) + " · " + t.type, t.question);
      if ("speechSynthesis" in window) {
        var s = el("button", "speak", "🔊 Dinle");
        s.type = "button";
        s.addEventListener("click", function () { speak(t.question); });
        q.firstChild.appendChild(s);
      }
      els.log.appendChild(q);
      if (t.answer !== null) els.log.appendChild(bubble("answer", "Sen", t.answer));
      if (t.feedback) els.log.appendChild(bubble("feedback", "💡 Geri bildirim", t.feedback));
    });
    var n = answeredCount();
    els["progress-text"].textContent = n + " / " + TOTAL + " soru cevaplandı";
    els.progress.setAttribute("aria-valuenow", n);
    els.progress.firstElementChild.style.width = (n / TOTAL * 100) + "%";
    var t = current();
    els["answer-form"].hidden = !t || t.answer !== null || loading;
    var lastDone = state.turns.length === TOTAL && t && t.answer !== null && t.feedback;
    els["next-btn"].hidden = !lastDone || loading;
    els["next-btn"].textContent = "Karnemi oluştur";
    els["finish-btn"].hidden = loading || lastDone || n < 1 || (t && t.answer !== null);
  }

  function showLatest() {
    var items = els.log.children;
    if (items.length) items[items.length - 1].scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function renderReport() {
    var r = state.report;
    var box = els.scorecard;
    var h = '<div class="card total"><div class="ring" style="--p:' + r.overall + '" role="img" aria-label="Genel puan 100 üzerinden ' + r.overall + '"><span>' + r.overall + '<small>/ 100</small></span></div>' +
      "<div><h2>Mülakat karnen</h2><p class=\"muted small\">" + Lab.esc(state.setup.position + " · " + state.setup.seniority + " · " + state.setup.sector) + " · " + answeredCount() + "/" + TOTAL + " soru</p><p>" + Lab.esc(r.summary) + "</p></div></div>";
    h += '<div class="card">' + r.scores.map(function (s) {
      return '<div class="score"><div class="row"><strong>' + s.label + "</strong><span>" + s.value + '/100</span></div><div class="bar"><i style="width:' + s.value + '%"></i></div><p class="small muted">' + Lab.esc(s.note) + "</p></div>";
    }).join("") + "</div>";
    function ul(items) { return "<ul>" + items.map(function (x) { return "<li>" + Lab.esc(x) + "</li>"; }).join("") + "</ul>"; }
    h += '<div class="grid grid-2"><div class="card"><h3>✅ Güçlü yönlerin</h3>' + ul(r.strengths) + '</div><div class="card"><h3>🛠️ Gelişim alanların</h3>' + ul(r.improvements) + "</div></div>";
    if (r.modelAnswer) {
      h += '<div class="card"><h3>🎯 En zayıf cevabın için örnek</h3><p><strong>' + Lab.esc(r.weakQuestion) + '</strong></p><p class="muted small">' + Lab.esc(r.weakReason) + '</p><div class="md">' + Lab.md(r.modelAnswer) + '</div><p class="small muted">Örnek cevabı ezberleme; kendi deneyimlerinle uyarla. Köşeli parantezli yerleri gerçek bilgilerinle doldur.</p></div>';
    }
    h += '<div class="card"><h3>Soru soru döküm</h3>' + state.turns.filter(function (t) { return t.answer !== null; }).map(function (t, i) {
      return "<details><summary>" + (i + 1) + ". " + Lab.esc(t.question) + "</summary><p>" + Lab.esc(t.answer) + '</p><p class="small muted">' + Lab.esc(t.feedback || "") + "</p></details>";
    }).join("") + "</div>";
    h += '<p class="small muted">Puanlar yapay zekâ tahminidir; gerçek bir işe alım sonucunu göstermez.</p>';
    box.innerHTML = h;
  }

  function reportMarkdown() {
    var r = state.report, s = state.setup;
    var lines = ["# Mülakat Karnesi", "",
      "- **Pozisyon:** " + s.position, "- **Deneyim:** " + s.seniority, "- **Sektör:** " + s.sector,
      "- **Tarih:** " + new Date(state.finishedAt).toLocaleDateString("tr-TR"),
      "- **Cevaplanan soru:** " + answeredCount() + "/" + TOTAL, "",
      "## Genel puan: " + r.overall + "/100", "", r.summary, ""];
    r.scores.forEach(function (x) { lines.push("- **" + x.label + ":** " + x.value + "/100 — " + x.note); });
    lines.push("", "## Güçlü yönler", "");
    r.strengths.forEach(function (x) { lines.push("- " + x); });
    lines.push("", "## Gelişim alanları", "");
    r.improvements.forEach(function (x) { lines.push("- " + x); });
    if (r.modelAnswer) lines.push("", "## En zayıf soru için örnek cevap", "", "**Soru:** " + r.weakQuestion, "", r.weakReason, "", r.modelAnswer);
    lines.push("", "## Soru ve cevaplar");
    state.turns.filter(function (t) { return t.answer !== null; }).forEach(function (t, i) {
      lines.push("", "### " + (i + 1) + ". " + t.question, "", "**Cevabım:** " + t.answer);
      if (t.feedback) lines.push("", "**Geri bildirim:** " + t.feedback);
    });
    lines.push("", "---", "İş Mülakatı Simülatörü · lab.nejdettut.com/" + SLUG + " · Puanlar yapay zekâ tahminidir.", "");
    return lines.join("\n");
  }

  function renderPast() {
    var past = load(PAST_KEY, []);
    els.past.hidden = !past.length;
    els["past-list"].innerHTML = "";
    past.forEach(function (p) {
      els["past-list"].appendChild(el("li", "", new Date(p.date).toLocaleDateString("tr-TR") + " · " + p.position + " · " + p.overall + "/100"));
    });
  }

  /* ---------- Flow ---------- */

  // Runs one AI step with loading state and retry; ignores answers from abandoned sessions.
  async function step(text, work, apply, retry, errorBox) {
    if (loading) return;
    var id = runId;
    setError(errorBox, "");
    setLoading(true, text);
    if (state && !els.interview.hidden) renderInterview();
    try {
      var result = await work();
      if (id !== runId) return;
      setLoading(false);
      apply(result);
    } catch (e) {
      if (id !== runId) return;
      setLoading(false);
      if (!els.interview.hidden) renderInterview();
      setError(errorBox, e.message || "Bir hata oluştu.", retry);
    }
  }

  function start() {
    var setup = { position: els.position.value.trim(), seniority: els.seniority.value, sector: els.sector.value.trim(), jobAd: els["job-ad"].value.trim() };
    if (!setup.position || !setup.sector) { setError(els["setup-error"], "Pozisyon ve sektör alanlarını doldur."); return; }
    if (loading) return;
    runId++;
    state = { setup: setup, turns: [], report: null };
    els.answer.value = "";
    updateCount();
    show("interview");
    firstQuestion();
  }

  function firstQuestion() {
    step("Mülakatçı ilk soruyu hazırlıyor…", fetchFirstQuestion, function (q) {
      state.turns.push({ question: q, type: TYPES[0], answer: null, feedback: "" });
      save();
      renderInterview();
      els.answer.focus();
    }, firstQuestion, els["interview-error"]);
  }

  function submitAnswer(text) {
    var t = current();
    if (loading || !t || t.answer !== null) return;
    stopDictation();
    t.answer = text;
    els.answer.value = "";
    updateCount();
    els["mic-status"].textContent = "";
    save();
    evaluate();
  }

  function evaluate() {
    step("Cevabın değerlendiriliyor…", fetchFeedback, function (res) {
      current().feedback = res.feedback;
      if (res.next) state.turns.push({ question: res.next, type: TYPES[state.turns.length], answer: null, feedback: "" });
      save();
      renderInterview();
      showLatest();
      if (res.next) els.answer.focus({ preventScroll: true });
    }, evaluate, els["interview-error"]);
  }

  function finish() {
    stopDictation();
    step("Karnen hazırlanıyor, bu biraz sürebilir…", fetchScorecard, function (report) {
      state.report = report;
      state.finishedAt = Date.now();
      save();
      var past = load(PAST_KEY, []);
      past.unshift({ date: state.finishedAt, position: state.setup.position, overall: report.overall });
      store(PAST_KEY, past.slice(0, 5));
      showReport();
    }, finish, els["interview-error"]);
  }

  function showReport() {
    renderReport();
    show("report");
    window.scrollTo(0, 0);
  }

  function reset() {
    runId++;
    stopDictation();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setLoading(false);
    state = null;
    store(SESSION_KEY, null);
    els.answer.value = "";
    els["mic-status"].textContent = "";
    setError(els["interview-error"], "");
    renderPast();
    show("setup");
    window.scrollTo(0, 0);
  }

  /* ---------- Voice ---------- */

  function speak(text) {
    stopDictation();
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "tr-TR";
    speechSynthesis.speak(u);
  }

  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  var recognition = null; // active recognition instance, null when not dictating

  function micUi(on, message) {
    els["mic-btn"].classList.toggle("recording", on);
    els["mic-btn"].setAttribute("aria-pressed", String(on));
    els["mic-btn"].textContent = on ? "⏹ Kaydı durdur" : "🎙️ Sesle yaz";
    if (message !== undefined) els["mic-status"].textContent = message;
  }

  function stopDictation(message) {
    if (!recognition) return;
    var r = recognition;
    recognition = null;
    try { r.abort(); } catch (e) { /* already stopped */ }
    micUi(false, message || "");
  }

  function joinText(a, b) {
    a = a.trim(); b = b.trim();
    return a && b ? a + " " + b : a || b;
  }

  function startDictation() {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    var r;
    try { r = new Recognition(); } catch (e) { micUi(false, "Sesle yazma başlatılamadı. Cevabını yazabilirsin."); return; }
    var base = els.answer.value;
    var quickEnds = 0;
    var startedAt = 0;
    r.lang = "tr-TR";
    r.interimResults = true;
    // Android Chrome repeats phrases in continuous mode, so restart after each phrase there instead.
    r.continuous = !/Android/i.test(navigator.userAgent);
    r.onresult = function (event) {
      if (recognition !== r) return;
      var spoken = "";
      for (var i = 0; i < event.results.length; i++) spoken = joinText(spoken, event.results[i][0].transcript);
      els.answer.value = joinText(base, spoken).slice(0, 2000);
      quickEnds = 0;
      updateCount();
    };
    r.onerror = function (event) {
      if (recognition !== r || event.error === "no-speech" || event.error === "aborted") return;
      var messages = {
        "not-allowed": "Mikrofon izni verilmedi. Adres çubuğundaki kilit simgesinden izin ver ya da cevabını yaz.",
        "service-not-allowed": "Tarayıcın sesle yazmaya izin vermiyor. Cevabını yazabilirsin.",
        "audio-capture": "Mikrofon bulunamadı. Cevabını yazabilirsin.",
        "network": "Ses tanıma servisine ulaşılamadı. Cevabını yazabilirsin.",
        "language-not-supported": "Tarayıcın Türkçe ses tanımayı desteklemiyor. Cevabını yazabilirsin."
      };
      stopDictation(messages[event.error] || "Sesle yazma durdu. Tekrar deneyebilir ya da yazabilirsin.");
    };
    r.onend = function () {
      if (recognition !== r) return;
      // Browsers stop after a short silence; keep listening until the user stops.
      quickEnds = Date.now() - startedAt < 1000 ? quickEnds + 1 : 0;
      base = els.answer.value;
      if (quickEnds > 3) { stopDictation("Sesle yazma durdu. Tekrar deneyebilir ya da yazabilirsin."); return; }
      try { startedAt = Date.now(); r.start(); } catch (e) { stopDictation("Sesle yazma durdu."); }
    };
    recognition = r;
    try {
      startedAt = Date.now();
      r.start();
      micUi(true, "● Dinliyorum… konuşabilirsin.");
    } catch (e) {
      recognition = null;
      micUi(false, "Sesle yazma başlatılamadı. Cevabını yazabilirsin.");
    }
  }

  if (!Recognition) {
    els["mic-btn"].hidden = true;
    els["mic-status"].textContent = "Bu tarayıcı sesle yazmayı desteklemiyor; cevabını yazabilirsin (Chrome, Edge veya Safari'de ses seçeneği çıkar).";
    els.answer.placeholder = "Cevabını yaz. Somut bir örnek ver: durum, görev, eylem, sonuç.";
  }

  /* ---------- Events ---------- */

  function updateCount() { els.count.textContent = els.answer.value.length + " / 2000"; }

  els["setup-form"].addEventListener("submit", function (e) { e.preventDefault(); setError(els["setup-error"], ""); start(); });
  els["sample-btn"].addEventListener("click", function () {
    els.position.value = SAMPLE.position;
    els.seniority.value = SAMPLE.seniority;
    els.sector.value = SAMPLE.sector;
    els["job-ad"].value = SAMPLE.jobAd;
    setError(els["setup-error"], "");
  });
  els["answer-form"].addEventListener("submit", function (e) {
    e.preventDefault();
    var text = els.answer.value.trim();
    if (!text) { els["mic-status"].textContent = "Önce bir cevap yaz ya da “Soruyu geç”e bas."; els.answer.focus(); return; }
    submitAnswer(text);
  });
  els.answer.addEventListener("input", function () {
    stopDictation("Yazmaya başladın, ses kaydı durduruldu.");
    updateCount();
  });
  els.answer.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); els["send-btn"].click(); }
  });
  els["mic-btn"].addEventListener("click", function () { if (recognition) stopDictation("Ses kaydı durduruldu. Metni kontrol edip gönder."); else startDictation(); });
  els["skip-btn"].addEventListener("click", function () { submitAnswer(SKIPPED); });
  els["next-btn"].addEventListener("click", finish);
  els["finish-btn"].addEventListener("click", function () {
    if (confirm("Mülakatı şimdi bitirip cevapladığın sorular için karne almak istiyor musun?")) finish();
  });
  els["quit-btn"].addEventListener("click", function () {
    if (!state || !answeredCount() || confirm("Bu mülakat silinecek. Emin misin?")) reset();
  });
  els["restart-btn"].addEventListener("click", reset);
  els["download-btn"].addEventListener("click", function () { Lab.download("mulakat-karnesi.md", reportMarkdown(), "text/markdown;charset=utf-8"); });
  els["copy-btn"].addEventListener("click", async function () {
    var ok = await Lab.copy(reportMarkdown());
    var b = els["copy-btn"];
    b.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
    setTimeout(function () { b.textContent = "Kopyala"; }, 1800);
  });
  els["print-btn"].addEventListener("click", function () { window.print(); });
  els["clear-past"].addEventListener("click", function () { store(PAST_KEY, null); renderPast(); });

  /* ---------- Restore ---------- */

  renderPast();
  var saved = load(SESSION_KEY, null);
  if (saved && saved.setup && Array.isArray(saved.turns) && saved.turns.length) {
    state = saved;
    try {
      if (state.report) showReport();
      else {
        show("interview");
        renderInterview();
        var last = current();
        if (last.answer !== null && !last.feedback) setError(els["interview-error"], "Son cevabın değerlendirilmeden sayfa kapanmış.", evaluate);
      }
    } catch (e) { reset(); }
  }
})();
