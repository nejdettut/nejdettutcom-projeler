// 90 günlük kariyer yol haritası: form → AI JSON plan → timeline with progress, .md/.ics export.
(function () {
  "use strict";

  var SLUG = "kariyer-yol-haritasi";
  var PLAN_KEY = "lab:" + SLUG + ":plan";
  var FORM_KEY = "lab:" + SLUG + ":form";
  var WEEKS = 12;
  var FIELDS = ["currentRole", "targetRole", "skills", "hours", "style", "notes"];

  var $ = function (id) { return document.getElementById(id); };
  var state = null; // { plan, form, done, startDate, remindTime, createdAt }

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ }
  }
  function persist() {
    if (!save(PLAN_KEY, state)) $("actionMsg").textContent = "Tarayıcı depolaması kapalı: ilerlemen bu sekme kapanınca silinir.";
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") node.textContent = attrs[k]; else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  /* ---------- plan normalisation ---------- */

  // Model output is untrusted: keep plain strings only and drop any URL it may have made up.
  function clean(v) {
    if (typeof v !== "string" && typeof v !== "number") return "";
    return String(v)
      .replace(/\[([^\]]*)\]\((?:https?:|www\.)[^)]*\)/gi, "$1")
      .replace(/\(?\s*(?:https?:\/\/|www\.)[^\s)]+\)?/gi, "")
      .replace(/\s+/g, " ").trim().slice(0, 400);
  }
  function cleanList(v, max) {
    return (Array.isArray(v) ? v : v ? [v] : []).map(clean).filter(Boolean).slice(0, max);
  }
  function normalizePlan(raw) {
    if (raw && clean(raw.error)) throw new Error(clean(raw.error));
    var weeks = (raw && Array.isArray(raw.weeks) ? raw.weeks : []).slice(0, WEEKS).map(function (w) {
      w = w || {};
      return {
        goal: clean(w.goal),
        tasks: cleanList(w.tasks, 6),
        resources: cleanList(w.resources, 4),
        project: clean(w.project),
        checkpoint: clean(w.checkpoint),
      };
    });
    var complete = weeks.length === WEEKS && weeks.every(function (w) { return w.goal && w.tasks.length; });
    if (!complete) throw new Error("Plan eksik geldi (12 hafta tamamlanamadı). Lütfen tekrar dene.");
    return { title: clean(raw.title), summary: clean(raw.summary), weeks: weeks };
  }

  /* ---------- progress and dates ---------- */

  function weekItems(week, i) {
    var items = week.tasks.map(function (t, j) { return { id: i + "-t" + j, kind: "task", text: t }; });
    if (week.project) items.push({ id: i + "-p", kind: "project", text: week.project });
    if (week.checkpoint) items.push({ id: i + "-c", kind: "checkpoint", text: week.checkpoint });
    return items;
  }
  function countDone(items) {
    return items.filter(function (it) { return state.done[it.id]; }).length;
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
  }
  function weekStart(i) {
    var d = parseDate(state.startDate);
    d.setDate(d.getDate() + 7 * i);
    return d;
  }
  function shortDate(d) { return d.toLocaleDateString("tr-TR", { day: "numeric", month: "long" }); }
  function currentWeek() {
    var today = parseDate(isoDate(new Date()));
    var days = Math.round((today - parseDate(state.startDate)) / 86400000);
    return days < 0 ? -1 : Math.floor(days / 7);
  }

  /* ---------- rendering ---------- */

  function checkRow(item) {
    var box = el("input", { type: "checkbox", "data-id": item.id });
    box.checked = !!state.done[item.id];
    return el("label", { class: "check" }, [box, el("span", { text: item.text })]);
  }

  function renderWeek(week, i, open) {
    var items = weekItems(week, i);
    var body = el("div", { class: "body" }, [el("h3", { text: "Görevler" })]);
    items.forEach(function (it) {
      if (it.kind === "project") body.appendChild(el("h3", { text: "Mini proje" }));
      if (it.kind === "checkpoint") body.appendChild(el("h3", { text: "Kontrol noktası" }));
      body.appendChild(checkRow(it));
    });
    if (week.resources.length) {
      body.appendChild(el("h3", { text: "Ücretsiz kaynaklar" }));
      body.appendChild(el("ul", { class: "res" }, week.resources.map(function (r) {
        var link = el("a", {
          href: "https://www.google.com/search?q=" + encodeURIComponent(r),
          target: "_blank", rel: "noopener", text: "ara",
          "aria-label": r + " için web'de ara",
        });
        return el("li", {}, [document.createTextNode(r + " · "), link]);
      })));
    }
    var details = el("details", { class: "card" }, [
      el("summary", {}, [
        el("span", { class: "meta" }, [
          el("span", { class: "pill", text: (i + 1) + ". hafta" }),
          el("span", { class: "date" }),
          el("span", { class: "count" }),
        ]),
        el("span", { class: "goal", text: week.goal }),
      ]),
      body,
    ]);
    details.open = open;
    return el("li", { class: "week", "data-week": i }, [el("span", { class: "dot", "aria-hidden": "true" }), details]);
  }

  function updateProgress() {
    var total = 0, done = 0, now = currentWeek();
    state.plan.weeks.forEach(function (week, i) {
      var items = weekItems(week, i), d = countDone(items);
      total += items.length;
      done += d;
      var li = $("timeline").children[i];
      var complete = d === items.length;
      li.classList.toggle("done", complete);
      li.classList.toggle("current", i === now);
      li.querySelector(".dot").textContent = complete ? "✓" : String(i + 1);
      var end = weekStart(i);
      end.setDate(end.getDate() + 6);
      li.querySelector(".date").textContent = shortDate(weekStart(i)) + " – " + shortDate(end) + (i === now ? " · bu hafta" : "");
      li.querySelector(".count").textContent = d + "/" + items.length;
    });
    var pct = total ? Math.round((done / total) * 100) : 0;
    $("progressText").textContent = done + " / " + total + " adım tamamlandı";
    $("progressPct").textContent = "%" + pct;
    $("progressBar").setAttribute("aria-valuenow", pct);
    $("progressBar").firstElementChild.style.width = pct + "%";
    $("nowText").textContent = pct === 100 ? "Tebrikler, yol haritanı tamamladın! 🎉"
      : now < 0 ? "Planın " + shortDate(weekStart(0)) + " tarihinde başlıyor."
      : now >= WEEKS ? "12 haftalık süre doldu. Kalan adımları tamamlayabilir ya da yeni bir plan oluşturabilirsin."
      : "Şu an " + (now + 1) + ". haftadasın.";
  }

  function render() {
    var has = !!state;
    $("planView").hidden = !has;
    $("empty").hidden = has;
    if (!has) return;
    $("planTitle").textContent = state.plan.title || state.form.currentRole + " → " + state.form.targetRole;
    $("planSummary").textContent = state.plan.summary + " (Haftada " + state.form.hours + " saat · " + state.form.style + ")";
    $("startDate").value = state.startDate;
    $("remindTime").value = state.remindTime;
    var open = Math.min(Math.max(currentWeek(), 0), WEEKS - 1);
    $("timeline").replaceChildren.apply($("timeline"), state.plan.weeks.map(function (w, i) { return renderWeek(w, i, i === open); }));
    updateProgress();
  }

  /* ---------- exports ---------- */

  function fileName(ext) {
    var map = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
    var base = state.form.targetRole.toLocaleLowerCase("tr-TR")
      .replace(/[çğıöşü]/g, function (c) { return map[c]; })
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
    return "yol-haritasi-" + (base || "plan") + "." + ext;
  }

  function toMarkdown() {
    var f = state.form;
    var out = ["# " + $("planTitle").textContent, "",
      "- Mevcut rol: " + f.currentRole, "- Hedef rol: " + f.targetRole,
      "- Haftalık süre: " + f.hours + " saat", "- Öğrenme tarzı: " + f.style,
      "- Başlangıç: " + state.startDate, "", state.plan.summary, ""];
    state.plan.weeks.forEach(function (w, i) {
      out.push("## " + (i + 1) + ". hafta (" + shortDate(weekStart(i)) + "): " + w.goal, "");
      weekItems(w, i).forEach(function (it) {
        var prefix = it.kind === "project" ? "**Mini proje:** " : it.kind === "checkpoint" ? "**Kontrol noktası:** " : "";
        out.push("- [" + (state.done[it.id] ? "x" : " ") + "] " + prefix + it.text);
      });
      if (w.resources.length) out.push("", "Kaynaklar: " + w.resources.join("; "));
      out.push("");
    });
    return out.join("\n");
  }

  function icsText(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  }
  // RFC 5545: lines longer than 75 octets are folded; never split a UTF-8 character.
  function fold(line) {
    var enc = new TextEncoder(), out = "", size = 0;
    Array.from(line).forEach(function (ch) {
      var n = enc.encode(ch).length;
      if (size + n > 75) { out += "\r\n "; size = 1; }
      out += ch;
      size += n;
    });
    return out;
  }
  function icsStamp(d) {
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "T" + pad(d.getHours()) + pad(d.getMinutes()) + "00";
  }

  function toICS() {
    var time = /^(\d{2}):(\d{2})/.exec(state.remindTime) || [0, "19", "00"];
    var now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nejdettut.com//Kariyer Yol Haritasi//TR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    state.plan.weeks.forEach(function (w, i) {
      var start = weekStart(i);
      start.setHours(+time[1], +time[2], 0, 0);
      var end = new Date(start.getTime() + 30 * 60000);
      var desc = ["Görevler:"].concat(w.tasks.map(function (t) { return "- " + t; }));
      if (w.project) desc.push("Mini proje: " + w.project);
      if (w.checkpoint) desc.push("Kontrol noktası: " + w.checkpoint);
      if (w.resources.length) desc.push("Kaynaklar: " + w.resources.join("; "));
      var title = (i + 1) + ". hafta: " + w.goal;
      lines.push("BEGIN:VEVENT",
        "UID:" + state.createdAt + "-w" + (i + 1) + "@kariyer-yol-haritasi.nejdettut.com",
        "DTSTAMP:" + now,
        "DTSTART:" + icsStamp(start),
        "DTEND:" + icsStamp(end),
        "SUMMARY:" + icsText(title),
        "DESCRIPTION:" + icsText(desc.join("\n")),
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(title), "TRIGGER:PT0M", "END:VALARM",
        "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  /* ---------- form ---------- */

  function readForm() {
    var f = {};
    FIELDS.forEach(function (k) { f[k] = $(k).value.trim(); });
    return f;
  }
  function fillForm(f) {
    FIELDS.forEach(function (k) { if (f && f[k] != null) $(k).value = f[k]; });
  }
  function buildInput(f) {
    return ["Mevcut rol: " + f.currentRole, "Hedef rol: " + f.targetRole,
      "Mevcut beceriler: " + (f.skills || "belirtilmedi"), "Haftalık süre: " + f.hours + " saat",
      "Öğrenme tarzı: " + f.style, "Ek not: " + (f.notes || "yok")].join("\n");
  }
  function showError(message) {
    $("formError").replaceChildren(el("div", { class: "alert err", role: "alert", text: message }));
  }

  function submit(event) {
    event.preventDefault();
    if ($("createBtn").disabled) return;
    var f = readForm(), hours = Number(f.hours);
    var bad = !f.currentRole ? "currentRole" : !f.targetRole ? "targetRole" : !(hours >= 1 && hours <= 40) ? "hours" : null;
    $("formError").replaceChildren();
    if (bad) {
      showError(bad === "hours" ? "Haftalık süreyi 1 ile 40 saat arasında gir." : "Şu anki rolünü ve hedef rolünü yaz.");
      $(bad).focus();
      return;
    }
    if (state && Object.keys(state.done).length && !confirm("Yeni plan, mevcut planını ve işaretlediklerini siler. Devam edilsin mi?")) return;

    $("loading").hidden = false;
    $("empty").hidden = true;
    Lab.busy($("createBtn"), async function () {
      var plan = normalizePlan(await Lab.aiJSON(SLUG, buildInput(f)));
      state = { plan: plan, form: f, done: {}, startDate: isoDate(new Date()), remindTime: "19:00", createdAt: Date.now() };
      $("actionMsg").textContent = "";
      persist();
      render();
      $("planTitle").focus({ preventScroll: true });
      $("planView").scrollIntoView({ behavior: "smooth", block: "start" });
    }, $("formError")).finally(function () {
      $("loading").hidden = true;
      $("empty").hidden = !!state;
    });
  }

  /* ---------- events ---------- */

  $("planForm").addEventListener("submit", submit);
  $("planForm").addEventListener("input", function () { save(FORM_KEY, readForm()); });
  $("sampleBtn").addEventListener("click", function () {
    fillForm({
      currentRole: "Muhasebe elemanı", targetRole: "Veri analisti",
      skills: "İyi düzeyde Excel (DÜŞEYARA, özet tablo), aylık raporlama, temel İngilizce",
      hours: "8", style: "Uygulayarak / proje yaparak", notes: "Hafta içi akşamları ve cumartesi çalışabiliyorum",
    });
    save(FORM_KEY, readForm());
  });

  $("timeline").addEventListener("change", function (e) {
    var id = e.target.getAttribute("data-id");
    if (!id) return;
    if (e.target.checked) state.done[id] = true; else delete state.done[id];
    persist();
    updateProgress();
  });
  ["startDate", "remindTime"].forEach(function (key) {
    $(key).addEventListener("change", function () {
      if (!$(key).value) { $(key).value = state[key]; return; }
      state[key] = $(key).value;
      persist();
      updateProgress();
    });
  });

  $("icsBtn").addEventListener("click", function () {
    Lab.download(fileName("ics"), toICS(), "text/calendar;charset=utf-8");
    $("actionMsg").textContent = "12 haftalık hatırlatma indirildi. Dosyayı açarak takvimine ekleyebilirsin.";
  });
  $("mdBtn").addEventListener("click", function () {
    Lab.download(fileName("md"), toMarkdown(), "text/markdown;charset=utf-8");
    $("actionMsg").textContent = "Plan indirildi.";
  });
  $("copyBtn").addEventListener("click", async function () {
    var ok = await Lab.copy(toMarkdown());
    $("actionMsg").textContent = ok ? "Plan panoya kopyalandı." : "Kopyalanamadı; .md olarak indirebilirsin.";
  });
  $("printBtn").addEventListener("click", function () { window.print(); });

  // Print every week expanded, then restore.
  var closed = [];
  window.addEventListener("beforeprint", function () {
    closed = Array.from(document.querySelectorAll(".week details:not([open])"));
    closed.forEach(function (d) { d.open = true; });
  });
  window.addEventListener("afterprint", function () {
    closed.forEach(function (d) { d.open = false; });
  });

  $("resetBtn").addEventListener("click", function () {
    if (!confirm("Plan ve işaretlediklerin silinsin mi?")) return;
    state = null;
    remove(PLAN_KEY);
    render();
    $("targetRole").focus();
  });

  /* ---------- init ---------- */

  fillForm(load(FORM_KEY));
  var stored = load(PLAN_KEY);
  if (stored && stored.plan && stored.form) {
    try {
      state = stored;
      state.plan = normalizePlan(state.plan);
      state.done = state.done || {};
      render();
    } catch (e) {
      state = null;
      render();
    }
  }
})();
