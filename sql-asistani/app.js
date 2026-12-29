(function () {
  "use strict";
  var DATA = window.SqlData;
  var PREFIX = "lab:sql-asistani:";
  var $ = function (id) { return document.getElementById(id); };
  var esc = window.Lab.esc;

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(PREFIX + key)); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }

  var savedDb = load("db", "okul");
  var state = {
    db: savedDb === "custom" || DATA.databases[savedDb] ? savedDb : "okul",
    custom: load("custom", ""),
    history: load("history", []),
    done: load("done", []),
    exercise: 0,
    schema: [],
    lastSet: null
  };

  /* ---------- worker ---------- */
  var worker = null, pending = {}, nextId = 0;

  function startWorker() {
    worker = new Worker("/sql-asistani/worker.js");
    worker.onmessage = function (event) {
      var m = event.data, p = pending[m.id];
      if (!p) return;
      delete pending[m.id];
      clearTimeout(p.timer);
      if (m.ok) p.resolve(m.data);
      else {
        var err = new Error(m.error);
        err.fatal = m.fatal;
        p.reject(err);
      }
    };
    worker.onerror = function () { restartWorker("SQLite motoru başlatılamadı. Sayfayı yenile."); };
  }

  function restartWorker(message) {
    worker.terminate();
    loadedDb = null;
    Object.keys(pending).forEach(function (id) {
      clearTimeout(pending[id].timer);
      var err = new Error(message);
      err.restarted = true;
      pending[id].reject(err);
      delete pending[id];
    });
    startWorker();
  }

  function call(type, payload, timeout) {
    return new Promise(function (resolve, reject) {
      var id = ++nextId;
      var timer = setTimeout(function () {
        restartWorker("Sorgu çok uzun sürdü ve durduruldu. Veritabanı ilk hâline döndürüldü.");
      }, timeout || 8000);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      worker.postMessage(Object.assign({ id: id, type: type }, payload));
    });
  }

  function scriptOf(db) { return db === "custom" ? state.custom : DATA.databases[db].script; }

  /* Database operations are queued so that a switch never overlaps a query. */
  var queue = Promise.resolve();
  function enqueue(task) {
    var next = queue.then(task, task);
    queue = next.catch(function () {});
    return next;
  }

  var loadedDb = null;
  async function initDb(db) {
    loadedDb = null;
    state.schema = [];
    if (db === "custom" && !state.custom.trim()) { renderSchema(); return; }
    var data = await call("init", { script: scriptOf(db) }, 30000);
    loadedDb = db;
    state.schema = data.schema;
    renderSchema();
  }

  async function ensureDb() {
    if (loadedDb === state.db) return;
    await initDb(state.db);
    if (loadedDb !== state.db) throw new Error("Önce “Kendi verini yükle” kutusundan tablolarını oluştur.");
  }

  function setStatus(message, isError) {
    var el = $("engine-status");
    el.hidden = !message;
    el.textContent = message || "";
    el.className = "alert " + (isError ? "err" : "info");
  }

  function switchDb(db, rebuild) {
    var changed = db !== state.db;
    state.db = db;
    save("db", db);
    $("db-select").value = db;
    $("custom-box").hidden = db !== "custom";
    renderSamples();
    if (changed) {
      $("result").innerHTML = "";
      $("explain").hidden = true;
      $("ask-msg").innerHTML = "";
      $("sql").value = "";
    }
    return enqueue(async function () {
      if (!rebuild && loadedDb === db) return;
      try { await initDb(db); setStatus(""); }
      catch (e) { renderSchema(); setStatus(e.message, true); }
    });
  }

  /* ---------- rendering ---------- */
  function renderSchema() {
    var box = $("schema");
    if (!state.schema.length) {
      box.innerHTML = '<p class="muted small">Henüz tablo yok.</p>';
      return;
    }
    box.innerHTML = state.schema.map(function (t, i) {
      return "<details" + (i === 0 && window.innerWidth > 760 ? " open" : "") + "><summary>" + esc(t.name) + ' <span class="muted small">(' + t.rowCount + " satır)</span></summary><ul>" +
        t.columns.map(function (c) {
          return "<li><span>" + (c.pk ? "🔑 " : c.ref ? "🔗 " : "") + esc(c.name) + '</span><span class="muted">' + esc(c.ref ? "→ " + c.ref : c.type || "") + "</span></li>";
        }).join("") +
        '</ul><button type="button" class="chip" data-table="' + esc(t.name) + '">İlk satırları göster</button></details>';
    }).join("");
  }

  function tableHtml(set) {
    var head = "<tr>" + set.columns.map(function (c) { return '<th scope="col">' + esc(c) + "</th>"; }).join("") + "</tr>";
    var body = set.values.map(function (row) {
      return "<tr>" + row.map(function (v) {
        if (v === null) return '<td class="null">NULL</td>';
        return "<td" + (typeof v === "number" ? ' class="num"' : "") + ">" + esc(v) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    var note = set.values.length + " satır" + (set.truncated ? " (ilk " + set.values.length + " satır gösteriliyor)" : "");
    return '<p class="muted small">' + note + '</p><div class="table-scroll" tabindex="0"><table class="data"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }

  function errorHtml(message) {
    var hint = "";
    if (/no such table/i.test(message)) hint = "Tablo bulunamadı. Şema panelinden tablo adlarını kontrol et.";
    else if (/no such column/i.test(message)) hint = "Sütun bulunamadı. Metin değerleri tek tırnak içinde yazılır: 'Ankara'.";
    else if (/syntax error|incomplete input|unrecognized token/i.test(message)) hint = "Yazım hatası var. Virgülleri, parantezleri ve tırnakları kontrol et.";
    else if (/AUTO_INCREMENT|ENGINE/i.test(message)) hint = "Bu MySQL söz dizimi; SQLite'ta INTEGER PRIMARY KEY kullan.";
    return '<div class="alert err"><strong>Hata:</strong> ' + esc(message) + (hint ? "<br>" + esc(hint) : "") + "</div>";
  }

  function renderResult(data) {
    var box = $("result");
    state.lastSet = data.sets.length ? data.sets[data.sets.length - 1] : null;
    var html = data.sets.map(tableHtml).join("");
    if (!data.sets.length) html = '<div class="alert ok">Komut çalıştı. Etkilenen satır: ' + data.changes + "</div>";
    if (state.lastSet) html += '<div class="row gap-top"><button type="button" class="btn ghost mini" data-export="csv">CSV indir</button><button type="button" class="btn ghost mini" data-export="copy">Tabloyu kopyala</button></div>';
    box.innerHTML = html;
  }

  function renderSamples() {
    var list = state.db === "custom" ? [] : DATA.databases[state.db].samples;
    $("samples").innerHTML = list.map(function (s) { return '<button type="button" class="chip">' + esc(s) + "</button>"; }).join("");
  }

  function renderHistory() {
    var names = { okul: "Okul", eticaret: "E-ticaret", custom: "Kendi verim" };
    $("history").innerHTML = state.history.length ? state.history.map(function (h, i) {
      return '<button type="button" class="history-item" data-index="' + i + '"><strong>' + esc(h.q || "Elle yazılan sorgu") + '</strong> <span class="muted small">· ' + esc(names[h.db] || h.db) + "</span><code>" + esc(h.sql) + "</code></button>";
    }).join("") : '<p class="muted small">Başarıyla çalışan sorguların burada listelenir.</p>';
  }

  function addHistory(sql, question) {
    var old = state.history.filter(function (h) { return h.sql === sql && h.db === state.db; })[0];
    state.history = state.history.filter(function (h) { return h !== old; });
    state.history.unshift({ db: state.db, sql: sql, q: question || (old && old.q) || "" });
    state.history = state.history.slice(0, 30);
    save("history", state.history);
    renderHistory();
  }

  /* ---------- running queries ---------- */
  function runSql(sql, readOnly, question) {
    return enqueue(async function () {
      $("result").innerHTML = '<p class="muted">Sorgu çalışıyor…</p>';
      try {
        await ensureDb();
        var data = await call("run", { sql: sql, readOnly: readOnly });
        if (data.schema) { state.schema = data.schema; renderSchema(); }
        renderResult(data);
        addHistory(sql, question);
        return true;
      } catch (e) {
        state.lastSet = null;
        if (e.restarted) loadedDb = null;
        $("result").innerHTML = errorHtml(e.message);
        if (e.restarted) await initDb(state.db).catch(function () {});
        return e.message;
      }
    });
  }

  /* ---------- AI ---------- */
  function buildPrompt(question, fix) {
    var withRows = $("send-rows").checked;
    var schema = state.schema.map(function (t) {
      var text = t.sql + ";";
      if (withRows && t.sample.length) {
        text += "\n-- örnek satırlar: " + t.sample.map(function (r) {
          return JSON.stringify(r.map(function (v) { return typeof v === "string" && v.length > 40 ? v.slice(0, 40) + "…" : v; }));
        }).join(" ");
      }
      return text;
    }).join("\n\n");
    if (schema.length > 9000) schema = schema.slice(0, 9000) + "\n-- (şema kısaltıldı)";
    var input = "Veritabanı: SQLite\nŞema:\n" + schema + "\n\nSoru: " + question;
    if (fix) input += "\n\nÖnceki sorgu hata verdi, düzelt.\nSorgu: " + fix.sql.slice(0, 1500) + "\nHata: " + fix.error.slice(0, 300);
    return input;
  }

  async function askAI(question, fix) {
    await enqueue(ensureDb);
    var db = state.db;
    var answer = await window.Lab.aiJSON("sql-asistani", buildPrompt(question, fix));
    if (db !== state.db) return;
    var sql = String((answer && answer.sql) || "").trim();
    var explanation = String((answer && answer.explanation) || "").trim();
    var explain = $("explain");
    if (!sql) {
      explain.hidden = true;
      $("ask-msg").innerHTML = '<div class="alert info">' + esc(explanation || "Bu soru için sorgu üretilemedi. Verilerle ilgili bir soru sor.") + "</div>";
      return;
    }
    $("sql").value = sql;
    explain.hidden = !explanation;
    explain.innerHTML = "<strong>Açıklama:</strong> " + esc(explanation);
    var outcome = await runSql(sql, true, question);
    if (outcome !== true) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "btn gap-top";
      button.textContent = "Yapay zekâ düzeltsin";
      button.onclick = function () {
        window.Lab.busy(button, function () { return askAI(question, { sql: sql, error: outcome }); }, $("ask-msg"));
      };
      $("result").appendChild(button);
    }
  }

  /* ---------- export ---------- */
  function guard(v) {
    var s = v === null ? "" : String(v);
    return typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  }
  function toDelimited(set, sep) {
    return [set.columns].concat(set.values).map(function (row) {
      return row.map(function (v) {
        var s = guard(v);
        return sep === "\t" ? s.replace(/[\t\r\n]+/g, " ") : '"' + s.replace(/"/g, '""') + '"';
      }).join(sep);
    }).join("\r\n");
  }

  async function flash(button, ok) {
    var label = button.textContent;
    button.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
    setTimeout(function () { button.textContent = label; }, 1400);
  }

  /* ---------- exercises ---------- */
  function normalize(v) { return typeof v === "number" ? Math.round(v * 100) / 100 : v; }
  function permutations(n) {
    if (n === 0) return [[]];
    var out = [];
    permutations(n - 1).forEach(function (p) {
      for (var i = p.length; i >= 0; i--) out.push(p.slice(0, i).concat(n - 1, p.slice(i)));
    });
    return out;
  }
  /* Column names and column order are ignored; row order matters only when asked. */
  function sameResult(user, solution, ordered) {
    var n = solution.columns.length;
    if (user.columns.length !== n || user.values.length !== solution.values.length || user.truncated) return false;
    function keys(values, order) {
      var list = values.map(function (row) { return JSON.stringify(order.map(function (i) { return normalize(row[i]); })); });
      return ordered ? list : list.sort();
    }
    var identity = solution.columns.map(function (_, i) { return i; });
    var expected = keys(solution.values, identity).join("\n");
    return (n <= 6 ? permutations(n) : [identity]).some(function (p) { return keys(user.values, p).join("\n") === expected; });
  }

  function renderExercises() {
    $("progress").textContent = state.done.length + "/" + DATA.exercises.length;
    $("ex-list").innerHTML = DATA.exercises.map(function (ex, i) {
      var done = state.done.indexOf(i) !== -1;
      return '<button type="button" data-index="' + i + '" class="' + (done ? "done" : "") + '" aria-current="' + (i === state.exercise) + '" aria-label="Alıştırma ' + (i + 1) + ": " + esc(ex.title) + (done ? " (tamamlandı)" : "") + '">' + (i + 1) + "</button>";
    }).join("");
  }

  var drafts = load("drafts", {});
  function openExercise(i) {
    state.exercise = i;
    var ex = DATA.exercises[i];
    $("ex-title").textContent = (i + 1) + ". " + ex.title;
    $("ex-task").textContent = ex.task;
    $("ex-db").textContent = DATA.databases[ex.db].name + " veritabanı";
    $("ex-sql").value = drafts[i] || "";
    $("ex-help").innerHTML = "";
    $("ex-result").innerHTML = "";
    renderExercises();
    switchDb(ex.db);
  }

  async function checkExercise() {
    var i = state.exercise, ex = DATA.exercises[i];
    var sql = $("ex-sql").value.trim();
    var box = $("ex-result");
    if (!sql) { box.innerHTML = '<div class="alert info">Önce sorgunu yaz.</div>'; return; }
    try {
      var data = await call("check", { script: DATA.databases[ex.db].script, userSql: sql, solutionSql: ex.solution });
      if (i !== state.exercise) return;
      var user = data.user.sets[0], solution = data.solution.sets[0];
      var ok = sameResult(user, solution, ex.ordered);
      var verdict;
      if (ok) {
        verdict = '<div class="alert ok">✅ Doğru! Sonucun beklenen sonuçla aynı.</div>';
        if (state.done.indexOf(i) === -1) { state.done.push(i); save("done", state.done); }
        if (state.done.length === DATA.exercises.length) verdict += '<div class="alert ok">🎉 Tüm alıştırmaları tamamladın!</div>';
        renderExercises();
      } else {
        var why = user.columns.length !== solution.columns.length ? "Beklenen sütun sayısı " + solution.columns.length + ", seninki " + user.columns.length + "."
          : user.values.length !== solution.values.length ? "Beklenen satır sayısı " + solution.values.length + ", seninki " + user.values.length + "."
          : ex.ordered ? "Sayılar tutuyor; değerleri ve sıralamayı kontrol et." : "Sayılar tutuyor ama bazı değerler farklı.";
        verdict = '<div class="alert err">Henüz değil. ' + why + "</div>";
      }
      box.innerHTML = verdict + tableHtml(user);
    } catch (e) {
      box.innerHTML = errorHtml(e.message);
    }
  }

  /* ---------- events ---------- */
  function selectTab(name) {
    ["play", "learn"].forEach(function (t) {
      var on = t === name;
      $("tab-" + t).setAttribute("aria-selected", on);
      $("tab-" + t).tabIndex = on ? 0 : -1;
      $("panel-" + t).hidden = !on;
    });
    $("db-select").disabled = name === "learn";
    if (name === "learn") openExercise(state.exercise);
  }
  ["play", "learn"].forEach(function (name) {
    $("tab-" + name).onclick = function () { selectTab(name); };
    $("tab-" + name).onkeydown = function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      var other = name === "play" ? "learn" : "play";
      selectTab(other);
      $("tab-" + other).focus();
    };
  });

  $("db-select").onchange = function () { switchDb(this.value); };
  $("reset-db").onclick = function () {
    $("result").innerHTML = "";
    switchDb(state.db, true);
  };

  $("schema").onclick = function (e) {
    var table = e.target.getAttribute("data-table");
    if (!table) return;
    var sql = 'SELECT * FROM "' + table.replace(/"/g, '""') + '" LIMIT 20;';
    selectTab("play");
    $("sql").value = sql;
    $("explain").hidden = true;
    runSql(sql, true);
    $("result").scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  $("samples").onclick = function (e) {
    if (!e.target.classList.contains("chip")) return;
    $("question").value = e.target.textContent;
    $("question").focus();
  };

  $("ask-form").onsubmit = function (e) {
    e.preventDefault();
    var question = $("question").value.trim();
    $("ask-msg").innerHTML = "";
    if (!question) { $("ask-msg").innerHTML = '<div class="alert info">Önce sorunu yaz ya da örneklerden birini seç.</div>'; return; }
    window.Lab.busy($("ask"), function () { return askAI(question); }, $("ask-msg"));
  };

  function runManual() {
    var sql = $("sql").value.trim();
    if (!sql) { $("result").innerHTML = '<div class="alert info">Önce bir SQL sorgusu yaz.</div>'; return; }
    $("explain").hidden = true;
    runSql(sql, false);
  }
  $("run").onclick = runManual;
  function ctrlEnter(id, fn) {
    $(id).addEventListener("keydown", function (e) {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fn(); }
    });
  }
  ctrlEnter("sql", runManual);
  ctrlEnter("ex-sql", function () { $("ex-check").click(); });

  $("copy-sql").onclick = async function () { flash(this, await window.Lab.copy($("sql").value)); };

  $("result").onclick = async function (e) {
    var kind = e.target.getAttribute("data-export");
    if (!kind || !state.lastSet) return;
    if (kind === "csv") window.Lab.download("sorgu-sonucu.csv", "\ufeff" + toDelimited(state.lastSet, ";"), "text/csv;charset=utf-8");
    else flash(e.target, await window.Lab.copy(toDelimited(state.lastSet, "\t")));
  };

  $("history").onclick = function (e) {
    var item = e.target.closest(".history-item");
    if (!item) return;
    var h = state.history[item.getAttribute("data-index")];
    switchDb(h.db);
    $("sql").value = h.sql;
    $("question").value = h.q;
    $("explain").hidden = true;
    $("sql").focus();
  };
  $("clear-history").onclick = function () {
    if (!state.history.length || !confirm("Sorgu geçmişi silinsin mi?")) return;
    state.history = [];
    save("history", state.history);
    renderHistory();
  };
  $("download-history").onclick = function () {
    if (!state.history.length) return;
    window.Lab.download("sorgu-gecmisi.sql", state.history.map(function (h) {
      return (h.q ? "-- " + h.q.replace(/[\r\n]+/g, " ") + "\n" : "") + h.sql.replace(/;\s*$/, "") + ";\n";
    }).join("\n"));
  };

  function loadCustom() {
    var script = $("custom-script").value;
    var msg = $("custom-msg");
    if (!script.trim()) { msg.innerHTML = '<div class="alert info">Önce SQL betiğini yapıştır.</div>'; return; }
    window.Lab.busy($("load-custom"), function () {
      return enqueue(async function () {
        /* The worker keeps the previous database if the new script fails. */
        try {
          var data = await call("init", { script: script }, 30000);
          state.custom = script;
          save("custom", script);
          loadedDb = "custom";
          state.schema = data.schema;
          renderSchema();
          setStatus("");
          $("result").innerHTML = "";
          msg.innerHTML = '<div class="alert ok">' + data.schema.length + " tablo hazır. Şimdi soru sorabilirsin.</div>";
        } catch (e) {
          loadedDb = null;
          msg.innerHTML = errorHtml(e.message);
          if (state.custom) await initDb("custom").catch(function () {});
          else { state.schema = []; renderSchema(); }
        }
      });
    }, msg);
  }
  $("load-custom").onclick = loadCustom;
  $("fill-custom").onclick = function () {
    $("custom-script").value = DATA.customSample;
    loadCustom();
  };
  $("custom-file").onchange = function () {
    var file = this.files[0], input = this;
    if (!file) return;
    if (file.size > 1024 * 1024) { $("custom-msg").innerHTML = '<div class="alert err">Dosya 1 MB sınırını aşıyor.</div>'; return; }
    file.text().then(function (text) { $("custom-script").value = text; input.value = ""; loadCustom(); });
  };

  $("ex-list").onclick = function (e) {
    var i = e.target.getAttribute("data-index");
    if (i !== null) openExercise(Number(i));
  };
  $("ex-sql").oninput = function () { drafts[state.exercise] = this.value; save("drafts", drafts); };
  $("ex-check").onclick = function () { window.Lab.busy($("ex-check"), checkExercise, $("ex-result")); };
  $("ex-hint").onclick = function () { $("ex-help").innerHTML = '<div class="alert info">💡 ' + esc(DATA.exercises[state.exercise].hint) + "</div>"; };
  $("ex-solution").onclick = function () { $("ex-help").innerHTML = "<pre>" + esc(DATA.exercises[state.exercise].solution) + "</pre>"; };
  $("ex-next").onclick = function () { openExercise((state.exercise + 1) % DATA.exercises.length); };

  /* ---------- start ---------- */
  startWorker();
  $("custom-script").value = state.custom;
  renderHistory();
  renderExercises();
  switchDb(state.db);
})();
