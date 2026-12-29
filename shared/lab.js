// nejdettut.com Projeler Lab — shared helpers. Load with <script src="/shared/lab.js"></script>
// before your own app.js. Exposes window.Lab.
(function () {
  "use strict";
  var API = "https://www.nejdettut.com/api/lab/";
  var REPO = "https://github.com/nejdettut/nejdettutcom-projeler";

  function slugFromPath() {
    var s = location.pathname.replace(/^\/+/, "").split("/")[0];
    return s || "";
  }

  /** Call the server-side AI proxy. Returns the model's text. Throws Error with a Turkish message. */
  async function ai(slug, input, opts) {
    opts = opts || {};
    var res;
    try {
      res = await fetch(API + encodeURIComponent(slug), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: input, history: opts.history || [], images: opts.images || [] }),
      });
    } catch (e) {
      throw new Error("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.");
    }
    var data = {};
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok) throw new Error(data.hata || "Bir hata oluştu (" + res.status + ").");
    return data.text || "";
  }

  /** Same as ai() but parses a JSON object from the answer (tolerates ```json fences). */
  async function aiJSON(slug, input, opts) {
    var t = await ai(slug, input, opts);
    var m = t.match(/\{[\s\S]*\}/);
    try { return JSON.parse(m ? m[0] : t); } catch (e) { throw new Error("Yapay zekânın yanıtı okunamadı, tekrar dene."); }
  }

  /** Call a Python serverless function in /api/<name>.py with a JSON body. */
  async function py(name, body) {
    var res = await fetch("/api/" + name, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    var data = {};
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok) throw new Error(data.hata || "Hesaplama yapılamadı.");
    return data;
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /** Tiny, safe Markdown → HTML (headings, bold, italic, code, lists, tables, links). */
  function md(src) {
    var lines = esc(src || "").split(/\r?\n/), out = [], list = null, table = [];
    function inline(s) {
      return s.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>").replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    }
    function flushList() { if (list) { out.push("</" + list + ">"); list = null; } }
    function flushTable() {
      if (!table.length) return;
      var rows = table.filter(function (r) { return !/^\|?\s*:?-{2,}/.test(r); });
      out.push("<table>" + rows.map(function (r, i) {
        var cells = r.replace(/^\||\|$/g, "").split("|");
        return "<tr>" + cells.map(function (c) { return (i ? "<td>" : "<th>") + inline(c.trim()) + (i ? "</td>" : "</th>"); }).join("") + "</tr>";
      }).join("") + "</table>");
      table = [];
    }
    lines.forEach(function (l) {
      if (/^\s*\|.*\|\s*$/.test(l)) { flushList(); table.push(l.trim()); return; } else flushTable();
      var h = l.match(/^(#{1,4})\s+(.*)/);
      if (h) { flushList(); out.push("<h" + (h[1].length + 1) + ">" + inline(h[2]) + "</h" + (h[1].length + 1) + ">"); return; }
      var ul = l.match(/^\s*[-*•]\s+(.*)/), ol = l.match(/^\s*\d+[.)]\s+(.*)/);
      if (ul || ol) { var t = ul ? "ul" : "ol"; if (list !== t) { flushList(); out.push("<" + t + ">"); list = t; } out.push("<li>" + inline((ul || ol)[1]) + "</li>"); return; }
      flushList();
      if (l.trim()) out.push("<p>" + inline(l) + "</p>");
    });
    flushList(); flushTable();
    return out.join("\n");
  }

  /** Put a button into loading state while an async fn runs; shows errors in errBox. */
  async function busy(btn, fn, errBox) {
    var label = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Çalışıyor…';
    if (errBox) errBox.innerHTML = "";
    try { return await fn(); }
    catch (e) { if (errBox) errBox.innerHTML = '<div class="alert err">' + esc(e.message || e) + "</div>"; else alert(e.message || e); }
    finally { btn.disabled = false; btn.innerHTML = label; }
  }

  function download(name, text, type) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/plain;charset=utf-8" }));
    a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; } }

  /** Injects the top bar (back to nejdettut.com/projeler + source link) and footer. */
  function chrome() {
    var slug = slugFromPath();
    var top = document.createElement("header");
    top.className = "lab-top";
    top.innerHTML = '<a class="brand" href="https://www.nejdettut.com/projeler"><i>NT</i><span>nejdettut.com <span class="muted" style="font-weight:500">Projeler</span></span></a>' +
      '<nav><a href="https://www.nejdettut.com/projeler' + (slug ? "/" + slug : "") + '">Proje sayfası</a>' +
      '<a href="' + REPO + (slug ? "/tree/main/" + slug : "") + '" target="_blank" rel="noopener">Kaynak kod</a></nav>';
    document.body.insertBefore(top, document.body.firstChild);
    var foot = document.createElement("footer");
    foot.className = "lab-foot";
    foot.innerHTML = 'Nejdet Tut · <a href="https://www.nejdettut.com">nejdettut.com</a> · Açık kaynak eğitim projesi. Sonuçlar bilgilendirme amaçlıdır; önemli kararlarda uzmana danış.';
    document.body.appendChild(foot);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", chrome); else chrome();

  window.Lab = { ai: ai, aiJSON: aiJSON, py: py, md: md, esc: esc, busy: busy, download: download, copy: copy, slug: slugFromPath };
})();
