/* Git Komut Rehberi */
(function () {
  "use strict";
  var HISTORY_KEY = "lab:git-rehberi:history";
  var $ = function (id) { return document.getElementById(id); };
  var RISK = { low: "Düşük risk", medium: "Orta risk", high: "Yüksek risk" };
  var RANK = { low: 0, medium: 1, high: 2 };
  var SAMPLES = [
    "Son commit mesajını değiştirmek istiyorum",
    "Yanlışlıkla main'e commit attım, henüz push etmedim",
    "Push ettiğim hatalı commit'i geri almak istiyorum",
    "Merge sırasında çakışma çıktı, vazgeçmek istiyorum"
  ];

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "onclick") n.addEventListener("click", attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function badge(risk) {
    var icon = { low: "🟢", medium: "🟡", high: "🔴" }[risk];
    return el("span", { class: "risk " + risk, text: icon + " " + RISK[risk] });
  }
  function copyButton(text, label) {
    var b = el("button", { type: "button", class: "copy", text: label || "Kopyala", "aria-label": "Kopyala: " + text });
    b.addEventListener("click", function () {
      Lab.copy(text).then(function (ok) {
        b.textContent = ok ? "Kopyalandı" : "Kopyalanamadı";
        setTimeout(function () { b.textContent = label || "Kopyala"; }, 1500);
      });
    });
    return b;
  }
  function commandList(commands) {
    return el("ol", { class: "cmds" }, commands.map(function (c) {
      return el("li", {}, [
        el("div", { class: "cmd-line" }, [el("code", { text: c.cmd }), copyButton(c.cmd)]),
        el("p", { class: "explain", text: c.explanation })
      ]);
    }));
  }

  /* ---------- tabs ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  function selectTab(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !on;
    });
    stopPlay();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      var next = tabs[(i + step + tabs.length) % tabs.length];
      next.focus(); selectTab(next);
    });
  });

  /* ---------- AI assistant ---------- */
  // Client-side safety net: never show a lower risk than the command itself implies.
  var DANGER = [
    [/\bgit\s+reset\b.*--hard/, "high", "reset --hard kaydedilmemiş değişiklikleri kalıcı olarak siler."],
    [/\bgit\s+push\b.*(\s--force(?!-with-lease)\b|\s-f\b|\s\+\S)/, "high", "Zorla push, uzak depodaki başkalarının commit'lerini silebilir. --force-with-lease daha güvenlidir."],
    [/\bgit\s+push\b.*--force-with-lease/, "high", "Zorla push uzak geçmişin üzerine yazar; ortak dalda ekibe haber ver."],
    [/\bgit\s+clean\b.*\s-[a-z]*f/, "high", "git clean dosyaları geri dönüşsüz siler; önce git clean -nd ile bak."],
    [/\bgit\s+(restore(?!\s+--staged)|checkout\s+(--\s|\.))/, "high", "Bu komut dosyadaki kaydedilmemiş değişikliklerin üzerine yazar."],
    [/\bgit\s+(filter-repo|filter-branch)\b/, "high", "Tüm geçmiş yeniden yazılır; önce deponun yedeğini al."],
    [/\bgit\s+branch\b.*\s-D\b/, "high", "branch -D birleştirilmemiş commit'leri sahipsiz bırakır."],
    [/\bgit\s+stash\s+(drop|clear)\b/, "medium", "Silinen stash'i geri getirmek zordur."],
    [/\bgit\s+(rebase(?!\s+--(abort|continue))|commit\b.*--amend|reset(?!\s+HEAD\s+--)\b)/, "medium", "Bu komut commit geçmişini değiştirir; push edilmiş commit'lerde dikkatli ol."],
    [/(^|\s)(rm\s+-[a-z]*r|del\s+\/s|Remove-Item)\b/i, "high", "Bu komut dosyaları kalıcı olarak siler."]
  ];

  function normalize(data) {
    var str = function (v) { return typeof v === "string" ? v.trim() : ""; };
    var r = {
      summary: str(data && data.summary),
      commands: (Array.isArray(data && data.commands) ? data.commands : [])
        .map(function (c) { return { cmd: str(c && c.cmd), explanation: str(c && c.explanation) }; })
        .filter(function (c) { return c.cmd; }).slice(0, 10),
      risk: Object.prototype.hasOwnProperty.call(RANK, data && data.risk) ? data.risk : "medium",
      warnings: (Array.isArray(data && data.warnings) ? data.warnings : []).map(str).filter(Boolean),
      undo: str(data && data.undo)
    };
    r.commands.forEach(function (c) {
      DANGER.some(function (d) {
        if (!d[0].test(c.cmd)) return false;
        if (RANK[d[1]] > RANK[r.risk]) r.risk = d[1];
        if (r.warnings.indexOf(d[2]) < 0) r.warnings.push(d[2]);
        return true;
      });
    });
    if (!r.commands.length && !r.summary && !r.warnings.length) throw new Error("Yapay zekâ bir komut önermedi. Durumu biraz daha ayrıntılı anlat.");
    return r;
  }

  function toText(question, r) {
    var lines = ["# Git Komut Rehberi", "", "Durum: " + question];
    if (r.summary) lines.push("", r.summary);
    if (r.commands.length) {
      lines.push("", "Risk: " + RISK[r.risk], "", "## Komutlar");
      r.commands.forEach(function (c, i) { lines.push("", (i + 1) + ". " + c.explanation, "    " + c.cmd); });
    }
    if (r.warnings.length) lines.push("", "## Uyarılar", "", r.warnings.map(function (w) { return "- " + w; }).join("\n"));
    if (r.undo) lines.push("", "## Geri alma", "", r.undo);
    return lines.join("\n") + "\n";
  }

  function renderResult(question, r) {
    var has = r.commands.length > 0;
    var card = el("div", { class: "card" }, [
      el("div", { class: "row between" }, [el("h2", { text: has ? "Önerilen adımlar" : "Komut önerilmedi" }), has ? badge(r.risk) : null]),
      r.summary ? el("p", { text: r.summary }) : null,
      has ? commandList(r.commands) : null
    ]);
    if (r.warnings.length) {
      card.appendChild(el("div", { class: "alert info" }, [
        el("strong", { text: "Dikkat" }),
        el("ul", {}, r.warnings.map(function (w) { return el("li", { text: w }); }))
      ]));
    }
    if (r.undo) {
      card.appendChild(el("h3", { text: "↩️ Geri almak istersen" }));
      card.appendChild(el("p", { text: r.undo }));
    }
    if (has) {
      card.appendChild(el("div", { class: "row" }, [
        copyButton(r.commands.map(function (c) { return c.cmd; }).join("\n"), "Tüm komutları kopyala"),
        el("button", { type: "button", class: "ghost", text: "İndir (.md)", onclick: function () { Lab.download("git-cozum.md", toText(question, r), "text/markdown;charset=utf-8"); } })
      ]));
      card.appendChild(el("p", { class: "muted small", text: "Komutları sırayla çalıştırmadan önce açıklamalarını oku; emin değilsen önce git status ile durumunu kontrol et." }));
    }
    $("result").replaceChildren(card);
  }

  function loadHistory() {
    try {
      var h = JSON.parse(localStorage.getItem(HISTORY_KEY));
      return Array.isArray(h) ? h.filter(function (x) { return x && typeof x.q === "string" && x.r; }) : [];
    } catch (e) { return []; }
  }
  function saveHistory(list) { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch (e) { /* storage unavailable */ } }
  function renderHistory() {
    var list = loadHistory();
    $("history-card").hidden = !list.length;
    $("history-list").replaceChildren.apply($("history-list"), list.map(function (item) {
      return el("li", {}, [el("button", { type: "button", class: "ghost", text: item.q, onclick: function () {
        try {
          var r = normalize(item.r);
          $("situation").value = item.q;
          renderResult(item.q, r);
          $("result").scrollIntoView({ behavior: "smooth", block: "start" });
        } catch (e) { /* broken record */ }
      } })]);
    }));
  }
  $("history-clear").addEventListener("click", function () { saveHistory([]); renderHistory(); });

  SAMPLES.forEach(function (s) {
    $("examples").appendChild(el("button", { type: "button", class: "chip", text: s, onclick: function () { $("situation").value = s; $("situation").focus(); } }));
  });
  var sampleIndex = 0;
  $("sample-btn").addEventListener("click", function () {
    $("situation").value = SAMPLES[sampleIndex++ % SAMPLES.length];
    $("situation").focus();
  });
  $("situation").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("ask-form").requestSubmit(); }
  });
  $("ask-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if ($("ask-btn").disabled) return;
    var q = $("situation").value.trim();
    if (q.length < 8) {
      $("ask-error").replaceChildren(el("div", { class: "alert err", text: "Durumunu en az birkaç kelimeyle anlat." }));
      $("situation").focus();
      return;
    }
    $("result").replaceChildren();
    Lab.busy($("ask-btn"), async function () {
      var r = normalize(await Lab.aiJSON("git-rehberi", "Durum: " + q));
      renderResult(q, r);
      if (r.commands.length) {
        saveHistory([{ q: q, r: r }].concat(loadHistory().filter(function (x) { return x.q !== q; })).slice(0, 8));
        renderHistory();
      }
    }, $("ask-error"));
  });

  /* ---------- offline cheat sheet ---------- */
  var activeGroup = "all";
  function fold(s) {
    return s.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/['’]/g, "");
  }
  function haystack(item) {
    return fold([item[0], item[2].map(function (c) { return c[0] + " " + c[1]; }).join(" "), item[3] || "", item[4] || ""].join(" "));
  }
  function renderSheet() {
    var words = fold($("search").value).split(/\s+/).filter(Boolean);
    var total = 0, out = [];
    GitSheet.forEach(function (group) {
      if (activeGroup !== "all" && activeGroup !== group.id) return;
      var items = group.items.filter(function (it) {
        var h = haystack(it);
        return words.every(function (w) { return h.indexOf(w) >= 0; });
      });
      if (!items.length) return;
      total += items.length;
      out.push(el("h2", { text: group.title }));
      items.forEach(function (it) {
        var body = el("div", { class: "body" }, [
          commandList(it[2].map(function (c) { return { cmd: c[0], explanation: c[1] }; })),
          it[3] ? el("div", { class: "alert info", text: "⚠️ " + it[3] }) : null,
          it[4] ? el("p", { class: "small", text: "↩️ Geri alma: " + it[4] }) : null
        ]);
        out.push(el("details", { class: "item" }, [el("summary", {}, [el("span", { text: it[0] }), badge(it[1])]), body]));
      });
    });
    if (!total) out.push(el("div", { class: "card", text: "Eşleşen senaryo yok. Daha kısa bir kelime dene veya “Durumunu anlat” sekmesinden sor." }));
    $("sheet").replaceChildren.apply($("sheet"), out);
    $("count").textContent = total + " senaryo";
  }
  [{ id: "all", title: "Tümü" }].concat(GitSheet).forEach(function (g) {
    var b = el("button", { type: "button", class: "chip", text: g.title, "aria-pressed": g.id === "all", onclick: function () {
      activeGroup = g.id;
      Array.prototype.forEach.call($("groups").children, function (c) { c.setAttribute("aria-pressed", c === b); });
      renderSheet();
    } });
    $("groups").appendChild(b);
  });
  $("search").addEventListener("input", renderSheet);
  $("download-sheet").addEventListener("click", function () {
    var md = ["# Git Kopya Kâğıdı — nejdettut.com"];
    GitSheet.forEach(function (g) {
      md.push("", "## " + g.title);
      g.items.forEach(function (it) {
        md.push("", "### " + it[0] + " (" + RISK[it[1]] + ")", "", "```bash");
        it[2].forEach(function (c) { md.push("# " + c[1], c[0]); });
        md.push("```");
        if (it[3]) md.push("", "Not: " + it[3]);
        if (it[4]) md.push("", "Geri alma: " + it[4]);
      });
    });
    Lab.download("git-kopya-kagidi.md", md.join("\n") + "\n", "text/markdown;charset=utf-8");
  });

  /* ---------- commit graph visualizer ---------- */
  // Commit: [id, column, lane, parentIds, options]
  function c(id, col, lane, parents, extra) { return Object.assign({ id: id, col: col, lane: lane, parents: parents || [] }, extra); }
  function step(cmd, note, commits, branches, head) { return { cmd: cmd, note: note, commits: commits, branches: branches, head: head }; }
  var A = c("C1", 0, 0), B = c("C2", 1, 0, ["C1"]);
  var M3 = c("C3", 2, 0, ["C2"]), M4 = c("C4", 3, 0, ["C3"]);
  var F3 = c("C3", 2, 1, ["C2"]), F4 = c("C4", 3, 1, ["C3"]), N5 = c("C5", 2, 0, ["C2"]);
  var N4 = c("C4", 2, 0, ["C2"]), M5 = c("M5", 3, 0, ["C4", "C3"]);
  var R3 = c("C3'", 3, 0, ["C5"], { from: "C3" }), R4 = c("C4'", 4, 0, ["C3'"], { from: "C4" });
  var oldF3 = Object.assign({}, F3, { fade: true }), oldF4 = Object.assign({}, F4, { fade: true });

  var SCENARIOS = [
    { name: "commit", steps: [
      step("git log --oneline", "main dalında iki commit var. Dal etiketi son commit'i gösterir.", [A, B], { main: "C2" }, "main"),
      step('git commit -m "C3"', "Yeni commit öncekine bağlanır; main ve HEAD ona ilerler.", [A, B, M3], { main: "C3" }, "main"),
      step('git commit -m "C4"', "Her commit bir öncekini hatırlar; geçmiş böyle oluşur.", [A, B, M3, M4], { main: "C4" }, "main")
    ] },
    { name: "branch", steps: [
      step("git log --oneline", "main dalındayız.", [A, B], { main: "C2" }, "main"),
      step("git switch -c ozellik", "Dal açmak yeni commit oluşturmaz; aynı commit'e ikinci bir etiket koyar.", [A, B], { main: "C2", ozellik: "C2" }, "ozellik"),
      step('git commit -m "C3"', "Yalnızca üzerinde olduğun dal ilerler. main yerinde kalır.", [A, B, F3], { main: "C2", ozellik: "C3" }, "ozellik"),
      step("git switch main", "HEAD main'e döner; dosyaların da C2'deki hâline döner.", [A, B, F3], { main: "C2", ozellik: "C3" }, "main"),
      step('git commit -m "C4"', "Artık iki dal ayrıştı: her birinde diğerinde olmayan bir commit var.", [A, B, F3, N4], { main: "C4", ozellik: "C3" }, "main")
    ] },
    { name: "merge", steps: [
      step("git switch main", "main (C4) ve ozellik (C3) ayrışmış durumda.", [A, B, F3, N4], { main: "C4", ozellik: "C3" }, "main"),
      step("git merge ozellik", "İki ebeveynli bir birleştirme commit'i (M5) oluşur. Mevcut commit'ler değişmez; ozellik yerinde kalır.", [A, B, F3, N4, M5], { main: "M5", ozellik: "C3" }, "main"),
      step("git branch -d ozellik", "Birleştirilen dalın etiketi güvenle silinir; C3 geçmişte kalır.", [A, B, F3, N4, M5], { main: "M5" }, "main")
    ] },
    { name: "rebase", steps: [
      step("git switch ozellik", "ozellik dalında C3 ve C4 var; bu sırada main'e C5 gelmiş.", [A, B, F3, F4, N5], { main: "C5", ozellik: "C4" }, "ozellik"),
      step("git rebase main", "C3 ve C4, C5'in üstüne yeniden uygulanır. C3' ve C4' yeni kimlikli kopyalardır; eskiler sahipsiz kalır.", [A, B, oldF3, oldF4, N5, R3, R4], { main: "C5", ozellik: "C4'" }, "ozellik"),
      step("git switch main", "HEAD main'e geçer.", [A, B, oldF3, oldF4, N5, R3, R4], { main: "C5", ozellik: "C4'" }, "main"),
      step("git merge ozellik", "Geçmiş düz olduğu için birleştirme commit'i gerekmez: main ileri sarılır (fast-forward).", [A, B, N5, R3, R4], { main: "C4'", ozellik: "C4'" }, "main")
    ] },
    { name: "revert", steps: [
      step("git log --oneline", "C3 hatalı çıktı ve başkaları da bu geçmişi almış.", [A, B, M3], { main: "C3" }, "main"),
      step("git revert HEAD", "C3'ün tersini yapan yeni bir commit (R4) eklenir. Geçmiş silinmez; ortak dallar için güvenlidir.", [A, B, M3, c("R4", 3, 0, ["C3"])], { main: "R4" }, "main")
    ] },
    { name: "reset", steps: [
      step("git log --oneline", "Son commit (C3) henüz push edilmedi ve geri almak istiyorsun.", [A, B, M3], { main: "C3" }, "main"),
      step("git reset --soft HEAD~1", "main etiketi C2'ye döner. C3 artık dalda değil ama değişiklikleri sahnede bekliyor.", [A, B, Object.assign({}, M3, { fade: true })], { main: "C2" }, "main")
    ] }
  ];

  var NS = "http://www.w3.org/2000/svg";
  var svg = $("graph"), current = 0, index = 0, timer = null, drawn = {};
  function svgEl(tag, attrs, text) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function pos(n) { return { x: 48 + n.col * 96, y: n.lane ? 172 : 92 }; }
  function place(node, p) { node.style.transform = "translate(" + p.x + "px," + p.y + "px)"; }

  function renderGraph() {
    var scenario = SCENARIOS[current], s = scenario.steps[index];
    var byId = {}, keep = {};
    s.commits.forEach(function (n) { byId[n.id] = n; });

    s.commits.forEach(function (n) {
      n.parents.forEach(function (pid) {
        var parent = byId[pid];
        if (!parent) return;
        var key = "e:" + n.id + ":" + pid, a = pos(parent), b = pos(n), mid = (a.x + b.x) / 2;
        var path = drawn[key];
        if (!path) { path = drawn[key] = svgEl("path", { opacity: 0 }); svg.insertBefore(path, svg.firstChild); }
        path.setAttribute("d", "M" + a.x + " " + a.y + " C" + mid + " " + a.y + " " + mid + " " + b.y + " " + b.x + " " + b.y);
        path.setAttribute("class", "edge" + (n.fade ? " fade" : ""));
        keep[key] = true;
      });
    });

    s.commits.forEach(function (n) {
      var key = "n:" + n.id, g = drawn[key];
      if (!g) {
        g = drawn[key] = svgEl("g");
        g.appendChild(svgEl("circle", { r: 22 }));
        g.appendChild(svgEl("text", {}, n.id));
        var origin = n.from && drawn["n:" + n.from] ? byId[n.from] : null;
        place(g, pos(origin || n));
        g.style.opacity = 0;
        svg.appendChild(g);
        g.getBoundingClientRect();
        g.style.opacity = "";
      }
      g.setAttribute("class", "node lane" + n.lane + (n.fade ? " fade" : ""));
      place(g, pos(n));
      keep[key] = true;
    });

    var stacked = {};
    Object.keys(s.branches).forEach(function (name) {
      var target = byId[s.branches[name]], key = "b:" + name, g = drawn[key];
      var isHead = s.head === name, text = isHead ? "HEAD → " + name : name;
      var w = text.length * 8.2 + 14, p = pos(target), level = stacked[target.id] || 0;
      stacked[target.id] = level + 1;
      if (!g) {
        g = drawn[key] = svgEl("g");
        g.appendChild(svgEl("rect", { y: -13, height: 26, rx: 8 }));
        g.appendChild(svgEl("text"));
        svg.appendChild(g);
      }
      g.setAttribute("class", "label" + (isHead ? " head" : ""));
      g.firstChild.setAttribute("x", -w / 2);
      g.firstChild.setAttribute("width", w);
      g.lastChild.textContent = text;
      var dir = target.lane ? 1 : -1;
      var x = Math.min(Math.max(p.x, w / 2 + 3), 480 - w / 2 - 3);
      place(g, { x: x, y: p.y + dir * (42 + level * 30) });
      svg.appendChild(g);
      keep[key] = true;
    });

    Object.keys(drawn).forEach(function (key) {
      if (!keep[key]) { drawn[key].remove(); delete drawn[key]; }
      else if (key[0] === "e") drawn[key].removeAttribute("opacity");
    });

    svg.setAttribute("aria-label", "Commit grafiği. " + s.note);
    $("step-cmd").textContent = "$ " + s.cmd;
    $("step-note").textContent = s.note;
    $("step-count").textContent = "Adım " + (index + 1) + " / " + scenario.steps.length;
    $("next-step").disabled = index === scenario.steps.length - 1;
  }

  function stopPlay() {
    clearInterval(timer); timer = null;
    if ($("play")) $("play").textContent = "Oynat";
  }
  function restart(i) {
    stopPlay();
    current = i; index = 0; drawn = {};
    svg.replaceChildren();
    renderGraph();
  }
  function advance() {
    if (index < SCENARIOS[current].steps.length - 1) { index++; renderGraph(); }
    if (index === SCENARIOS[current].steps.length - 1) stopPlay();
  }
  SCENARIOS.forEach(function (sc, i) {
    var b = el("button", { type: "button", class: "chip", text: sc.name, "aria-pressed": i === 0, onclick: function () {
      Array.prototype.forEach.call($("scenarios").children, function (x) { x.setAttribute("aria-pressed", x === b); });
      restart(i);
    } });
    $("scenarios").appendChild(b);
  });
  $("next-step").addEventListener("click", function () { stopPlay(); advance(); });
  $("reset").addEventListener("click", function () { restart(current); });
  $("play").addEventListener("click", function () {
    if (timer) { stopPlay(); return; }
    if (index === SCENARIOS[current].steps.length - 1) restart(current);
    $("play").textContent = "Duraklat";
    timer = setInterval(advance, 1800);
    advance();
  });

  renderHistory();
  renderSheet();
  restart(0);
})();
