(function () {
  "use strict";

  var SLUG = "readme-olusturucu";
  var STORE = "lab:" + SLUG + ":state";
  var MAX_INPUT = 6000;
  var TEXT_FIELDS = ["name", "tagline", "features", "repo", "install", "run", "usage", "author", "license", "lang", "roadmapItems"];
  var FLAGS = ["badges", "toc", "screenshots", "contributing", "roadmap"];
  var SUGGESTIONS = ["Python", "JavaScript", "TypeScript", "HTML", "CSS", "React", "Next.js", "Node.js", "Flask", "Supabase", "Arduino"];

  var SAMPLE = {
    name: "Ödev Takip",
    tagline: "Öğrencilerin ödevlerini ve teslim tarihlerini tek ekrandan izlemesini sağlayan basit bir web uygulaması.",
    features: "Ders bazında ödev ekleme, düzenleme ve silme\nTeslim tarihine göre sıralama\nYaklaşan ödevler için renkli uyarı\nVerileri tarayıcıda saklama",
    repo: "https://github.com/kullanici/odev-takip",
    install: "git clone https://github.com/kullanici/odev-takip.git\ncd odev-takip\npip install -r requirements.txt",
    run: "python app.py",
    usage: "Tarayıcıda http://localhost:5000 adresini aç. “Yeni ödev” düğmesine bas, dersi ve teslim tarihini gir.",
    author: "Ayşe Yılmaz",
    license: "MIT",
    lang: "tr",
    roadmapItems: "E-posta ile hatırlatma\nÖğretmen paneli\nMobil uygulama",
    tech: ["Python", "Flask", "JavaScript", "SQLite"],
    badges: true, toc: true, screenshots: true, contributing: true, roadmap: true
  };

  var LICENSE_NAMES = { "MIT": "MIT", "Apache-2.0": "Apache 2.0", "GPL-3.0": "GNU GPL v3.0", "BSD-3-Clause": "BSD 3-Clause" };

  var STRINGS = {
    tr: {
      toc: "İçindekiler", features: "Özellikler", tech: "Kullanılan Teknolojiler", shots: "Ekran Görüntüleri",
      install: "Kurulum", run: "Çalıştırma", usage: "Kullanım", roadmap: "Yol Haritası", contributing: "Katkıda Bulunma",
      license: "Lisans", author: "Geliştiren", clone: "Depoyu bilgisayarına indir:", shotAlt: "Ana ekran",
      shotNote: "Ekran görüntünü `docs/ekran-goruntusu.png` olarak ekle.",
      steps: ["Depoyu çatalla (fork).", "Yeni bir dal aç: `git checkout -b ozellik/yeni-ozellik`", "Değişikliklerini kaydet: `git commit -m \"Yeni özellik eklendi\"`", "Dalını gönder: `git push origin ozellik/yeni-ozellik`", "Bir çekme isteği (pull request) aç."],
      licensed: function (n) { return "Bu proje **" + n + "** lisansı ile lisanslanmıştır. Ayrıntılar için `LICENSE` dosyasına bak."; },
      reserved: "Tüm hakları saklıdır. İzin alınmadan kopyalanamaz veya dağıtılamaz.",
      licenseBadge: "Lisans"
    },
    en: {
      toc: "Table of Contents", features: "Features", tech: "Tech Stack", shots: "Screenshots",
      install: "Installation", run: "Running", usage: "Usage", roadmap: "Roadmap", contributing: "Contributing",
      license: "License", author: "Author", clone: "Clone the repository:", shotAlt: "Main screen",
      shotNote: "Add your screenshot as `docs/screenshot.png`.",
      steps: ["Fork the repository.", "Create a branch: `git checkout -b feature/new-feature`", "Commit your changes: `git commit -m \"Add new feature\"`", "Push the branch: `git push origin feature/new-feature`", "Open a pull request."],
      licensed: function (n) { return "This project is licensed under the **" + n + "** License. See the `LICENSE` file for details."; },
      reserved: "All rights reserved. No copying or distribution without permission.",
      licenseBadge: "License"
    }
  };

  var $ = function (id) { return document.getElementById(id); };
  var tech = [];
  var previous = null;       // editor content before the last generation
  var lastGenerated = "";    // used to detect manual edits

  /* ---------- form state ---------- */

  function readForm() {
    var d = { tech: tech.slice() };
    TEXT_FIELDS.forEach(function (k) { d[k] = $(k).value.trim(); });
    FLAGS.forEach(function (k) { d[k] = $(k).checked; });
    return d;
  }

  function fillForm(d) {
    TEXT_FIELDS.forEach(function (k) {
      $(k).value = typeof d[k] === "string" ? d[k] : (k === "license" ? "MIT" : k === "lang" ? "tr" : "");
    });
    FLAGS.forEach(function (k) { $(k).checked = typeof d[k] === "boolean" ? d[k] : (k === "badges" || k === "toc"); });
    tech = Array.isArray(d.tech) ? d.tech.filter(function (t) { return typeof t === "string"; }).slice(0, 20) : [];
    renderChips();
    $("roadmapBox").hidden = !$("roadmap").checked;
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ form: readForm(), markdown: $("editor").value, generated: lastGenerated })); } catch (e) { /* storage unavailable */ }
  }

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || null; } catch (e) { return null; }
  }

  /* ---------- tech chips ---------- */

  function renderChips() {
    $("chips").innerHTML = tech.map(function (t, i) {
      return '<li><button type="button" data-i="' + i + '" aria-label="' + Lab.esc(t) + ' teknolojisini kaldır">' + Lab.esc(t) + " ✕</button></li>";
    }).join("");
    var have = tech.map(function (t) { return t.toLowerCase(); });
    $("suggest").innerHTML = SUGGESTIONS.filter(function (s) { return have.indexOf(s.toLowerCase()) < 0; })
      .map(function (s) { return '<button type="button" data-tech="' + s + '">+ ' + s + "</button>"; }).join("");
  }

  function addTech(value) {
    value.split(",").forEach(function (part) {
      var t = part.trim().slice(0, 40);
      var exists = tech.some(function (x) { return x.toLowerCase() === t.toLowerCase(); });
      if (t && !exists && tech.length < 20) tech.push(t);
    });
    renderChips();
    save();
  }

  /* ---------- offline template ---------- */

  function lines(text) {
    return text.split(/\r?\n/).map(function (l) { return l.replace(/^\s*[-*•]\s+/, "").trim(); }).filter(Boolean);
  }

  function codeBlock(code) {
    var fence = code.indexOf("```") >= 0 ? "~~~~" : "```";
    return fence + "bash\n" + code + "\n" + fence;
  }

  function badge(label, color) {
    var safe = label.replace(/-/g, "--").replace(/_/g, "__").replace(/ /g, "_");
    var url = "https://img.shields.io/badge/" + encodeURIComponent(safe).replace(/\(/g, "%28").replace(/\)/g, "%29") + "-" + color;
    return "![" + label.replace(/[\[\]]/g, "") + "](" + url + ")";
  }

  function anchor(title) {
    return title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "").replace(/\s/g, "-");
  }

  function buildTemplate(d) {
    var s = STRINGS[d.lang] || STRINGS.tr;
    var head = ["# " + d.name];
    if (d.tagline) head.push("> " + d.tagline);
    if (d.badges) {
      var badges = d.tech.map(function (t) { return badge(t, "4F46E5"); });
      if (LICENSE_NAMES[d.license]) badges.push(badge(s.licenseBadge + " " + LICENSE_NAMES[d.license], "16A34A"));
      if (badges.length) head.push(badges.join(" "));
    }

    var sections = [];
    var add = function (title, body) { if (body) sections.push({ title: title, body: body }); };

    add(s.features, lines(d.features).map(function (f) { return "- " + f; }).join("\n"));
    add(s.tech, d.tech.map(function (t) { return "- " + t; }).join("\n"));
    if (d.screenshots) {
      var file = d.lang === "en" ? "docs/screenshot.png" : "docs/ekran-goruntusu.png";
      add(s.shots, "![" + s.shotAlt + "](" + file + ")\n\n" + s.shotNote);
    }
    var install = [];
    if (d.repo && !/\bgit\s+clone\b/.test(d.install)) {
      var dir = d.repo.replace(/\/+$/, "").replace(/\.git$/, "").split("/").pop();
      install.push(s.clone, codeBlock("git clone " + d.repo + "\ncd " + dir));
    }
    if (d.install) install.push(codeBlock(d.install));
    add(s.install, install.join("\n\n"));
    add(s.run, d.run && codeBlock(d.run));
    add(s.usage, d.usage);
    if (d.roadmap) add(s.roadmap, lines(d.roadmapItems).map(function (r) { return "- [ ] " + r; }).join("\n") || "- [ ] ...");
    if (d.contributing) add(s.contributing, s.steps.map(function (x, i) { return (i + 1) + ". " + x; }).join("\n"));
    if (d.license === "proprietary") add(s.license, s.reserved);
    else if (LICENSE_NAMES[d.license]) add(s.license, s.licensed(LICENSE_NAMES[d.license]));
    add(s.author, d.author);

    if (d.toc && sections.length > 2) {
      head.push("## " + s.toc + "\n\n" + sections.map(function (x) { return "- [" + x.title + "](#" + anchor(x.title) + ")"; }).join("\n"));
    }
    return head.concat(sections.map(function (x) { return "## " + x.title + "\n\n" + x.body; })).join("\n\n") + "\n";
  }

  /* ---------- AI ---------- */

  function buildAiInput(d) {
    var on = function (v) { return v ? "evet" : "hayır"; };
    var block = function (label, v) { return v ? label + ":\n" + v : label + ": (belirtilmedi)"; };
    var license = d.license === "none" ? "lisans bölümü yazma" : d.license === "proprietary" ? "Tüm hakları saklıdır" : LICENSE_NAMES[d.license];
    return [
      "README dili: " + (d.lang === "en" ? "İngilizce" : "Türkçe"),
      "Proje adı: " + d.name,
      "Tek cümlelik tanım: " + d.tagline,
      block("Özellikler", d.features),
      "Teknolojiler: " + (d.tech.join(", ") || "(belirtilmedi)"),
      "Depo adresi: " + (d.repo || "(belirtilmedi)"),
      block("Kurulum komutları", d.install),
      block("Çalıştırma komutları", d.run),
      block("Kullanım", d.usage),
      "Geliştiren: " + (d.author || "(belirtilmedi)"),
      "Lisans: " + license,
      "Rozetler: " + on(d.badges),
      "İçindekiler: " + on(d.toc),
      "Ekran görüntüsü alanı: " + on(d.screenshots),
      "Katkıda bulunma bölümü: " + on(d.contributing),
      "Yol haritası bölümü: " + on(d.roadmap),
      d.roadmap ? block("Yol haritası maddeleri", d.roadmapItems) : ""
    ].join("\n").trim();
  }

  // Removes a ``` wrapper around the whole answer, if the model added one.
  function cleanAnswer(text) {
    var t = String(text || "").trim();
    var m = t.match(/^(`{3,}|~{3,})(?:markdown|md)?[ \t]*\n([\s\S]*)\n\1$/i);
    return (m ? m[2] : t).trim();
  }

  /* ---------- preview ---------- */

  // Lab.md has no code fences, images or quotes, so those are handled here.
  function renderMarkdown(src) {
    var kept = [];
    var keep = function (html) { kept.push(html); return "\u0001" + (kept.length - 1) + "\u0001"; };
    var image = function (alt, url) {
      if (/^https:\/\/img\.shields\.io\//.test(url)) return '<span class="badge">' + Lab.esc(alt) + "</span>";
      return '<span class="img-ph">🖼️ ' + Lab.esc(alt || "Görsel") + " (" + Lab.esc(url) + ")</span>";
    };
    var inline = function (line) {
      return line
        .replace(/`([^`]+)`/g, function (_, c) { return keep("<code>" + Lab.esc(c) + "</code>"); })
        .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, a, u) { return keep(image(a, u)); })
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, u) {
          return keep(/^https?:/.test(u)
            ? '<a href="' + Lab.esc(u) + '" target="_blank" rel="noopener">' + Lab.esc(t) + "</a>"
            : '<span class="fake-link">' + Lab.esc(t) + "</span>");
        })
        .replace(/^(\s*[-*]\s+)\[ \]/, "$1☐").replace(/^(\s*[-*]\s+)\[[xX]\]/, "$1☑");
    };

    var input = src.replace(/\u0001/g, "").replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
    var html = "", text = [], quote = [];
    var flush = function () {
      if (text.length) { html += Lab.md(text.join("\n")); text = []; }
      if (quote.length) { html += "<blockquote>" + Lab.md(quote.join("\n")) + "</blockquote>"; quote = []; }
    };
    for (var i = 0; i < input.length; i++) {
      var line = input[i];
      var open = line.match(/^\s*(`{3,}|~{3,})/);
      if (open) {
        var code = [], fence = open[1];
        var closes = function (l) { var t = l.trim(); return t.length >= fence.length && t === fence[0].repeat(t.length); };
        for (i++; i < input.length && !closes(input[i]); i++) code.push(input[i]);
        flush();
        html += "<pre><code>" + Lab.esc(code.join("\n")) + "</code></pre>";
      } else if (/^\s*>/.test(line)) {
        if (text.length) flush();
        quote.push(inline(line.replace(/^\s*>\s?/, "")));
      } else if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flush(); html += "<hr>";
      } else {
        if (quote.length) flush();
        text.push(inline(line));
      }
    }
    flush();
    // Placeholders can nest (code inside a link label), so restore until none remain.
    var restore = function (s) { return s.replace(/\u0001(\d+)\u0001/g, function (_, n) { return restore(kept[+n] || ""); }); };
    return restore(html);
  }

  function refresh() {
    var v = $("editor").value;
    $("preview").innerHTML = v.trim() ? renderMarkdown(v) : '<p class="empty">Henüz README yok.<br>“Örnekle doldur” ile hemen deneyebilirsin.</p>';
    $("copyBtn").disabled = $("downloadBtn").disabled = !v.trim();
  }

  /* ---------- actions ---------- */

  function showView(view) {
    document.querySelector(".panes").dataset.view = view;
    document.querySelectorAll(".tabs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.view === view)); });
  }

  function validate() {
    var missing = ["name", "tagline"].filter(function (k) {
      var bad = !$(k).value.trim();
      $(k).classList.toggle("invalid", bad);
      $(k).setAttribute("aria-invalid", String(bad));
      return bad;
    });
    if (!missing.length) { $("error").innerHTML = ""; return true; }
    $("error").innerHTML = '<div class="alert err">Proje adı ve tek cümlelik tanım zorunlu.</div>';
    $(missing[0]).focus();
    return false;
  }

  function confirmOverwrite() {
    var v = $("editor").value;
    return !v.trim() || v === lastGenerated || window.confirm("Düzenleyicide elle yaptığın değişiklikler var. Üzerine yazılsın mı?");
  }

  function setResult(markdown, message) {
    var current = $("editor").value;
    if (current.trim() && current !== markdown) { previous = current; $("undoBtn").hidden = false; }
    lastGenerated = markdown;
    $("editor").value = markdown;
    $("status").textContent = message;
    showView("preview");
    refresh();
    save();
    $("output").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function generateTemplate() {
    if (!validate() || !confirmOverwrite()) return;
    setResult(buildTemplate(readForm()), "Şablondan oluşturuldu. Metni düzenleyip indirebilirsin.");
  }

  function generateAi(event) {
    event.preventDefault();
    if ($("aiBtn").disabled || !validate()) return;
    var input = buildAiInput(readForm());
    if (input.length > MAX_INPUT) {
      $("error").innerHTML = '<div class="alert err">Metin çok uzun (' + input.length + " / " + MAX_INPUT + " karakter). Özellik veya kullanım metnini kısalt.</div>";
      return;
    }
    if (!confirmOverwrite()) return;
    var before = $("editor").value;
    $("status").textContent = "Yapay zekâ README yazıyor, bu biraz sürebilir…";
    $("tplBtn").disabled = true;
    Lab.busy($("aiBtn"), async function () {
      var md = cleanAnswer(await Lab.ai(SLUG, input));
      if (!/^#\s/m.test(md)) throw new Error(md ? md.slice(0, 300) : "Yapay zekâ boş yanıt verdi, tekrar dene.");
      // Keep anything the user typed while waiting.
      if ($("editor").value !== before && !window.confirm("Beklerken metni değiştirdin. Yapay zekânın sonucu üzerine yazılsın mı?")) {
        $("status").textContent = "Sonuç uygulanmadı; metnin korundu.";
        return;
      }
      setResult(md + "\n", "Yapay zekâ ile oluşturuldu. Komutları ve bilgileri yayınlamadan önce kontrol et.");
    }, $("error")).then(function () {
      $("tplBtn").disabled = false;
      if ($("error").textContent) {
        $("status").textContent = "";
        $("error").insertAdjacentHTML("beforeend", '<p class="small">İstersen “Şablondan üret” düğmesiyle yapay zekâsız da oluşturabilirsin.</p>');
      }
    });
  }

  /* ---------- wiring ---------- */

  $("form").addEventListener("submit", generateAi);
  $("tplBtn").addEventListener("click", generateTemplate);
  $("form").addEventListener("input", function (e) { e.target.classList.remove("invalid"); e.target.removeAttribute("aria-invalid"); save(); });
  $("form").addEventListener("change", function () { $("roadmapBox").hidden = !$("roadmap").checked; save(); });
  // Enter in a one-line field must not start a generation by accident.
  $("form").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.tagName === "INPUT") {
      e.preventDefault();
      if (e.target.id === "techInput") { addTech(e.target.value); e.target.value = ""; }
    }
  });
  $("techInput").addEventListener("input", function (e) {
    if (e.target.value.indexOf(",") >= 0) { addTech(e.target.value); e.target.value = ""; }
  });
  $("techInput").addEventListener("blur", function (e) {
    if (e.target.value.trim()) { addTech(e.target.value); e.target.value = ""; }
  });
  $("addTech").addEventListener("click", function () { addTech($("techInput").value); $("techInput").value = ""; $("techInput").focus(); });
  $("chips").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) { tech.splice(+b.dataset.i, 1); renderChips(); save(); $("techInput").focus(); }
  });
  $("suggest").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) addTech(b.dataset.tech);
  });

  $("sampleBtn").addEventListener("click", function () {
    if ($("name").value.trim() && !window.confirm("Formdaki bilgiler örnekle değiştirilsin mi?")) return;
    fillForm(SAMPLE);
    $("error").innerHTML = "";
    save();
    $("status").textContent = "Örnek bilgiler dolduruldu.";
    if (!$("editor").value.trim() || $("editor").value === lastGenerated) {
      lastGenerated = buildTemplate(readForm());
      $("editor").value = lastGenerated;
      $("status").textContent = "Örnek bilgiler dolduruldu; şablon önizlemesi hazır.";
      refresh();
      save();
    }
  });
  $("clearBtn").addEventListener("click", function () {
    if (!window.confirm("Form temizlensin mi? Düzenleyicideki metin korunur.")) return;
    fillForm({});
    $("error").innerHTML = "";
    save();
  });

  $("editor").addEventListener("input", function () { refresh(); save(); });
  $("undoBtn").addEventListener("click", function () {
    if (previous === null) return;
    var current = $("editor").value;
    $("editor").value = previous;
    previous = current;
    $("status").textContent = "Önceki sürüm geri getirildi. Tekrar basarsan geri dönersin.";
    refresh();
    save();
  });
  $("copyBtn").addEventListener("click", async function () {
    var ok = await Lab.copy($("editor").value);
    $("status").textContent = ok ? "Panoya kopyalandı ✓" : "Kopyalanamadı; metni düzenleyiciden seçip kopyala.";
    if (!ok) showView("edit");
  });
  $("downloadBtn").addEventListener("click", function () {
    Lab.download("README.md", $("editor").value, "text/markdown;charset=utf-8");
    $("status").textContent = "README.md indirildi ✓";
  });
  document.querySelector(".tabs").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) showView(b.dataset.view);
  });

  var saved = load();
  fillForm((saved && saved.form) || {});
  if (saved && typeof saved.markdown === "string") {
    $("editor").value = saved.markdown;
    lastGenerated = typeof saved.generated === "string" ? saved.generated : "";
  }
  refresh();
})();
