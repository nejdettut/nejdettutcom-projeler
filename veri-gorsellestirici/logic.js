/* Saf yardımcılar: CSV biçimini tanıma ve Python kodu üretme. Ekrandan bağımsızdır. */
(function (root) {
  "use strict";

  function countOutsideQuotes(line, ch) {
    var quoted = false, n = 0;
    for (var i = 0; i < line.length; i++) {
      if (line[i] === '"') quoted = !quoted;
      else if (!quoted && line[i] === ch) n++;
    }
    return n;
  }

  function splitLine(line, sep) {
    var cells = [], cell = "", quoted = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (c === '"') {
        if (quoted && line[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted;
      } else if (c === sep && !quoted) { cells.push(cell); cell = ""; }
      else cell += c;
    }
    cells.push(cell);
    return cells;
  }

  /** Ayraç, ondalık virgül ve binlik nokta kullanımını ilk satırlardan tahmin eder. */
  function detectFormat(text) {
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); }).slice(0, 200);
    var header = lines[0] || "";
    var sep = ",", best = 0;
    [";", "\t", "|", ","].forEach(function (c) {
      var n = countOutsideQuotes(header, c);
      if (n > best) { best = n; sep = c; }
    });
    var cells = [];
    lines.slice(1).forEach(function (l) { splitLine(l, sep).forEach(function (v) { cells.push(v.trim()); }); });
    var decimalComma = sep !== "," && cells.some(function (v) { return /^-?\d+(\.\d{3})*,\d+$/.test(v); });
    // Noktalı tarih (01.03.2026) varsa binlik ayırıcı kullanmak tarihleri sayıya çevirirdi.
    var hasDottedDate = cells.some(function (v) { return /^\d{1,2}\.\d{1,2}\.\d{2,4}/.test(v); });
    var thousands = decimalComma && !hasDottedDate && cells.some(function (v) { return /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v); });
    var textColumns = [], thousandColumns = [];
    var rows = lines.slice(1).map(function (l) { return splitLine(l, sep); });
    splitLine(header, sep).forEach(function (name, i) {
      var values = rows.map(function (r) { return (r[i] || "").trim(); }).filter(Boolean);
      // "007" gibi baştaki sıfırlı kodlar sayıya çevrilirse sıfırlar kaybolur.
      if (values.some(function (v) { return /^0\d+$/.test(v); })) textColumns.push(name);
      else if (decimalComma && !thousands && values.length &&
        values.every(function (v) { return /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(v); }) &&
        values.some(function (v) { return /\d\.\d{3}/.test(v); })) thousandColumns.push(name);
    });
    return { sep: sep, decimal: decimalComma ? "," : ".", thousands: thousands ? "." : null, textColumns: textColumns, thousandColumns: thousandColumns };
  }

  function py(value) { return JSON.stringify(value); }

  function safeFileName(name) {
    var map = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" };
    var base = String(name).replace(/\.[^.]*$/, "").replace(/[çğıöşüÇĞİÖŞÜ]/g, function (c) { return map[c]; })
      .replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
    return (base || "veri") + ".csv";
  }

  function buildLoadCode(filename, format) {
    var args = [py(filename)];
    if (format.sep !== ",") args.push("sep=" + py(format.sep));
    if (format.decimal !== ".") args.push("decimal=" + py(format.decimal));
    if (format.thousands) args.push("thousands=" + py(format.thousands));
    var text = format.textColumns || [];
    if (text.length) args.push("dtype={" + text.map(function (c) { return py(c) + ": str"; }).join(", ") + "}");
    var code = "import pandas as pd\n\ndf = pd.read_csv(" + args.join(", ") + ")";
    (format.thousandColumns || []).forEach(function (c) {
      var col = "df[" + py(c) + "]";
      code += "\n# Binlik noktayı kaldır, ondalık virgülü noktaya çevir\n" + col + " = pd.to_numeric(" + col +
        '.astype(str).str.replace(".", "", regex=False).str.replace(",", ".", regex=False), errors="coerce")';
    });
    return code;
  }

  var AGG_LABEL = { sum: "Toplam", mean: "Ortalama", count: "Adet", max: "En yüksek", min: "En düşük" };

  /**
   * opts: {kind: line|bar|hist|scatter|pie, x, y, agg: none|sum|mean|count|max|min, bins, color, title}
   * x ve y, Python sabiti olarak {literal, name} nesneleridir.
   */
  function buildChartCode(opts) {
    var x = opts.x, y = opts.y, agg = opts.agg || "none", color = py(opts.color || "#2563eb");
    var lines = ["import matplotlib.pyplot as plt", ""];
    var title, xlabel = x.name, ylabel = "";

    if (opts.kind === "hist") {
      var bins = Math.min(100, Math.max(2, Math.round(Number(opts.bins) || 10)));
      title = x.name + " dağılımı";
      ylabel = "Frekans";
      lines.push("fig, ax = plt.subplots(figsize=(9, 5))");
      lines.push("ax.hist(df[" + x.literal + "].dropna(), bins=" + bins + ", color=" + color + ', edgecolor="white")');
    } else if (opts.kind === "scatter") {
      title = x.name + " ve " + y.name + " ilişkisi";
      ylabel = y.name;
      lines.push("fig, ax = plt.subplots(figsize=(9, 5))");
      lines.push("ax.scatter(df[" + x.literal + "], df[" + y.literal + "], color=" + color + ", alpha=0.7, s=60)");
    } else {
      var valueName;
      if (agg === "count") {
        lines.push("# Her değerden kaç tane olduğunu say");
        lines.push("veri = df[" + x.literal + "].value_counts(sort=False)");
        valueName = "Adet";
      } else if (agg !== "none") {
        lines.push("# Aynı " + String(x.name).replace(/\s+/g, " ") + " değerine sahip satırları birleştir");
        lines.push("veri = df.groupby(" + x.literal + ", sort=False)[" + y.literal + "]." + agg + "()");
        valueName = AGG_LABEL[agg] + " " + y.name;
      } else if (x.literal === y.literal) {
        lines.push("veri = df[" + x.literal + "].dropna()");
        valueName = y.name;
      } else {
        lines.push("veri = df.set_index(" + x.literal + ")[" + y.literal + "]");
        valueName = y.name;
      }
      title = x.name + " bazında " + valueName;
      if (opts.kind === "pie") {
        lines.push("veri = veri.dropna().sort_values(ascending=False)");
        lines.push("if len(veri) > 7:  # küçük dilimleri birleştir");
        lines.push('    veri = pd.concat([veri.head(6), pd.Series({"Diğer": veri.iloc[6:].sum()})])');
        lines.push("");
        lines.push("fig, ax = plt.subplots(figsize=(7, 7))");
        lines.push('ax.pie(veri, labels=veri.index.astype(str), autopct="%1.1f%%", startangle=90,');
        lines.push('       wedgeprops={"edgecolor": "white"})');
        xlabel = "";
      } else {
        ylabel = valueName;
        if (opts.kind === "bar") {
          lines.push("veri = veri.head(40)  # en fazla 40 sütun");
          lines.push("");
          lines.push("fig, ax = plt.subplots(figsize=(9, 5))");
          lines.push("ax.bar(veri.index.astype(str), veri.values, color=" + color + ")");
          lines.push('ax.tick_params(axis="x", rotation=45)');
        } else {
          lines.push("");
          lines.push("fig, ax = plt.subplots(figsize=(9, 5))");
          lines.push("ax.plot(veri.index.astype(str), veri.values, color=" + color + ', marker="o")');
          lines.push("ax.xaxis.set_major_locator(plt.MaxNLocator(15, integer=True))  # etiketler üst üste binmesin");
          lines.push('ax.tick_params(axis="x", rotation=45)');
        }
      }
    }

    lines.push("ax.set_title(" + py(opts.title || title) + ")");
    if (opts.kind !== "pie") {
      lines.push("ax.set_xlabel(" + py(xlabel) + ")");
      lines.push("ax.set_ylabel(" + py(ylabel) + ")");
      lines.push('ax.grid(axis="y", alpha=0.3)');
      if (agg === "count" && opts.kind !== "scatter" && opts.kind !== "hist") lines.push("ax.yaxis.set_major_locator(plt.MaxNLocator(integer=True))  # adetler tam sayıdır");
    }
    lines.push("plt.tight_layout()");
    lines.push("plt.show()");
    var code = lines.join("\n");
    if (/\bpd\./.test(code)) code = "import pandas as pd\n" + code;
    return code;
  }

  var api = { detectFormat: detectFormat, buildLoadCode: buildLoadCode, buildChartCode: buildChartCode, safeFileName: safeFileName };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VizLogic = api;
})(this);
