// Ortak Harcama Bölüştürücü — UI. Calculation logic lives in settle.js.
(function () {
  "use strict";
  var S = window.Settle, esc = window.Lab.esc;
  var KEY = "lab:ortak-harcama:data";
  var $ = function (id) { return document.getElementById(id); };
  var money = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
  var fmt = function (kurus) { return money.format(kurus / 100); };
  var plain = function (kurus) { return (kurus / 100).toFixed(2).replace(".", ","); };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var today = function () { var d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  var lowerTr = function (s) { return s.toLocaleLowerCase("tr-TR"); };

  var state = { groups: [], activeId: null };
  var editingId = null;

  /* ---------- validation + storage ---------- */

  function cleanText(value, max) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
  }

  /** Rebuild a group from untrusted data (storage or import). Throws on anything inconsistent. */
  function sanitizeGroup(raw) {
    var fail = function () { throw new Error("Grup kodu eksik ya da bozuk."); };
    var isId = function (v) { return typeof v === "string" && /^[a-z0-9]{1,30}$/i.test(v) && !(v in {}); };
    var isAmount = function (v) { return Number.isInteger(v) && v > 0 && v <= S.MAX_AMOUNT; };
    if (!raw || !isId(raw.id) || !cleanText(raw.name, 60) || !Array.isArray(raw.members) || !Array.isArray(raw.expenses)) fail();
    if (raw.members.length > 100 || raw.expenses.length > 3000) fail();
    var ids = new Set(), expenseIds = new Set();
    var members = raw.members.map(function (m) {
      if (!m || !isId(m.id) || ids.has(m.id) || !cleanText(m.name, 40)) fail();
      ids.add(m.id);
      return { id: m.id, name: cleanText(m.name, 40) };
    });
    var expenses = raw.expenses.map(function (e) {
      if (!e || !isId(e.id) || expenseIds.has(e.id) || !isAmount(e.amount) || !ids.has(e.payer)) fail();
      if (["equal", "shares", "exact"].indexOf(e.mode) < 0 || !e.parts || typeof e.parts !== "object") fail();
      expenseIds.add(e.id);
      var parts = {}, total = 0, keys = Object.keys(e.parts);
      if (!keys.length) fail();
      keys.forEach(function (id) {
        var v = e.parts[id];
        if (!ids.has(id) || typeof v !== "number" || !(v > 0) || v > S.MAX_AMOUNT) fail();
        if (e.mode === "exact" && !Number.isInteger(v)) fail();
        parts[id] = v; total += v;
      });
      if (e.mode === "exact" && total !== e.amount) fail();
      return {
        id: e.id, title: cleanText(e.title, 80) || "Harcama", amount: e.amount, payer: e.payer, mode: e.mode, parts: parts,
        date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : "", payment: e.payment === true,
      };
    });
    return { id: raw.id, name: cleanText(raw.name, 60), members: members, expenses: expenses };
  }

  function notice(text, type) {
    $("notice").innerHTML = text ? '<div class="alert ' + (type || "info") + '">' + esc(text) + "</div>" : "";
  }

  function load() {
    var raw = null;
    try {
      raw = localStorage.getItem(KEY);
      if (!raw) return;
      var data = JSON.parse(raw), broken = 0;
      data.groups.forEach(function (g) {
        try { state.groups.push(sanitizeGroup(g)); } catch (e) { broken++; }
      });
      state.activeId = data.activeId;
      if (broken) throw new Error("broken");
    } catch (e) {
      // Keep a copy so that the next save does not destroy unreadable data.
      try { if (raw) localStorage.setItem(KEY + ":backup", raw); } catch (ignore) { /* storage unavailable */ }
      notice("Kayıtlı verilerin bir kısmı okunamadı. Bir yedeği tarayıcıda saklandı.", "err");
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { notice("Veriler bu tarayıcıda kaydedilemiyor (gizli sekme ya da dolu depolama). Grup kodunu kopyalayıp sakla.", "err"); }
  }

  /* ---------- helpers ---------- */

  var group = function () { return state.groups.find(function (g) { return g.id === state.activeId; }) || null; };
  var nameOf = function (id) { var m = group().members.find(function (x) { return x.id === id; }); return m ? m.name : "?"; };
  var mode = function () { return document.querySelector('input[name="mode"]:checked').value; };
  var transfersOf = function (g) { return S.settle(S.balances(g.members, g.expenses)); };
  var totalOf = function (g) { return g.expenses.reduce(function (a, e) { return a + (e.payment ? 0 : e.amount); }, 0); };
  var sentence = function (t) { return nameOf(t.from) + ", " + S.dative(nameOf(t.to)) + " " + fmt(t.amount) + " ödemeli"; };
  var trDate = function (d) { return d ? d.split("-").reverse().join(".") : ""; };

  function commit() { save(); render(); }

  /* ---------- rendering ---------- */

  function render() {
    var g = group();
    $("group-list").innerHTML = state.groups.map(function (x) {
      var on = x.id === state.activeId;
      return '<span class="chip' + (on ? " active" : "") + '"><button type="button" data-group="' + x.id + '" aria-pressed="' + on + '">' + esc(x.name) + "</button></span>";
    }).join("");
    $("empty").hidden = !!g;
    $("workspace").hidden = !g;
    if (!g) return;
    $("group-title").textContent = g.name;

    $("member-list").innerHTML = g.members.map(function (m) {
      return '<li class="chip"><button type="button" data-rename="' + m.id + '" title="Adı düzenle">' + esc(m.name) + "</button>" +
        '<button type="button" data-remove="' + m.id + '" aria-label="' + esc(m.name) + ' kişisini sil">✕</button></li>';
    }).join("");

    var ready = g.members.length >= 2;
    $("need-people").hidden = ready;
    $("expense-form").hidden = !ready;
    var payer = $("payer").value;
    $("payer").innerHTML = g.members.map(function (m) { return '<option value="' + m.id + '">' + esc(m.name) + "</option>"; }).join("");
    if (g.members.some(function (m) { return m.id === payer; })) $("payer").value = payer;
    renderSplit();

    var list = S.balances(g.members, g.expenses), transfers = S.settle(list);
    $("total").textContent = fmt(totalOf(g));
    $("transfer-count").textContent = transfers.length;
    $("transfers").innerHTML = transfers.length
      ? transfers.map(function (t, i) {
        return '<li><span class="main">💸 ' + esc(sentence(t)) + '</span><button type="button" class="btn ghost small" data-pay="' + i + '">Ödendi</button></li>';
      }).join("")
      : '<li class="muted">' + (g.expenses.length ? "✅ Herkes ödeşmiş, transfer gerekmiyor." : "Henüz harcama yok.") + "</li>";
    $("balances").innerHTML = list.length ? list.map(function (b) {
      var label = b.net > 0 ? '<span class="money good">' + fmt(b.net) + " alacaklı</span>"
        : b.net < 0 ? '<span class="money bad">' + fmt(-b.net) + " borçlu</span>" : '<span class="money muted">ödeşmiş</span>';
      return '<li><span class="main">' + esc(nameOf(b.id)) + '<br><span class="muted small">Ödediği ' + fmt(b.paid) + " · payına düşen " + fmt(b.owed) + "</span></span>" + label + "</li>";
    }).join("") : '<li class="muted">Henüz kişi yok.</li>';

    $("expense-list").innerHTML = g.expenses.length ? g.expenses.slice().reverse().map(function (e) {
      var who = e.payment
        ? nameOf(e.payer) + " → " + nameOf(Object.keys(e.parts)[0])
        : nameOf(e.payer) + " ödedi · " + Object.keys(e.parts).map(nameOf).join(", ");
      return '<li><span class="main"><strong>' + esc(e.title) + '</strong><br><span class="muted small">' + esc([trDate(e.date), who].filter(Boolean).join(" · ")) + "</span></span>" +
        '<span class="money">' + fmt(e.amount) + "</span><span>" +
        (e.payment ? "" : '<button type="button" class="link" data-edit="' + e.id + '">Düzenle</button>') +
        '<button type="button" class="link danger" data-delete="' + e.id + '">Sil</button></span></li>';
    }).join("") : '<li class="muted">Eklediğin harcamalar burada listelenir.</li>';
  }

  var HELP = {
    equal: "Seçili kişiler eşit öder.",
    shares: "Pay sayısı yaz: 2 pay alan, 1 pay alanın iki katını öder (ör. çift ya da büyük oda).",
    exact: "Herkesin ödeyeceği tutarı yaz; toplamı harcama tutarına eşit olmalı.",
  };

  /** Read the split rows as they are on screen. */
  function readRows() {
    var rows = {};
    $("split-list").querySelectorAll(".split-row").forEach(function (row) {
      var box = row.querySelector("input[type=checkbox]"), value = row.querySelector(".value");
      rows[box.value] = { on: box.checked, value: value ? value.value : "", mode: value ? value.dataset.mode : "" };
    });
    return rows;
  }

  function renderSplit(preset) {
    var g = group(), m = mode(), rows = preset || readRows();
    $("mode-help").textContent = HELP[m];
    $("split-list").innerHTML = g.members.map(function (p) {
      var row = rows[p.id] || { on: true };
      var value = row.mode === m ? row.value : m === "shares" ? "1" : "";
      return '<div class="split-row"><label><input type="checkbox" value="' + p.id + '"' + (row.on ? " checked" : "") + "><span>" + esc(p.name) + "</span></label>" +
        (m === "equal" ? "" : '<input class="value" data-mode="' + m + '" inputmode="decimal" value="' + esc(value) + '" aria-label="' + esc(p.name) + (m === "shares" ? " pay sayısı" : " tutarı") + '"' + (row.on ? "" : " disabled") + ">") +
        "<output></output></div>";
    }).join("");
    updatePreview();
  }

  /** Validate the split on screen. Returns {parts} or {error}. */
  function readSplit(amount) {
    var m = mode(), parts = {}, total = 0, bad = false, rows = readRows();
    Object.keys(rows).forEach(function (id) {
      if (!rows[id].on) return;
      var text = rows[id].value.trim(), v = 1;
      if (m === "shares") {
        v = Number(text.replace(",", "."));
        if (!(v > 0 && v <= 1000)) bad = true;
      } else if (m === "exact") {
        v = text ? S.parseAmount(text) : 0;
        if (Number.isNaN(v)) bad = true;
        if (!v) return;
      }
      parts[id] = v; total += v;
    });
    if (bad) return { error: m === "shares" ? "Paylar 0’dan büyük sayılar olmalı." : "Tutarlardan biri geçersiz." };
    if (m === "exact" && amount > 0 && total !== amount) {
      return { parts: parts, error: total < amount ? "Dağıtılmayan tutar: " + fmt(amount - total) : "Girilen tutarlar " + fmt(total - amount) + " fazla." };
    }
    if (!Object.keys(parts).length) return { error: m === "exact" ? "En az bir kişiye tutar yaz." : "En az bir kişi seç." };
    return { parts: parts };
  }

  function updatePreview() {
    var amount = S.parseAmount($("amount").value), split = readSplit(amount), m = mode();
    var shares = amount > 0 && split.parts && m !== "exact" && !split.error ? S.sharesOf({ amount: amount, mode: m, parts: split.parts }) : {};
    $("split-list").querySelectorAll(".split-row").forEach(function (row) {
      var id = row.querySelector("input[type=checkbox]").value;
      row.querySelector("output").textContent = shares[id] != null ? fmt(shares[id]) : "";
    });
    var status = $("split-status");
    var exactOk = m === "exact" && amount > 0 && !split.error;
    status.textContent = amount > 0 ? split.error || (exactOk ? "Tutarlar tam dağıtıldı ✓" : "") : "";
    status.className = "small " + (split.error ? "bad" : "good");
  }

  function resetForm() {
    editingId = null;
    $("title").value = ""; $("amount").value = ""; $("date").value = today();
    document.querySelector('input[name="mode"][value="equal"]').checked = true;
    $("split-list").innerHTML = "";
    $("expense-error").innerHTML = "";
    $("expense-heading").textContent = "Harcama ekle";
    $("save-expense").textContent = "Harcamayı kaydet";
    $("cancel-edit").hidden = true;
  }

  function startEdit(id) {
    var e = group().expenses.find(function (x) { return x.id === id; });
    resetForm();
    editingId = id;
    $("title").value = e.title; $("amount").value = plain(e.amount); $("payer").value = e.payer; $("date").value = e.date;
    document.querySelector('input[name="mode"][value="' + e.mode + '"]').checked = true;
    var rows = {};
    group().members.forEach(function (m) {
      var v = e.parts[m.id];
      rows[m.id] = { on: e.mode === "exact" || v != null, mode: e.mode, value: v == null ? (e.mode === "shares" ? "1" : "") : e.mode === "exact" ? plain(v) : String(v).replace(".", ",") };
    });
    renderSplit(rows);
    $("expense-heading").textContent = "Harcamayı düzenle";
    $("save-expense").textContent = "Değişikliği kaydet";
    $("cancel-edit").hidden = false;
    $("title").focus();
  }

  /* ---------- sharing ---------- */

  function summaryText() {
    var g = group(), lines = ["🤝 " + g.name, "Toplam harcama: " + fmt(totalOf(g)), ""];
    var transfers = transfersOf(g);
    if (transfers.length) lines = lines.concat("Hesaplaşma:", transfers.map(function (t) { return "• " + sentence(t); }));
    else lines.push(g.expenses.length ? "Herkes ödeşmiş ✅" : "Henüz harcama yok.");
    if (g.expenses.length) {
      lines.push("", "Harcamalar:");
      g.expenses.forEach(function (e) { lines.push("• " + e.title + ": " + fmt(e.amount) + " (" + nameOf(e.payer) + (e.payment ? " → " + nameOf(Object.keys(e.parts)[0]) : " ödedi") + ")"); });
    }
    return lines.join("\n");
  }

  function csvText() {
    var g = group();
    var cell = function (v) {
      var s = String(v);
      if (/^[=+\-@]/.test(s)) s = "'" + s; // no spreadsheet formulas from user text
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var rows = [["Tarih", "Açıklama", "Tutar (TL)", "Ödeyen"].concat(g.members.map(function (m) { return m.name + " payı"; }))];
    g.expenses.forEach(function (e) {
      var shares = S.sharesOf(e);
      rows.push([trDate(e.date), e.title, plain(e.amount), nameOf(e.payer)].concat(g.members.map(function (m) { return plain(shares[m.id] || 0); })));
    });
    return "\uFEFF" + rows.map(function (r) { return r.map(cell).join(";"); }).join("\r\n");
  }

  var fileName = function (ext) {
    return (lowerTr(group().name).replace(/[^a-z0-9çğıöşü]+/g, "-").replace(/^-|-$/g, "") || "grup") + "." + ext;
  };

  async function copyOut(text, message) {
    var ok = await window.Lab.copy(text);
    $("share-fallback").hidden = ok;
    if (ok) notice(message);
    else { $("share-text").value = text; $("share-text").select(); notice("Otomatik kopyalanamadı; aşağıdaki metni elle kopyala.", "err"); }
    if (ok) $("notice").scrollIntoView({ block: "nearest" });
  }

  function addImported(g) {
    var i = state.groups.findIndex(function (x) { return x.id === g.id; });
    if (i < 0) state.groups.push(g); else state.groups[i] = g;
    state.activeId = g.id;
    $("import-code").value = ""; $("import-msg").innerHTML = "";
    resetForm(); commit();
    notice("“" + g.name + "” grubu yüklendi.");
  }

  function importCode() {
    var box = $("import-msg");
    box.innerHTML = "";
    try {
      var data;
      try { data = JSON.parse($("import-code").value.trim()); } catch (e) { throw new Error("Kod okunamadı. Metnin tamamını yapıştırdığından emin ol."); }
      if (!data || data.app !== "ortak-harcama" || data.v !== 1) throw new Error("Bu, bir Ortak Harcama grup kodu değil.");
      var g = sanitizeGroup(data.group);
      var existing = state.groups.find(function (x) { return x.id === g.id; });
      if (!existing) return addImported(g);
      box.innerHTML = '<div class="alert info">Bu grup zaten kayıtlı (“' + esc(existing.name) + '”). Ne yapılsın?<div class="row">' +
        '<button type="button" class="btn small" id="import-copy">Kopya olarak ekle</button>' +
        '<button type="button" class="btn ghost small" id="import-replace">Üzerine yaz</button></div></div>';
      $("import-replace").onclick = function () { addImported(g); };
      $("import-copy").onclick = function () { addImported(Object.assign({}, g, { id: uid(), name: (g.name + " (kopya)").slice(0, 60) })); };
    } catch (e) {
      box.innerHTML = '<div class="alert err">' + esc(e.message) + "</div>";
    }
  }

  /* ---------- demo ---------- */

  function demo() {
    var ids = [uid() + "a", uid() + "b", uid() + "c", uid() + "d"];
    var all = {};
    ids.forEach(function (id) { all[id] = 1; });
    var item = function (title, amount, payer, m, parts) {
      return { id: uid(), title: title, amount: amount, payer: ids[payer], mode: m || "equal", parts: parts || Object.assign({}, all), date: today(), payment: false };
    };
    var shares = {}; shares[ids[0]] = 2; shares[ids[1]] = 1; shares[ids[2]] = 1; shares[ids[3]] = 1;
    var exact = {}; exact[ids[1]] = 45000; exact[ids[2]] = 30000;
    var g = {
      id: uid(), name: "Kapadokya Tatili (örnek)",
      members: ["Ayşe", "Mehmet", "Can", "Zeynep"].map(function (n, i) { return { id: ids[i], name: n }; }),
      expenses: [item("Otel (2 gece)", 840000, 0, "shares", shares), item("Benzin", 215000, 1), item("Akşam yemeği", 186050, 2), item("Müze biletleri", 75000, 3, "exact", exact)],
    };
    state.groups.push(g);
    state.activeId = g.id;
    resetForm(); commit();
  }

  /* ---------- events ---------- */

  $("group-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = cleanText($("group-name").value, 60);
    if (!name) { $("group-name").focus(); return notice("Grup için bir ad yaz.", "err"); }
    var g = { id: uid(), name: name, members: [], expenses: [] };
    state.groups.push(g); state.activeId = g.id;
    $("group-name").value = "";
    notice(""); resetForm(); commit();
    $("member-name").focus();
  });

  $("group-list").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-group]");
    if (!b) return;
    state.activeId = b.dataset.group;
    notice(""); $("share-fallback").hidden = true; resetForm(); commit();
  });

  $("rename-group").addEventListener("click", function () {
    var name = cleanText(prompt("Grubun yeni adı", group().name), 60);
    if (name) { group().name = name; commit(); }
  });

  $("delete-group").addEventListener("click", function () {
    if (!confirm("“" + group().name + "” grubu ve tüm harcamaları silinsin mi?")) return;
    state.groups = state.groups.filter(function (g) { return g.id !== state.activeId; });
    state.activeId = state.groups.length ? state.groups[0].id : null;
    notice(""); resetForm(); commit();
  });

  $("member-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var g = group(), skipped = [];
    $("member-name").value.split(",").forEach(function (part) {
      var name = cleanText(part, 40);
      if (!name) return;
      if (g.members.length >= 100 || g.members.some(function (m) { return lowerTr(m.name) === lowerTr(name); })) return skipped.push(name);
      g.members.push({ id: uid(), name: name });
    });
    $("member-name").value = "";
    notice(skipped.length ? "Zaten listede olan ya da eklenemeyen: " + skipped.join(", ") : "");
    commit();
  });

  $("member-list").addEventListener("click", function (ev) {
    var g = group(), rename = ev.target.closest("[data-rename]"), remove = ev.target.closest("[data-remove]");
    if (rename) {
      var member = g.members.find(function (m) { return m.id === rename.dataset.rename; });
      var name = cleanText(prompt("Yeni ad", member.name), 40);
      if (!name) return;
      if (g.members.some(function (m) { return m !== member && lowerTr(m.name) === lowerTr(name); })) return notice("Bu adda biri zaten var.", "err");
      member.name = name; commit();
    } else if (remove) {
      var id = remove.dataset.remove;
      if (g.expenses.some(function (e) { return e.payer === id || id in e.parts; })) return notice(nameOf(id) + " harcamalarda yer alıyor. Önce o harcamaları sil ya da düzenle.", "err");
      g.members = g.members.filter(function (m) { return m.id !== id; });
      notice(""); commit();
    }
  });

  $("expense-form").addEventListener("input", function (ev) {
    if (ev.target.name === "mode") return renderSplit();
    if (ev.target.type === "checkbox") {
      var value = ev.target.closest(".split-row").querySelector(".value");
      if (value) value.disabled = !ev.target.checked;
    }
    updatePreview();
  });

  $("expense-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var g = group(), amount = S.parseAmount($("amount").value);
    var error = function (text, field) {
      $("expense-error").innerHTML = '<div class="alert err">' + esc(text) + "</div>";
      if (field) $(field).focus();
    };
    if (!(amount > 0)) return error("Geçerli bir tutar yaz (ör. 1.250,50).", "amount");
    var split = readSplit(amount);
    if (split.error) return error(split.error);
    if (!editingId && g.expenses.length >= 3000) return error("Bu grup harcama sınırına ulaştı.");
    var expense = {
      id: editingId || uid(), title: cleanText($("title").value, 80) || "Harcama", amount: amount, payer: $("payer").value,
      mode: mode(), parts: split.parts, date: $("date").value, payment: false,
    };
    var i = g.expenses.findIndex(function (e) { return e.id === expense.id; });
    if (i < 0) g.expenses.push(expense); else g.expenses[i] = expense;
    notice("“" + expense.title + "” kaydedildi.");
    resetForm(); commit();
    $("title").focus();
  });

  $("cancel-edit").addEventListener("click", function () { resetForm(); render(); });

  $("transfers").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-pay]");
    if (!b) return;
    var g = group(), t = transfersOf(g)[Number(b.dataset.pay)];
    if (!confirm(nameOf(t.from) + " → " + nameOf(t.to) + ": " + fmt(t.amount) + " ödendi olarak kaydedilsin mi?")) return;
    var parts = {};
    parts[t.to] = t.amount;
    g.expenses.push({ id: uid(), title: "Borç ödemesi", amount: t.amount, payer: t.from, mode: "exact", parts: parts, date: today(), payment: true });
    commit();
  });

  $("expense-list").addEventListener("click", function (ev) {
    var g = group(), edit = ev.target.closest("[data-edit]"), del = ev.target.closest("[data-delete]");
    if (edit) startEdit(edit.dataset.edit);
    else if (del && confirm("Bu kayıt silinsin mi?")) {
      g.expenses = g.expenses.filter(function (e) { return e.id !== del.dataset.delete; });
      if (editingId === del.dataset.delete) resetForm();
      commit();
    }
  });

  $("demo").addEventListener("click", function () { notice(""); demo(); });
  $("import").addEventListener("click", importCode);
  $("copy-summary").addEventListener("click", function () { copyOut(summaryText(), "Özet kopyalandı; mesajlaşma uygulamasına yapıştırabilirsin."); });
  $("copy-code").addEventListener("click", function () { copyOut(JSON.stringify({ app: "ortak-harcama", v: 1, group: group() }), "Grup kodu kopyalandı."); });
  $("download-txt").addEventListener("click", function () { window.Lab.download(fileName("txt"), summaryText()); });
  $("download-csv").addEventListener("click", function () { window.Lab.download(fileName("csv"), csvText(), "text/csv;charset=utf-8"); });

  load();
  if (!group()) state.activeId = state.groups.length ? state.groups[0].id : null;
  resetForm();
  render();
})();
