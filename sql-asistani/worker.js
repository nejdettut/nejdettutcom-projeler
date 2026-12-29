// SQLite (sql.js / WASM) runs here so that a heavy query never freezes the page:
// the main thread terminates and recreates this worker on timeout.
"use strict";
var CDN = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";
var MAX_ROWS = 500;
var SQL = null;
var db = null;

function cell(v) { return v instanceof Uint8Array ? "[ikili veri]" : v; }
function ident(name) { return '"' + String(name).replace(/"/g, '""') + '"'; }

function firstWord(sql) {
  var s = sql.replace(/^(\s|;|--[^\n]*(\n|$)|\/\*[\s\S]*?\*\/)+/, "");
  var m = s.match(/^[a-z]+/i);
  return m ? m[0].toUpperCase() : "";
}

function execute(target, sql, readOnly) {
  if (readOnly) {
    var word = firstWord(sql);
    if (word !== "SELECT" && word !== "WITH") throw new Error("Burada yalnızca okuma sorguları (SELECT / WITH) çalıştırılabilir.");
    target.run("PRAGMA query_only = 1");
  }
  var sets = [], count = 0, changes = 0, iterator = null;
  try {
    iterator = target.iterateStatements(sql);
    for (var stmt of iterator) {
      count++;
      if (readOnly && count > 1) throw new Error("Tek seferde yalnızca bir sorgu çalıştırılabilir.");
      var columns = stmt.getColumnNames();
      var values = [], truncated = false;
      while (stmt.step()) {
        if (values.length >= MAX_ROWS) { truncated = true; if (readOnly || /^\s*(select|with)\b/i.test(stmt.getSQL())) break; continue; }
        values.push(stmt.get().map(cell));
      }
      if (columns.length) sets.push({ columns: columns, values: values, truncated: truncated });
      else if (/^(insert|update|delete|replace|with)$/i.test(firstWord(stmt.getSQL()))) changes += target.getRowsModified();
    }
  } finally {
    if (readOnly) target.run("PRAGMA query_only = 0");
  }
  if (!count) throw new Error("Çalıştırılacak bir SQL komutu bulunamadı.");
  return { sets: sets, changes: changes };
}

function rows(sql) {
  var r = db.exec(sql);
  return r.length ? r[0].values : [];
}

function schema() {
  return rows("SELECT name, type, sql FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY rowid").map(function (t) {
    var name = t[0];
    var fks = rows("PRAGMA foreign_key_list(" + ident(name) + ")");
    var columns = rows("PRAGMA table_info(" + ident(name) + ")").map(function (c) {
      var fk = fks.filter(function (f) { return f[3] === c[1]; })[0];
      return { name: c[1], type: c[2], pk: !!c[5], ref: fk ? fk[2] + (fk[4] ? "." + fk[4] : "") : "" };
    });
    var total = 0, sample = [];
    try {
      total = rows("SELECT COUNT(*) FROM " + ident(name))[0][0];
      sample = rows("SELECT * FROM " + ident(name) + " LIMIT 3").map(function (r) { return r.map(cell); });
    } catch (e) { /* broken view */ }
    return { name: name, type: t[1], sql: t[2], columns: columns, rowCount: total, sample: sample };
  });
}

function build(script) {
  var fresh = new SQL.Database();
  try { if (script.trim()) fresh.exec(script); }
  catch (e) { fresh.close(); throw e; }
  return fresh;
}

var handlers = {
  init: function (msg) {
    var fresh = build(msg.script);
    if (db) db.close();
    db = fresh;
    var tables = schema();
    if (!tables.length) throw new Error("Betikte hiç tablo oluşturulmadı. En az bir CREATE TABLE komutu olmalı.");
    return { schema: tables };
  },
  run: function (msg) {
    var result = execute(db, msg.sql, msg.readOnly);
    if (!msg.readOnly) result.schema = schema();
    return result;
  },
  check: function (msg) {
    var temp = build(msg.script);
    try { return { user: execute(temp, msg.userSql, true), solution: execute(temp, msg.solutionSql, true) }; }
    finally { temp.close(); }
  }
};

var ready = new Promise(function (resolve, reject) {
  try {
    importScripts(CDN + "sql-wasm.js");
    initSqlJs({ locateFile: function (f) { return CDN + f; } }).then(function (lib) { SQL = lib; resolve(); }, reject);
  } catch (e) { reject(e); }
});

onmessage = function (event) {
  var msg = event.data;
  ready.then(function () {
    try { postMessage({ id: msg.id, ok: true, data: handlers[msg.type](msg) }); }
    catch (e) { postMessage({ id: msg.id, ok: false, error: e.message || String(e) }); }
  }, function () {
    postMessage({ id: msg.id, ok: false, fatal: true, error: "SQLite motoru indirilemedi. İnternet bağlantını kontrol edip sayfayı yenile." });
  });
};
