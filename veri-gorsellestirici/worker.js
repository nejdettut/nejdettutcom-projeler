/* Pyodide'ı ayrı bir iş parçacığında çalıştırır; sayfa donmaz, sonsuz döngü durdurulabilir. */
"use strict";
const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";
let pyodide = null;
let ready = null;

function progress(percent, message) {
  self.postMessage({ type: "progress", percent: percent, message: message });
}

async function boot() {
  progress(5, "Python motoru indiriliyor…");
  importScripts(PYODIDE_URL + "pyodide.js");
  pyodide = await self.loadPyodide({ indexURL: PYODIDE_URL });
  progress(35, "pandas kütüphanesi yükleniyor…");
  await pyodide.loadPackage("pandas");
  progress(65, "matplotlib kütüphanesi yükleniyor…");
  await pyodide.loadPackage("matplotlib");
  progress(88, "Grafik motoru hazırlanıyor…");
  const response = await fetch("/veri-gorsellestirici/runtime.py");
  if (!response.ok) throw new Error("runtime.py alınamadı");
  pyodide.runPython(await response.text());
  progress(100, "Python hazır");
}

function call(name, argument) {
  const fn = pyodide.globals.get(name);
  try {
    return fn(argument);
  } finally {
    if (fn.destroy) fn.destroy();
  }
}

self.onmessage = async function (event) {
  const msg = event.data;
  try {
    if (!ready) ready = boot();
    await ready;
    if (msg.type === "init") return self.postMessage({ type: "ready", id: msg.id });
    let result;
    if (msg.type === "load") {
      pyodide.FS.writeFile(msg.filename, msg.text);
      result = JSON.parse(call("load_data", msg.code));
    } else if (msg.type === "run") {
      result = JSON.parse(call("run_code", msg.code));
    } else if (msg.type === "export") {
      result = { csv: call("export_csv", "") };
    }
    self.postMessage({ type: "result", id: msg.id, result: result });
  } catch (error) {
    self.postMessage({ type: "failure", id: msg.id, message: String((error && error.message) || error), fatal: !pyodide || !pyodide.globals });
  }
};
