(function () {
  "use strict";

  var SLUG = "okuma-anlama";
  var HISTORY_KEY = "lab:" + SLUG + ":history";
  var GRADE_KEY = "lab:" + SLUG + ":grade";
  var LETTERS = ["A", "B", "C", "D"];
  var MIN_WORDS = 40;
  var MAX_WORDS = 1200;

  // Approximate silent reading ranges (words per minute) and target passage length.
  // Not an official norm; meant only as a rough reference.
  var GRADES = {
    3: { low: 80, high: 130, words: 150 },
    4: { low: 95, high: 150, words: 190 },
    5: { low: 110, high: 170, words: 230 },
    6: { low: 120, high: 190, words: 270 },
    7: { low: 135, high: 210, words: 310 },
    8: { low: 145, high: 220, words: 350 },
    9: { low: 150, high: 230, words: 390 },
    10: { low: 160, high: 240, words: 430 },
    11: { low: 170, high: 250, words: 460 },
    12: { low: 180, high: 260, words: 500 }
  };

  var TOPICS = ["Arıların dünyası", "Uzay yolculuğu", "Geri dönüşüm", "Yapay zekâ", "Göbeklitepe", "Su döngüsü", "Sporun yararları", "Mimar Sinan"];

  var SAMPLE = {
    title: "Arıların Sessiz Emeği",
    passage: "Bahar geldiğinde bahçelerde hafif bir vızıltı duyulur. Bu ses, sabahın erken saatlerinde işe koyulan bal arılarından gelir. Bir arı kovandan çıktığında yalnızca kendisi için değil, binlerce kardeşi için de yiyecek arar. Çiçeklerin tatlı sıvısı olan nektarı toplar ve kovana taşır.\n\nArı bir çiçekten diğerine giderken farkında olmadan önemli bir iş daha yapar. Tüylü vücuduna yapışan çiçek tozlarını başka çiçeklere taşır. Tozlaşma denilen bu olay sayesinde birçok bitki meyve ve tohum oluşturabilir. Elma, kiraz ve badem gibi ürünlerin bol olmasında arıların payı büyüktür.\n\nArılar birbirleriyle ilginç bir yolla haberleşir. Zengin bir çiçek alanı bulan işçi arı, kovana dönünce bir tür dans yapar. Dansın yönü ve süresi, diğer arılara yiyeceğin nerede ve ne kadar uzakta olduğunu anlatır.\n\nSon yıllarda bazı bölgelerde arı sayısı azalmaktadır. Bilinçsiz tarım ilacı kullanımı, yaşam alanlarının daralması ve iklim değişikliği bunun nedenleri arasındadır. Balkona veya bahçeye çiçek ekmek ve ilaçları dikkatli kullanmak gibi küçük adımlar arılara destek olabilir. Çünkü arıları korumak, soframızdaki pek çok yiyeceği de korumak demektir.",
    questions: [
      { q: "Metnin ana düşüncesi aşağıdakilerden hangisidir?", options: ["Arılar doğa ve besinlerimiz için önemlidir, korunmalıdır.", "Bal, kahvaltının en yararlı besinidir.", "Bahçelerde en çok elma ağacı yetiştirilmelidir.", "Arılar yalnızca bahar aylarında yaşar."], answer: 0, explanation: "Metin arıların tozlaşmadaki görevini anlatıyor ve onları korumanın soframızdaki yiyecekleri korumak olduğunu vurguluyor." },
      { q: "Tozlaşma nasıl gerçekleşir?", options: ["Arının kovanda bal yapmasıyla", "Arının vücuduna yapışan çiçek tozlarını başka çiçeklere taşımasıyla", "Arının dans etmesiyle", "Çiçeklerin nektar üretmeyi bırakmasıyla"], answer: 1, explanation: "İkinci paragrafta, arının tüylü vücuduna yapışan tozları başka çiçeklere taşıdığı belirtiliyor." },
      { q: "İşçi arı, dansıyla diğer arılara ne anlatır?", options: ["Kovanın temizlenmesi gerektiğini", "Havanın yağmurlu olacağını", "Yiyeceğin yerini ve uzaklığını", "Kovandaki arı sayısını"], answer: 2, explanation: "Üçüncü paragrafa göre dansın yönü ve süresi yiyeceğin yerini ve uzaklığını bildirir." },
      { q: "Aşağıdakilerden hangisi metinde arı sayısının azalma nedenleri arasında sayılmamıştır?", options: ["Bilinçsiz tarım ilacı kullanımı", "Yaşam alanlarının daralması", "İklim değişikliği", "Trafik gürültüsü"], answer: 3, explanation: "Trafik gürültüsünden metinde söz edilmiyor; diğer üç neden son paragrafta sayılıyor." },
      { q: "Metne göre bir bölgede arılar çok azalırsa en olası sonuç hangisidir?", options: ["Bazı meyve ve tohumların üretimi azalır.", "Çiçekler daha çok nektar toplar.", "Bahar mevsimi daha geç gelir.", "Tarım ilacı kendiliğinden yok olur."], answer: 0, explanation: "Birçok bitki tozlaşma sayesinde meyve ve tohum oluşturduğu için arıların azalması üretimi düşürür." }
    ]
  };

  var test = null;      // { title, passage, questions, grade, attempts }
  var startedAt = 0;
  var readSeconds = 0;
  var tick = null;
  var lastSummary = "";
  var charts = [];
  var sampleLoaded = false;

  function $(id) { return document.getElementById(id); }
  var esc = function (s) { return window.Lab.esc(s); };

  function countWords(text) {
    var m = String(text || "").match(/[\p{L}\p{N}]+(?:['’.,\-][\p{L}\p{N}]+)*/gu);
    return m ? m.length : 0;
  }
  function paragraphs(text) {
    return String(text).split(/\n+/).filter(function (p) { return p.trim(); })
      .map(function (p) { return "<p>" + esc(p.trim()) + "</p>"; }).join("");
  }
  function clock(sec) {
    sec = Math.floor(sec);
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  }
  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (e) { return fallback; }
  }
  function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ } }
  function getHistory() {
    var h = load(HISTORY_KEY, []);
    return Array.isArray(h) ? h.filter(function (r) { return r && isFinite(r.wpm) && isFinite(r.score) && r.total > 0; }) : [];
  }

  function show(step) {
    var map = { setup: "stepSetup", ready: "stepReady", read: "stepRead", quiz: "stepQuiz", result: "stepResult" };
    Object.keys(map).forEach(function (k) { $(map[k]).hidden = k !== step; });
    var active = step === "ready" ? "setup" : step;
    document.querySelectorAll(".steps li").forEach(function (li) {
      var on = li.dataset.step === active;
      li.classList.toggle("active", on);
      if (on) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    $("historyCard").hidden = step === "read" || step === "quiz";
    var heading = $(map[step]).querySelector("h2");
    heading.focus({ preventScroll: true });
    $(map[step]).scrollIntoView({ block: "start" });
  }

  function mode() { return document.querySelector('input[name="mode"]:checked').value; }
  function syncMode() {
    var own = mode() === "own";
    $("ownBox").hidden = !own;
    $("topicBox").hidden = own;
  }
  function syncCount() { $("ownCount").textContent = countWords($("ownText").value) + " kelime"; }

  // Models tend to put the right option first, so options are shuffled on the client.
  function shuffle(question) {
    var order = [0, 1, 2, 3];
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = order[i];
      order[i] = order[j]; order[j] = t;
    }
    return {
      q: question.q,
      options: order.map(function (k) { return question.options[k]; }),
      answer: order.indexOf(question.answer),
      explanation: question.explanation
    };
  }

  function parseQuestions(list) {
    var bad = "Yapay zekâ soruları eksik üretti, lütfen tekrar dene.";
    if (!Array.isArray(list) || list.length < 5) throw new Error(bad);
    return list.slice(0, 5).map(function (s) {
      var options = s && Array.isArray(s.secenekler) ? s.secenekler.map(function (o) {
        return String(o).replace(/^\s*[A-D][).]\s+/, "").trim();
      }) : [];
      var answer = s ? Number(s.dogru) : NaN;
      if (s && typeof s.dogru === "string" && /^[A-D]$/i.test(s.dogru.trim())) answer = LETTERS.indexOf(s.dogru.trim().toUpperCase());
      var valid = s && s.soru && options.length === 4 && options.every(Boolean) && new Set(options).size === 4 &&
        s.dogru !== null && s.dogru !== "" && Number.isInteger(answer) && answer >= 0 && answer < 4;
      if (!valid) throw new Error(bad);
      return { q: String(s.soru), options: options, answer: answer, explanation: String(s.aciklama || "") };
    });
  }

  function setReady(data) {
    test = {
      title: data.title, passage: data.passage, grade: data.grade, attempts: 0,
      questions: data.questions.map(shuffle)
    };
    $("readyInfo").innerHTML = '<span class="pill">' + test.grade + '. sınıf</span> <span class="pill">' +
      countWords(test.passage) + " kelime</span> <span class=\"pill\">" + test.questions.length + " soru</span>";
    show("ready");
  }

  async function prepare() {
    var grade = Number($("grade").value);
    var own = mode() === "own";
    var text = $("ownText").value.trim();
    var ownTitle = $("ownTitle").value.trim();

    // The unchanged sample uses its built-in questions, so it works without the AI service.
    if (own && sampleLoaded && text === SAMPLE.passage) {
      return setReady({ title: ownTitle || SAMPLE.title, passage: text, questions: SAMPLE.questions, grade: grade });
    }

    var input;
    if (own) {
      var n = countWords(text);
      if (n < MIN_WORDS) throw new Error("Metin çok kısa. En az " + MIN_WORDS + " kelime yapıştır.");
      if (n > MAX_WORDS) throw new Error("Metin çok uzun. En fazla " + MAX_WORDS + " kelime olabilir.");
      input = "Görev: SORU\nSınıf düzeyi: " + grade + '\nMetin:\n"""\n' + text + '\n"""';
    } else {
      var topic = $("topic").value.trim();
      if (topic.length < 2) { $("topic").focus(); throw new Error("Lütfen bir konu yaz veya önerilerden birini seç."); }
      input = "Görev: METİN_VE_SORU\nSınıf düzeyi: " + grade + "\nKonu: " + topic + "\nHedef uzunluk: yaklaşık " + GRADES[grade].words + " kelime";
    }

    var data = await window.Lab.aiJSON(SLUG, input);
    if (data.hata) throw new Error(String(data.hata));
    var passage = own ? text : String(data.metin || "").trim();
    if (countWords(passage) < MIN_WORDS) throw new Error("Yapay zekâ yeterli uzunlukta metin üretemedi, lütfen tekrar dene.");
    setReady({
      title: (own && ownTitle) || String(data.baslik || "Okuma metni"),
      passage: passage, grade: grade, questions: parseQuestions(data.sorular)
    });
  }

  function stopTimer() { clearInterval(tick); tick = null; }

  function startReading() {
    $("readTitle").textContent = test.title;
    $("passage").innerHTML = paragraphs(test.passage);
    $("timer").textContent = "0:00";
    show("read");
    startedAt = performance.now();
    stopTimer();
    tick = setInterval(function () { $("timer").textContent = clock((performance.now() - startedAt) / 1000); }, 250);
  }

  function finishReading() {
    if (!tick) return;
    readSeconds = Math.max(1, (performance.now() - startedAt) / 1000);
    stopTimer();
    $("passage").innerHTML = "";
    $("quizError").innerHTML = "";
    $("questions").innerHTML = test.questions.map(function (q, i) {
      return '<fieldset class="question"><legend>' + (i + 1) + ". " + esc(q.q) + "</legend>" +
        q.options.map(function (o, j) {
          return '<label class="option"><input type="radio" name="q' + i + '" value="' + j + '"> <span>' + LETTERS[j] + ") " + esc(o) + "</span></label>";
        }).join("") + "</fieldset>";
    }).join("");
    show("quiz");
  }

  function finishQuiz() {
    var picks = test.questions.map(function (q, i) {
      var el = document.querySelector('input[name="q' + i + '"]:checked');
      return el ? Number(el.value) : -1;
    });
    var missing = picks.indexOf(-1);
    if (missing !== -1) {
      $("quizError").innerHTML = '<div class="alert err">Lütfen tüm soruları yanıtla. ' + (missing + 1) + ". soru boş.</div>";
      document.querySelector('input[name="q' + missing + '"]').focus();
      return;
    }
    renderResult(picks);
  }

  function renderResult(picks) {
    var total = test.questions.length;
    var score = picks.filter(function (p, i) { return p === test.questions[i].answer; }).length;
    var words = countWords(test.passage);
    var wpm = Math.round(words / (readSeconds / 60));
    var range = GRADES[test.grade];
    var percent = Math.round(score / total * 100);
    var effective = Math.round(wpm * score / total);
    var tooFast = wpm > 700;
    var repeated = test.attempts > 0;
    test.attempts++;

    var level = wpm < range.low ? "aralığın altında" : wpm > range.high ? "aralığın üstünde" : "tipik aralıkta";
    $("stats").innerHTML = [
      [score + "/" + total, "Doğru yanıt (%" + percent + ")"],
      [wpm, "Kelime / dakika"],
      [clock(readSeconds), "Okuma süresi (" + words + " kelime)"],
      [effective, "Etkili hız (hız × anlama oranı)"]
    ].map(function (s) { return '<div class="stat"><strong>' + s[0] + "</strong><span>" + s[1] + "</span></div>"; }).join("");

    var max = Math.max(range.high * 1.5, Math.min(wpm, 700));
    var pos = function (v) { return Math.min(100, v / max * 100); };
    var markerPos = Math.max(6, Math.min(94, pos(wpm)));
    $("speedBox").innerHTML = '<div class="meter" aria-hidden="true"><div class="band" style="left:' + pos(range.low) + "%;width:" +
      (pos(range.high) - pos(range.low)) + '%"></div><div class="marker" style="left:' + markerPos + '%"><b>Sen: ' + wpm + "</b></div></div>" +
      '<p class="small">' + test.grade + ". sınıf için yaklaşık sessiz okuma aralığı: <strong>" + range.low + "-" + range.high +
      " kelime/dk</strong>. Hızın " + level + '.</p><p class="small muted">Bu aralıklar yaklaşık değerlerdir, resmî bir norm ya da tanı ölçütü değildir. Metnin zorluğuna ve konuya göre değişir.</p>';

    var advice;
    if (tooFast) advice = "Süre gerçek bir okuma için çok kısa görünüyor. Metni baştan sona okuyup yeni bir testle tekrar dene.";
    else if (percent < 60) advice = "Önce anlamaya odaklan: biraz daha yavaş oku, her paragraftan sonra ne anlattığını kendi cümlenle söyle.";
    else if (wpm < range.low) advice = "Anlaman iyi. Hızını artırmak için her gün 10-15 dakika düzenli okuma yapabilirsin.";
    else if (percent === 100) advice = "Harika! Tüm soruları doğru yanıtladın. Biraz daha zorlayıcı bir metin deneyebilirsin.";
    else advice = "Güzel sonuç. Yanlış yanıtların açıklamasını okuyup ilgili bölümü metinde bul.";
    if (tooFast || repeated) advice += " Bu deneme geçmişe kaydedilmedi" + (repeated ? " (metin daha önce okunmuştu)." : ".");
    $("advice").textContent = advice;

    $("review").innerHTML = test.questions.map(function (q, i) {
      var ok = picks[i] === q.answer;
      return '<div class="answer' + (ok ? "" : " wrong") + '"><p><strong>' + (i + 1) + ". " + esc(q.q) + "</strong></p>" +
        "<p>" + (ok ? "✅ Doğru: " : "❌ Senin yanıtın: ") + LETTERS[picks[i]] + ") " + esc(q.options[picks[i]]) + "</p>" +
        (ok ? "" : "<p>Doğru yanıt: " + LETTERS[q.answer] + ") " + esc(q.options[q.answer]) + "</p>") +
        (q.explanation ? '<p class="muted small">' + esc(q.explanation) + "</p>" : "") + "</div>";
    }).join("");
    $("passageAgain").innerHTML = paragraphs(test.passage);

    lastSummary = "Okuma Hızı ve Anlama Testi\nMetin: " + test.title + "\nSınıf düzeyi: " + test.grade +
      "\nKelime sayısı: " + words + "\nSüre: " + clock(readSeconds) + "\nHız: " + wpm + " kelime/dk (yaklaşık aralık " +
      range.low + "-" + range.high + ")\nAnlama: " + score + "/" + total + " (%" + percent + ")";
    $("copyStatus").textContent = "";

    if (!tooFast && !repeated) {
      var history = getHistory();
      history.push({ date: new Date().toISOString(), grade: test.grade, title: test.title, words: words, seconds: Math.round(readSeconds), wpm: wpm, score: score, total: total });
      save(HISTORY_KEY, history.slice(-50));
    }
    show("result");
    renderHistory();
  }

  function shortDate(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "-" : d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit" });
  }

  function renderHistory() {
    var history = getHistory();
    $("historyEmpty").hidden = history.length > 0;
    $("historyBody").hidden = history.length === 0;
    charts.forEach(function (c) { c.destroy(); });
    charts = [];
    if (!history.length) return;

    $("historyTable").innerHTML = "<tr><th>Tarih</th><th>Sınıf</th><th>Metin</th><th>Kelime/dk</th><th>Doğru</th></tr>" +
      history.slice().reverse().map(function (r) {
        return "<tr><td>" + shortDate(r.date) + "</td><td>" + esc(r.grade) + "</td><td>" + esc(r.title) + "</td><td>" + esc(r.wpm) + "</td><td>" + esc(r.score + "/" + r.total) + "</td></tr>";
      }).join("");

    var failed = typeof window.Chart !== "function";
    $("chartError").hidden = !failed;
    document.querySelectorAll("figure").forEach(function (f) { f.hidden = failed; });
    if (failed) return;

    var recent = history.slice(-15);
    var dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var color = dark ? "#3987e5" : "#2a78d6";
    var ink = dark ? "#94A3B8" : "#64748B";
    var grid = dark ? "#1E293B" : "#E2E8F0";
    function draw(id, label, values, extra) {
      charts.push(new window.Chart($(id), {
        type: "line",
        data: { labels: recent.map(function (r) { return shortDate(r.date); }), datasets: [{ label: label, data: values, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 4, pointHitRadius: 14 }] },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false, clip: false,
          interaction: { mode: "index", intersect: false },
          plugins: { legend: { display: false }, tooltip: { callbacks: { title: function (items) { return recent[items[0].dataIndex].title; } } } },
          scales: {
            x: { offset: true, ticks: { color: ink }, grid: { display: false } },
            y: Object.assign({ beginAtZero: true, ticks: { color: ink }, grid: { color: grid } }, extra || {})
          }
        }
      }));
    }
    draw("wpmChart", "Kelime/dk", recent.map(function (r) { return r.wpm; }));
    draw("scoreChart", "Anlama %", recent.map(function (r) { return Math.round(r.score / r.total * 100); }), { max: 100 });
  }

  function worksheetText(withKey) {
    var out = [test.title, test.grade + ". sınıf okuma anlama çalışması", "Ad Soyad: ____________   Tarih: ________", "", test.passage, "", "SORULAR"];
    test.questions.forEach(function (q, i) {
      out.push("", (i + 1) + ". " + q.q);
      q.options.forEach(function (o, j) { out.push("   " + LETTERS[j] + ") " + o); });
    });
    if (withKey) {
      out.push("", "CEVAP ANAHTARI");
      test.questions.forEach(function (q, i) { out.push((i + 1) + ". " + LETTERS[q.answer] + " - " + q.explanation); });
    }
    return out.join("\n");
  }

  function printSheet() {
    var html = "<h1>" + esc(test.title) + '</h1><div class="meta"><span>' + test.grade + ". sınıf okuma anlama çalışması (" + countWords(test.passage) +
      " kelime)</span><span>Ad Soyad: ______________________</span><span>Tarih: ____________</span><span>Okuma süresi: ________ sn</span></div>" +
      paragraphs(test.passage) + "<h2>Sorular</h2>" +
      test.questions.map(function (q, i) {
        return '<div class="q"><strong>' + (i + 1) + ". " + esc(q.q) + "</strong><ol>" +
          q.options.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ol></div>";
      }).join("");
    if ($("withKey").checked) {
      html += '<div class="key"><h2>Cevap anahtarı</h2>' + test.questions.map(function (q, i) {
        return "<p><strong>" + (i + 1) + ". " + LETTERS[q.answer] + "</strong> " + esc(q.explanation) + "</p>";
      }).join("") + "</div>";
    }
    $("printArea").innerHTML = html;
    document.body.classList.add("printing");
    window.print();
  }

  function reset() {
    stopTimer();
    test = null;
    show("setup");
    renderHistory();
  }

  function init() {
    var saved = Number(load(GRADE_KEY, 7));
    $("grade").innerHTML = Object.keys(GRADES).map(function (g) { return '<option value="' + g + '">' + g + ". sınıf</option>"; }).join("");
    $("grade").value = GRADES[saved] ? saved : 7;
    $("grade").addEventListener("change", function () { save(GRADE_KEY, Number(this.value)); });

    $("chips").innerHTML = TOPICS.map(function (t) { return '<button type="button">' + esc(t) + "</button>"; }).join("");
    $("chips").addEventListener("click", function (e) { if (e.target.tagName === "BUTTON") $("topic").value = e.target.textContent; });
    document.querySelectorAll('input[name="mode"]').forEach(function (r) { r.addEventListener("change", syncMode); });
    $("ownText").addEventListener("input", syncCount);

    $("sampleBtn").addEventListener("click", function () {
      sampleLoaded = true;
      document.querySelector('input[name="mode"][value="own"]').checked = true;
      $("ownText").value = SAMPLE.passage;
      $("ownTitle").value = SAMPLE.title;
      $("setupError").innerHTML = '<div class="alert info">Örnek metin yüklendi. "Testi hazırla" düğmesine bas.</div>';
      syncMode();
      syncCount();
    });
    $("setupForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      var controls = [$("grade"), $("sampleBtn"), $("topic"), $("ownText")];
      controls.forEach(function (c) { c.disabled = true; });
      try { await window.Lab.busy($("prepareBtn"), prepare, $("setupError")); }
      finally { controls.forEach(function (c) { c.disabled = false; }); }
    });

    $("startBtn").addEventListener("click", startReading);
    $("finishBtn").addEventListener("click", finishReading);
    $("finishBtn2").addEventListener("click", finishReading);
    $("cancelBtn").addEventListener("click", function () {
      stopTimer();
      $("passage").innerHTML = "";
      show("ready");
    });
    $("quizForm").addEventListener("submit", function (e) { e.preventDefault(); finishQuiz(); });
    document.querySelectorAll('[data-action="new"]').forEach(function (b) { b.addEventListener("click", reset); });
    $("printBtn").addEventListener("click", printSheet);
    $("printBtn2").addEventListener("click", printSheet);
    window.addEventListener("afterprint", function () { document.body.classList.remove("printing"); });
    $("txtBtn").addEventListener("click", function () {
      window.Lab.download("okuma-calismasi.txt", worksheetText($("withKey").checked));
    });
    $("copyBtn").addEventListener("click", async function () {
      $("copyStatus").textContent = (await window.Lab.copy(lastSummary)) ? "Sonuç panoya kopyalandı." : "Kopyalanamadı.";
    });
    $("csvBtn").addEventListener("click", function () {
      var cell = function (v) {
        var s = String(v);
        if (/^[=+\-@]/.test(s)) s = "'" + s; // avoid spreadsheet formula injection
        return '"' + s.replace(/"/g, '""') + '"';
      };
      var rows = [["Tarih", "Sınıf", "Metin", "Kelime", "Süre (sn)", "Kelime/dk", "Doğru", "Soru"]].concat(getHistory().map(function (r) {
        return [r.date, r.grade, r.title, r.words, r.seconds, r.wpm, r.score, r.total];
      }));
      window.Lab.download("okuma-gecmisi.csv", "\ufeff" + rows.map(function (r) { return r.map(cell).join(";"); }).join("\n"), "text/csv;charset=utf-8");
    });
    $("clearBtn").addEventListener("click", function () {
      if (!window.confirm("Tüm okuma geçmişi silinsin mi?")) return;
      try { localStorage.removeItem(HISTORY_KEY); } catch (e) { /* storage unavailable */ }
      renderHistory();
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", renderHistory);

    document.querySelector('.steps li[data-step="setup"]').classList.add("active");
    renderHistory();
  }

  init();
})();
