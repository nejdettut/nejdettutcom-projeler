// Bank statement spending analysis. Pure logic first (testable in Node), UI below.
(function () {
  "use strict";

  /* ---------- Categories and rules ---------- */
  const DEFAULT_CATEGORIES = [
    ["market", "Market", "migros,bim,a101,sok,sok market,carrefour,carrefoursa,file market,hakmar,onur market,macrocenter,metro gross,tarim kredi,market,manav,kasap,bakkal,getir,istegelsin"],
    ["restoran", "Restoran & Kafe", "restoran,restaurant,lokanta,kafe,cafe,kahve,starbucks,espresso,burger,mcdonalds,pizza,domino,kebap,doner,pide,firin,pastane,simit,yemeksepeti,trendyol yemek,getir yemek,tavuk dunyasi,kofteci"],
    ["akaryakit", "Akaryakıt", "opet,shell,bp,petrol ofisi,petrol,aytemiz,total oil,totalenergies,akaryakit,benzin,lukoil,alpet,sunpet"],
    ["ulasim", "Ulaşım", "taksi,uber,bitaksi,martiscooter,marti,metro,iett,ego genel,ankarakart,istanbulkart,izmirimkart,otobus,tcdd,pegasus,thy,turk hava,anadolujet,obilet,otopark,hgs,ogs,kopru gecis,otoyol"],
    ["fatura", "Fatura", "fatura,elektrik,enerjisa,baskent edas,dogalgaz,baskentgaz,igdas,su idaresi,aski,iski,izsu,turkcell,vodafone,turk telekom,turktelekom,superonline,turknet,kablonet"],
    ["konut", "Kira & Aidat", "kira,kira odemesi,aidat,site yonetimi,apartman"],
    ["abonelik", "Abonelik & Eğlence", "netflix,spotify,youtube premium,google one,apple com bill,disney,blutv,exxen,amazon prime,icloud,playstation,steam,sinema,cinemaximum,biletix,openai,chatgpt,spor salonu,fitness,macfit"],
    ["eticaret", "E-ticaret", "trendyol,hepsiburada,amazon,n11,ciceksepeti,pazarama,aliexpress,temu,sahibinden"],
    ["giyim", "Giyim", "lc waikiki,lcw,defacto,koton,mavi,boyner,zara,h m,flo,decathlon,ayakkabi,giyim"],
    ["ev", "Ev & Elektronik", "ikea,koctas,bauhaus,karaca,english home,madame coco,teknosa,mediamarkt,media markt,vatan bilgisayar,mobilya"],
    ["saglik", "Sağlık & Bakım", "eczane,eczanesi,hastane,hastanesi,poliklinik,tip merkezi,dis klinigi,medical,medikal,optik,laboratuvar,gratis,watsons,rossmann,kuafor,berber"],
    ["egitim", "Eğitim", "okul,kolej,kurs,dershane,universite,egitim,udemy,coursera,kitap,kitabevi,kirtasiye,d r,yayinlari,anaokulu,servis ucreti"],
    ["sigorta", "Sigorta", "sigorta,kasko,dask,emeklilik,bes katki"],
    ["vergi", "Vergi & Resmî", "vergi,mtv,gib,noter,harc,trafik cezasi,sgk,belediye"],
    ["banka", "Banka & Kredi", "faiz,komisyon,hesap isletim,kart aidati,bsmv,kkdf,masraf,kredi taksit,kredi odemesi,gecikme"],
    ["nakit", "Nakit Çekme", "atm,para cekme,nakit cekim,nakit avans"],
    ["kart", "Kredi Kartı Ödemesi", "kredi karti odemesi,kredi karti borc,kart borcu,kart odemesi,ekstre odemesi"],
    ["birikim", "Birikim & Yatırım", "altin alis,doviz alis,fon alis,hisse,yatirim hesabi,vadeli hesap,birikim"],
    ["transfer", "Para Transferi", "havale,eft,fast,virman,para transferi,para gonderme"],
    ["diger", "Diğer", ""],
  ].map(([id, name, kw]) => ({ id, name, keywords: kw ? kw.split(",") : [] }));
  const EXCLUDED = ["kart", "birikim", "transfer"];

  /* ---------- Text helpers ---------- */
  const TR_MAP = { "ı": "i", "ş": "s", "ğ": "g", "ü": "u", "ö": "o", "ç": "c", "â": "a", "î": "i", "û": "u" };
  const fold = (s) => String(s).toLocaleLowerCase("tr").replace(/[ışğüöçâîû]/g, (c) => TR_MAP[c]).replace(/[^a-z0-9]+/g, " ").trim();

  function compileRules(categories) {
    const list = [];
    categories.forEach((c, order) => c.keywords.forEach((k) => {
      const f = fold(k);
      // "transfer" is a fallback: a more specific category always wins over it.
      if (f) list.push({ id: c.id, kw: f, low: c.id === "transfer" ? 1 : 0, order });
    }));
    return list.sort((a, b) => a.low - b.low || b.kw.length - a.kw.length || a.order - b.order);
  }

  function matchCategory(desc, compiled) {
    const text = " " + fold(desc) + " ";
    const hit = compiled.find((r) => text.includes(r.kw.length <= 4 ? " " + r.kw + " " : " " + r.kw));
    return hit ? hit.id : null;
  }

  /** Removes IBANs, card/account numbers, e-mails and any digit run longer than 6. */
  function sanitize(desc) {
    return String(desc)
      .replace(/\S+@\S+\.\S+/g, " ")
      .replace(/\bTR\s?\d{2}(?:[\s-]?[0-9]){10,}/gi, " ")
      .replace(/\d(?:[\s\-./_]?[\d*xX•]){6,}/g, (m) => (m.replace(/[^\d*xX•]/g, "").length > 6 ? " " : m))
      .replace(/[*•]{2,}\s?\d*/g, " ")
      .replace(/\s+/g, " ").trim();
  }

  const descKey = (d) => fold(sanitize(d)).replace(/\d+/g, "").replace(/\s+/g, " ").trim() || fold(d);

  const NOISE = new Set(("pos alisveris alisverisi sanal kart karti islemi islem odeme odemesi tahsilat taksit taksidi tr tur ist istanbul ankara izmir antalya bursa " +
    "iyzico param paytr fast otomatik talimat fatura tic ticaret as ltd sti san www com mobil internet no ref nolu").split(" "));
  function merchantName(desc) {
    const all = fold(sanitize(desc)).split(" ").filter((w) => w && !/^\d+$/.test(w) && !(w.length > 4 && /\d/.test(w) && /[a-z]/.test(w)));
    const good = all.filter((w) => !NOISE.has(w) && w.length > 1);
    const words = (good.length ? good : all).slice(0, 2);
    // Recover the original spelling (Turkish characters) where possible.
    const original = sanitize(desc).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.map((w) => original.find((o) => fold(o) === w) || w).join(" ").toLocaleUpperCase("tr") || "BİLİNMEYEN";
  }

  /* ---------- CSV ---------- */
  function parseCSV(text, delim) {
    const rows = [];
    let row = [], cell = "", quoted = false;
    text = String(text).replace(/^\uFEFF/, "");
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += ch;
      } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ""; }
      else if (ch === delim) { row.push(cell.trim()); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell.trim()); cell = "";
        if (row.some(Boolean)) rows.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  function detectDelimiter(text) {
    const sample = String(text).split(/\r?\n/).filter((l) => l.trim()).slice(0, 30);
    const count = (d) => sample.filter((l) => l.replace(/"[^"]*"/g, "").split(d).length >= 3).length;
    const scores = ["\t", ";", "|", ","].map((d) => [d, count(d)]);
    // Tab/semicolon win over comma, which also appears inside Turkish numbers.
    const strong = scores.slice(0, 3).find(([, n]) => n >= Math.max(1, sample.length * 0.5));
    return strong ? strong[0] : scores.sort((a, b) => b[1] - a[1])[0][0];
  }

  function parseAmount(raw, fmt) {
    let s = String(raw == null ? "" : raw).replace(/\u2212/g, "-").replace(/(TRY|TL|₺|\$|€|\s|\u00a0)/gi, "");
    if (!s) return null;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(/\((B|A)\)$/i, "");
    if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
    if (/^[+-]/.test(s)) { if (s[0] === "-") neg = true; s = s.slice(1); }
    if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
    let dec;
    if (fmt === "tr") dec = ",";
    else if (fmt === "en") dec = ".";
    else {
      const c = s.lastIndexOf(","), d = s.lastIndexOf(".");
      if (c >= 0 && d >= 0) dec = c > d ? "," : ".";
      else if (c >= 0) dec = s.indexOf(",") === c ? "," : ".";
      else if (d >= 0) dec = s.indexOf(".") === d && !/\.\d{3}$/.test(s) ? "." : ",";
      else dec = ",";
    }
    s = s.split(dec === "," ? "." : ",").join("").replace(dec, ".");
    const n = Number(s);
    return Number.isFinite(n) ? (neg ? -n : n) : null;
  }

  /** Decides one number format for the whole column. */
  function detectNumberFormat(values) {
    let tr = 0, en = 0;
    values.forEach((v) => {
      const s = String(v).replace(/[^\d.,]/g, "");
      if (/,\d{1,2}$/.test(s)) tr++;
      else if (/\.\d{1,2}$/.test(s)) en++;
    });
    return en > tr ? "en" : "tr";
  }

  function parseDate(raw, fmt) {
    const s = String(raw || "").trim();
    let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else {
      m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4}|\d{2})(?!\d)/);
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = +m[3];
      if (fmt === "mdy") { d = +m[2]; mo = +m[1]; }
      if (y < 100) y += 2000;
    }
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1990 || y > 2100) return null;
    return dt.toISOString().slice(0, 10);
  }

  function detectDateFormat(values) {
    const parts = values.map((v) => String(v).match(/^\s*(\d{1,2})[-./](\d{1,2})[-./]\d{2,4}/)).filter(Boolean);
    return parts.some((m) => +m[2] > 12) && !parts.some((m) => +m[1] > 12) ? "mdy" : "dmy";
  }

  function detectHeaderRow(rows) {
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const f = rows[i].map(fold);
      if (f.some((c) => /(tarih|date)/.test(c)) && f.some((c) => /(tutar|amount|miktar|borc|alacak|debit|credit|aciklama|description)/.test(c)) &&
        !rows[i].some((c) => parseDate(c))) return i + 1;
    }
    return 0;
  }

  function guessMapping(rows, headerRow) {
    const width = Math.max(0, ...rows.slice(0, 50).map((r) => r.length));
    const head = headerRow ? rows[headerRow - 1].map(fold) : [];
    const data = rows.slice(headerRow, headerRow + 40);
    const find = (...res) => { for (const re of res) { const i = head.findIndex((h) => re.test(h)); if (i >= 0) return i; } return -1; };
    const share = (i, test) => data.filter((r) => test(r[i] || "")).length / (data.length || 1);
    const cols = [...Array(width).keys()];
    let date = find(/islem tarihi/, /tarih|date/);
    if (date < 0) date = cols.find((i) => share(i, (v) => !!parseDate(v)) > 0.5) ?? 0;
    let desc = find(/aciklama|description/, /detay|merchant|isyeri|islem adi/, /^islem$/);
    if (desc < 0) {
      const letters = (i) => data.reduce((a, r) => a + (String(r[i] || "").match(/\p{L}/gu) || []).length, 0);
      desc = cols.filter((i) => i !== date).sort((a, b) => letters(b) - letters(a))[0] ?? 1;
    }
    let amount = find(/islem tutari|^tutar/, /tutar|amount|miktar/);
    if (amount < 0) amount = cols.find((i) => i !== date && i !== desc && !/bakiye|balance/.test(head[i] || "") && share(i, (v) => parseAmount(v) !== null && !parseDate(v)) > 0.6) ?? -1;
    const debit = find(/^borc( tutari)?( tl)?$|debit|cikan/), credit = find(/^alacak( tutari)?( tl)?$|credit|giren/);
    const dir = find(/borc alacak|^b a$|islem yonu|^yon$/);
    const split = debit >= 0 && credit >= 0 && amount < 0;
    return { date, desc, amount, debit, credit, dir, mode: split ? "split" : "single" };
  }

  /** Turns raw rows into transactions. out > 0 means money spent. */
  function buildTransactions(rows, map) {
    const data = rows.slice(map.headerRow);
    const col = (r, i) => (i >= 0 ? r[i] || "" : "");
    const amountCols = map.mode === "split" ? [map.debit, map.credit] : [map.amount];
    const numFmt = map.numFmt === "auto" ? detectNumberFormat(data.flatMap((r) => amountCols.map((i) => col(r, i)))) : map.numFmt;
    const dateFmt = map.dateFmt === "auto" ? detectDateFormat(data.map((r) => col(r, map.date))) : map.dateFmt;
    const items = [];
    let skipped = 0;
    data.forEach((r) => {
      const date = parseDate(col(r, map.date), dateFmt);
      const desc = col(r, map.desc).replace(/\s+/g, " ").trim();
      let amount = null, dir = 0;
      if (map.mode === "split") {
        const b = parseAmount(col(r, map.debit), numFmt), a = parseAmount(col(r, map.credit), numFmt);
        if (b) { amount = Math.abs(b); dir = 1; } else if (a) { amount = Math.abs(a); dir = -1; }
      } else {
        const v = parseAmount(col(r, map.amount), numFmt);
        if (v) {
          amount = v;
          const flag = fold(col(r, map.dir));
          if (/^(b|borc|d|debit|cikis|gider)\b/.test(flag)) { dir = 1; amount = Math.abs(v); }
          else if (/^(a|alacak|c|credit|giris|gelir)\b/.test(flag)) { dir = -1; amount = Math.abs(v); }
        }
      }
      if (!date || amount === null || !desc) { skipped++; return; }
      items.push({ date, desc, amount, dir });
    });
    let sign = map.sign;
    if (sign === "auto") sign = items.filter((t) => t.amount < 0).length >= items.filter((t) => t.amount > 0).length ? "negative" : "positive";
    const tx = items.map((t) => ({
      date: t.date, desc: t.desc,
      out: t.dir ? t.dir * t.amount : (sign === "negative" ? -t.amount : t.amount),
    })).sort((a, b) => b.date.localeCompare(a.date));
    return { tx, skipped, numFmt, dateFmt, sign };
  }

  function categorize(tx, categories, manual, ai) {
    const compiled = compileRules(categories);
    const ids = new Set(categories.map((c) => c.id));
    return tx.map((t) => {
      const key = descKey(t.desc);
      let cat = null, source = "";
      if (manual[key] && ids.has(manual[key])) { cat = manual[key]; source = "elle"; }
      else if (t.out < 0) { cat = "gelir"; }
      else if ((cat = matchCategory(t.desc, compiled))) source = "kural";
      else if (ai[key] && ids.has(ai[key])) { cat = ai[key]; source = "yapay zekâ"; }
      return { ...t, key, cat: cat || "diger", unknown: !cat, source, merchant: merchantName(t.desc) };
    });
  }

  /* ---------- Analysis ---------- */
  const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const sum = (a) => a.reduce((x, t) => x + t.out, 0);
  const group = (list, key) => list.reduce((m, t) => { (m[key(t)] = m[key(t)] || []).push(t); return m; }, {});

  function monthRange(months) {
    if (!months.length) return [];
    const sorted = [...months].sort(), out = [];
    let [y, m] = sorted[0].split("-").map(Number);
    for (let guard = 0; guard < 600; guard++) {
      const id = y + "-" + String(m).padStart(2, "0");
      out.push(id);
      if (id >= sorted[sorted.length - 1]) break;
      if (++m > 12) { m = 1; y++; }
    }
    return out;
  }

  // Everyday shopping can look periodic by chance; it is not a committed payment.
  const NOT_RECURRING = ["market", "restoran", "akaryakit", "eticaret", "giyim", "ev", "nakit", "saglik", "ulasim"];

  /** Same merchant, roughly monthly (or weekly), similar amount. */
  function findRecurring(spend) {
    const found = [];
    Object.values(group(spend.filter((t) => !NOT_RECURRING.includes(t.cat)), (t) => t.merchant)).forEach((list) => {
      if (list.length < 2) return;
      const s = [...list].sort((a, b) => a.date.localeCompare(b.date));
      const med = median(s.map((t) => t.out));
      // Bills and rent vary more than subscriptions.
      const tol = ["fatura", "konut"].includes(s[0].cat) ? 0.45 : 0.15;
      const similar = s.filter((t) => Math.abs(t.out - med) <= med * tol);
      if (similar.length < 2 || similar.length < s.length * 0.75) return;
      const gaps = similar.slice(1).map((t, i) => (Date.parse(t.date) - Date.parse(similar[i].date)) / 864e5);
      const gap = median(gaps);
      const regular = (lo, hi) => gap >= lo && gap <= hi && gaps.filter((g) => g >= lo && g <= hi).length >= gaps.length * 0.6;
      let period = "", monthly = med;
      if (regular(25, 35)) period = "Aylık";
      else if (similar.length >= 4 && regular(6, 8) && ["abonelik", "konut", "egitim"].includes(s[0].cat)) { period = "Haftalık"; monthly = med * 52 / 12; }
      else return;
      const last = similar[similar.length - 1];
      found.push({ merchant: s[0].merchant, cat: last.cat, period, amount: med, monthly, count: similar.length, last: last.date, sure: similar.length >= 3 });
    });
    return found.sort((a, b) => b.monthly - a.monthly);
  }

  /** Unique unknown descriptions for the AI: descriptions and amounts only. */
  function buildAIRequest(items, categories, limit) {
    const groups = Object.values(group(items.filter((t) => t.unknown && t.out > 0), (t) => t.key))
      .sort((a, b) => sum(b) - sum(a));
    const picked = groups.slice(0, limit || 150);
    const lines = picked.map((g, i) => `${i + 1} | ${sanitize(g[0].desc).replace(/\|/g, " ").slice(0, 60) || "?"} | ${median(g.map((t) => t.out)).toFixed(2)}`);
    const cats = categories.map((c) => `${c.id} (${c.name})`).join(", ");
    return { input: `Kategoriler: ${cats}\nSatırlar (no | açıklama | tutar TL):\n${lines.join("\n")}`, lines, keys: picked.map((g) => g[0].key), remaining: groups.length - picked.length };
  }

  function sampleCSV() {
    const rows = ["Tarih;Açıklama;Tutar"];
    const tl = (n) => (n < 0 ? "-" : "") + Math.abs(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    [9, 10, 11, 12].forEach((m, i) => {
      const add = (d, text, n) => rows.push(`${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.2026;${text};${tl(n)}`);
      add(1, "MAAŞ ÖDEMESİ", 68500);
      add(2, "FAST KİRA ÖDEMESİ", -18000);
      add(3, "MIGROS TİCARET ANKARA", -1245.9 - i * 90);
      add(4, "NETFLIX.COM", -229.99);
      add(5, "TURKCELL FATURA OTOMATİK ÖDEME", -485 - i * 12);
      add(6, "OPET AKARYAKIT ETİMESGUT", -1650 - i * 70);
      add(7, "SPOTIFY P3A1B2", -99);
      add(8, "ENERJİSA ELEKTRİK FATURASI", -[612.4, 548.15, 701.3, 884.6][i]);
      add(9, "BİM A.Ş. 4543********1234", -412.5 - i * 33);
      add(11, "YEMEKSEPETİ SANAL POS", -385 - i * 41);
      add(12, "MAVİ KÖŞE TUHAFİYE", -240 - i * 15);
      add(14, "TRENDYOL.COM", -[899.9, 1540, 2675.5, 1120][i]);
      add(15, "SİTE YÖNETİMİ AİDAT", -1250);
      add(17, "ECZANE YAŞAM", -318.75 - i * 20);
      add(18, "LEZZET DURAĞI ANKARA", -520 - i * 60);
      add(20, "A101 ELVANKENT", -356.25 + i * 18);
      add(21, "PATİ DÜNYASI PETSHOP", -690);
      add(22, "EFT GÖNDERİMİ TR12 0006 2000 0001 2345 6789 01", -2000);
      add(24, "KREDİ KARTI BORÇ ÖDEMESİ", -5000);
      add(26, "STARBUCKS ANKAMALL", -215 - i * 10);
    });
    return rows.join("\n");
  }

  const core = { DEFAULT_CATEGORIES, fold, compileRules, matchCategory, sanitize, merchantName, parseCSV, detectDelimiter, parseAmount, parseDate, detectHeaderRow, guessMapping, buildTransactions, categorize, findRecurring, buildAIRequest, monthRange, sampleCSV, descKey };
  if (typeof document === "undefined") { if (typeof module !== "undefined") module.exports = core; return; }

  /* ---------- UI ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => window.Lab.esc(s);
  const PREFIX = "lab:harcama-analizi:";
  const load = (k, d) => { try { const v = localStorage.getItem(PREFIX + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } };
  const drop = (k) => { try { localStorage.removeItem(PREFIX + k); } catch (e) { /* ignore */ } };
  const money = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
  const tl = (n) => money.format(n);
  const monthName = (id) => new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(id + "-01T00:00:00Z"));
  const trDate = (d) => d.split("-").reverse().join(".");

  const copyCats = (c) => c.map((x) => ({ id: x.id, name: x.name, keywords: [...x.keywords] }));
  const savedCats = load("rules", null);
  let categories = Array.isArray(savedCats) && savedCats.length ? savedCats : copyCats(DEFAULT_CATEGORIES);
  let manual = load("manual", {}), ai = load("ai", {});
  let text = "", rows = [], raw = [], items = [], charts = {}, shown = 100;

  const catName = (id) => (id === "gelir" ? "Gelir / iade" : (categories.find((c) => c.id === id) || { name: "Diğer" }).name);
  const options = (list, sel) => list.map(([v, n]) => `<option value="${esc(v)}"${String(v) === String(sel) ? " selected" : ""}>${esc(n)}</option>`).join("");
  const alertBox = (id, msg, kind) => { $(id).innerHTML = msg ? `<div class="alert ${kind || "err"}">${esc(msg)}</div>` : ""; };

  /* Step 1 */
  async function readFile(file) {
    alertBox("readErr", "");
    if (!file) return;
    if (/\.(xlsx?|pdf)$/i.test(file.name)) return alertBox("readErr", "Bu dosya türü okunamıyor. Excel’de “Farklı Kaydet → CSV” seçeneğiyle kaydedip yeniden yükleyin.");
    if (file.size > 3e6) return alertBox("readErr", "Dosya çok büyük (en fazla 3 MB).");
    const buf = await file.arrayBuffer();
    let content;
    try { content = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
    catch (e) {
      const b = new Uint8Array(buf);
      content = new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : "windows-1254").decode(buf);
    }
    $("paste").value = content;
    openMapping();
  }

  function openMapping() {
    text = $("paste").value;
    alertBox("readErr", "");
    if (!text.trim()) { $("mapCard").classList.add("hidden"); return alertBox("readErr", "Önce bir dosya seçin, metin yapıştırın ya da “Örnekle doldur”a basın."); }
    $("delim").value = detectDelimiter(text);
    remap();
    $("mapCard").classList.remove("hidden");
  }

  /** Re-reads with the chosen delimiter and re-guesses every column. */
  function remap() {
    rows = parseCSV(text, $("delim").value);
    $("headerRow").value = detectHeaderRow(rows);
    fillColumns();
  }

  function fillColumns() {
    const hr = Math.max(0, Math.min(+$("headerRow").value || 0, rows.length));
    const g = guessMapping(rows, hr);
    const width = Math.max(0, ...rows.slice(0, 50).map((r) => r.length));
    const cols = [...Array(width).keys()].map((i) => [i, (hr && rows[hr - 1][i]) || `Sütun ${i + 1}`]);
    const withNone = [[-1, "— yok —"], ...cols];
    $("colDate").innerHTML = options(cols, g.date);
    $("colDesc").innerHTML = options(cols, g.desc);
    $("colAmount").innerHTML = options(withNone, g.amount);
    $("colDir").innerHTML = options(withNone, g.dir);
    $("colDebit").innerHTML = options(withNone, g.debit);
    $("colCredit").innerHTML = options(withNone, g.credit);
    $("amountMode").value = g.mode;
    refreshPreview();
  }

  const readMapping = () => ({
    headerRow: Math.max(0, +$("headerRow").value || 0), date: +$("colDate").value, desc: +$("colDesc").value, amount: +$("colAmount").value,
    dir: +$("colDir").value, debit: +$("colDebit").value, credit: +$("colCredit").value, mode: $("amountMode").value,
    sign: $("sign").value, numFmt: $("numFmt").value, dateFmt: $("dateFmt").value,
  });

  function refreshPreview() {
    const split = $("amountMode").value === "split";
    document.querySelectorAll(".m-single").forEach((e) => e.classList.toggle("hidden", split));
    document.querySelectorAll(".m-split").forEach((e) => e.classList.toggle("hidden", !split));
    const r = buildTransactions(rows, readMapping());
    $("preview").innerHTML = r.tx.length
      ? '<tr><th>Tarih</th><th>Açıklama</th><th class="num">Tutar</th><th>Yön</th></tr>' + r.tx.slice(0, 5).map((t) =>
        `<tr><td>${trDate(t.date)}</td><td class="desc">${esc(t.desc)}</td><td class="num">${tl(Math.abs(t.out))}</td><td>${t.out > 0 ? "Harcama" : "Gelir / iade"}</td></tr>`).join("")
      : "";
    $("parseInfo").textContent = r.tx.length
      ? `${r.tx.length} işlem okundu${r.skipped ? `, ${r.skipped} satır atlandı (tarih, açıklama veya tutar okunamadı)` : ""}.`
      : "Hiç işlem okunamadı. Ayırıcıyı, başlık satırını ve sütunları kontrol edin.";
    $("analyze").disabled = !r.tx.length;
    return r;
  }

  function analyze() {
    const r = refreshPreview();
    if (!r.tx.length) return;
    raw = r.tx;
    if ($("remember").checked) save("data", { text, map: readMapping(), delim: $("delim").value });
    else drop("data");
    shown = 100;
    $("q").value = "";
    $("dash").classList.remove("hidden");
    const months = monthRange(raw.map((t) => t.date.slice(0, 7))).reverse();
    $("month").innerHTML = options([["", "Tüm dönem"], ...months.map((m) => [m, monthName(m)])], "");
    render();
  }

  /* Step 3 */
  const isSpend = (t) => t.out > 0 && t.cat !== "gelir" && !($("exclude").checked && EXCLUDED.includes(t.cat));

  function view() {
    const month = $("month").value;
    const inPeriod = items.filter((t) => !month || t.date.startsWith(month));
    const spend = inPeriod.filter(isSpend);
    const cats = Object.entries(group(spend, (t) => t.cat)).map(([id, l]) => ({ id, total: sum(l), count: l.length })).sort((a, b) => b.total - a.total);
    const merchants = Object.entries(group(spend, (t) => t.merchant)).map(([name, l]) => ({ name, total: sum(l), count: l.length })).sort((a, b) => b.total - a.total).slice(0, 10);
    const allSpend = items.filter(isSpend);
    const months = monthRange(items.map((t) => t.date.slice(0, 7))).map((m) => ({
      id: m, spend: sum(allSpend.filter((t) => t.date.startsWith(m))), income: -sum(items.filter((t) => t.out < 0 && t.date.startsWith(m))),
    }));
    return { month, inPeriod, spend, total: sum(spend), income: -sum(inPeriod.filter((t) => t.out < 0)), cats, merchants, months, recurring: findRecurring(allSpend) };
  }

  function render() {
    items = categorize(raw, categories, manual, ai);
    const v = view();
    const monthly = v.recurring.reduce((a, r) => a + r.monthly, 0);
    $("tiles").innerHTML = [
      ["Toplam harcama", tl(v.total)],
      v.month ? ["İşlem başı ortalama", tl(v.spend.length ? v.total / v.spend.length : 0)] : ["Aylık ortalama", tl(v.total / (v.months.length || 1))],
      ["Gelir / iade", tl(v.income)],
      ["Düzenli ödemeler (aylık)", tl(monthly)],
    ].map(([a, b]) => `<div class="tile"><span>${a}</span><strong>${b}</strong></div>`).join("");
    renderAI();
    renderCharts(v);
    $("catTable").innerHTML = v.cats.length ? '<tr><th>Kategori</th><th class="num">İşlem</th><th class="num">Tutar</th><th class="num">Pay</th></tr>' +
      v.cats.map((c) => `<tr><td>${esc(catName(c.id))}</td><td class="num">${c.count}</td><td class="num">${tl(c.total)}</td><td class="num">%${Math.round(c.total / v.total * 100)}</td></tr>`).join("")
      : '<tr><td class="muted">Bu dönemde harcama yok.</td></tr>';
    $("trendTable").innerHTML = '<tr><th>Ay</th><th class="num">Harcama</th><th class="num">Gelir / iade</th></tr>' +
      v.months.map((m) => `<tr><td>${monthName(m.id)}</td><td class="num">${tl(m.spend)}</td><td class="num">${tl(m.income)}</td></tr>`).join("");
    $("merchants").innerHTML = v.merchants.length ? '<tr><th>Yer</th><th class="num">İşlem</th><th class="num">Toplam</th></tr>' +
      v.merchants.map((m) => `<tr><td class="desc">${esc(m.name)}</td><td class="num">${m.count}</td><td class="num">${tl(m.total)}</td></tr>`).join("")
      : '<tr><td class="muted">Kayıt yok.</td></tr>';
    $("recurring").innerHTML = v.recurring.length
      ? '<div class="scroll"><table class="tbl"><tr><th>Ödeme</th><th class="num">Tutar</th><th>Son tarih</th></tr>' + v.recurring.map((r) =>
        `<tr><td class="desc">${esc(r.merchant)} <span class="tag">${r.period} · ${r.count} kez${r.sure ? "" : " · olası"}</span></td><td class="num">${tl(r.amount)}</td><td>${trDate(r.last)}</td></tr>`).join("") +
        `</table></div><p class="small">Yıllık tahmini yük: <strong>${tl(monthly * 12)}</strong>. Kullanmadığınız abonelik var mı, kontrol edin.</p>`
      : '<p class="muted">Tekrarlayan ödeme bulunamadı. En az iki-üç aylık ekstre yüklerseniz daha iyi sonuç alırsınız.</p>';
    const sel = $("fcat").value;
    $("fcat").innerHTML = options([["", "Tümü"], ["gelir", "Gelir / iade"], ...categories.map((c) => [c.id, c.name])], sel);
    renderTable();
  }

  function renderAI() {
    const req = buildAIRequest(items, categories, 150);
    const box = $("aiBox");
    if (!req.lines.length) { box.innerHTML = '<span class="pill">✓ Tüm harcamalar kategorilendi</span>'; return; }
    box.innerHTML = `<p><strong>${req.lines.length + req.remaining}</strong> farklı açıklama kurallarla tanınamadı; şimdilik “Diğer” altında.</p>
      <div class="row noprint"><button class="btn" id="aiBtn">✨ Yapay zekâ ile kategorile</button></div>
      <details class="noprint mt"><summary class="small">Gönderilecek veriyi gör (${req.lines.length} satır)</summary><pre>${esc(req.input)}</pre></details>`;
    $("aiBtn").addEventListener("click", (e) => {
      window.Lab.busy(e.currentTarget, async () => {
        const res = await window.Lab.aiJSON("harcama-analizi", req.input);
        const map = res && typeof res.sonuc === "object" && res.sonuc ? res.sonuc : {};
        const ids = new Set(categories.map((c) => c.id));
        let done = 0;
        req.keys.forEach((key, i) => { const c = map[i + 1]; if (ids.has(c)) { ai[key] = c; done++; } });
        if (!done) throw new Error("Yapay zekâ kullanılabilir bir sonuç döndürmedi, tekrar deneyin.");
        save("ai", ai);
        render();
        alertBox("aiErr", `${done} açıklama kategorilendi. Sonuçlar hatalı olabilir; aşağıdaki listeden düzeltebilirsiniz.`, "info");
      }, $("aiErr"));
    });
  }

  function renderCharts(v) {
    Object.values(charts).forEach((c) => c.destroy());
    charts = {};
    const noChart = !window.Chart;
    document.querySelectorAll(".chart").forEach((e) => e.classList.toggle("hidden", noChart));
    if (noChart) return; // the tables below carry the same numbers
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    const ink = dark ? "#94A3B8" : "#64748B", grid = dark ? "#1E293B" : "#E2E8F0";
    const blue = dark ? "#3987e5" : "#2a78d6", orange = dark ? "#d95926" : "#eb6834";
    const short = (n) => new Intl.NumberFormat("tr-TR", { notation: "compact" }).format(n);
    const axis = (extra) => ({ ticks: { color: ink, ...extra }, grid: { color: grid }, border: { display: false } });
    const tooltip = { callbacks: { label: (c) => `${c.dataset.label}: ${tl(c.raw)}` } };
    const base = { responsive: true, maintainAspectRatio: false, animation: false };
    const bar = { borderRadius: 4, maxBarThickness: 22 };
    $("catBox").style.height = Math.max(160, v.cats.length * 26 + 40) + "px";
    charts.cat = new window.Chart($("catChart"), {
      type: "bar",
      data: { labels: v.cats.map((c) => catName(c.id)), datasets: [{ label: "Harcama", data: v.cats.map((c) => c.total), backgroundColor: blue, ...bar }] },
      options: { ...base, indexAxis: "y", plugins: { legend: { display: false }, tooltip }, scales: { x: axis({ callback: short }), y: axis({ autoSkip: false }) } },
    });
    charts.trend = new window.Chart($("trendChart"), {
      type: "bar",
      data: {
        labels: v.months.map((m) => monthName(m.id).replace(/ 20(\d\d)/, " $1")),
        datasets: [{ label: "Harcama", data: v.months.map((m) => m.spend), backgroundColor: blue, ...bar },
          { label: "Gelir / iade", data: v.months.map((m) => m.income), backgroundColor: orange, ...bar }],
      },
      options: { ...base, plugins: { legend: { labels: { color: ink, boxWidth: 12 } }, tooltip }, scales: { x: axis({}), y: { ...axis({ callback: short }), beginAtZero: true } } },
    });
  }

  function filtered() {
    const q = fold($("q").value), cat = $("fcat").value, month = $("month").value;
    return items.filter((t) => (!month || t.date.startsWith(month)) && (!cat || t.cat === cat) && (!q || fold(t.desc).includes(q)));
  }

  function renderTable() {
    const list = filtered();
    const cats = categories.map((c) => [c.id, c.name]);
    $("tx").innerHTML = list.length ? '<tr><th>Tarih</th><th>Açıklama</th><th class="num">Tutar</th><th>Kategori</th></tr>' + list.slice(0, shown).map((t) => {
      const i = items.indexOf(t);
      const opts = t.out < 0 ? [["gelir", "Gelir / iade"], ...cats] : cats;
      return `<tr><td>${trDate(t.date)}</td><td class="desc">${esc(t.desc)}${t.source && t.source !== "kural" ? ` <span class="tag">${t.source}</span>` : ""}</td>
        <td class="num">${t.out < 0 ? "+" : ""}${tl(Math.abs(t.out))}</td><td><select data-i="${i}" aria-label="${esc(t.desc)} için kategori">${options(opts, t.cat)}</select></td></tr>`;
    }).join("") : '<tr><td class="muted">Eşleşen işlem yok.</td></tr>';
    $("more").classList.toggle("hidden", list.length <= shown);
  }

  function summaryText() {
    const v = view();
    return [`Harcama özeti (${v.month ? monthName(v.month) : "tüm dönem"})`, `Toplam harcama: ${tl(v.total)}`, `Gelir / iade: ${tl(v.income)}`, "",
      "Kategoriler:", ...v.cats.map((c) => `- ${catName(c.id)}: ${tl(c.total)}`), "",
      "En çok harcanan yerler:", ...v.merchants.slice(0, 5).map((m) => `- ${m.name}: ${tl(m.total)}`), "",
      "Düzenli ödemeler:", ...(v.recurring.length ? v.recurring.map((r) => `- ${r.merchant}: ${tl(r.amount)} (${r.period.toLocaleLowerCase("tr")})`) : ["- bulunamadı"]),
      "", "Rakamlar tahminidir."].join("\n");
  }

  function exportCSV() {
    // Leading =, +, -, @ would be run as a formula by spreadsheet apps.
    const cell = (s) => '"' + String(s).replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""') + '"';
    const lines = ["Tarih;Açıklama;Tutar;Kategori", ...filtered().map((t) =>
      [trDate(t.date), cell(t.desc), (-t.out).toFixed(2).replace(".", ","), cell(catName(t.cat))].join(";"))];
    window.Lab.download("harcama-analizi.csv", "\uFEFF" + lines.join("\r\n"), "text/csv;charset=utf-8");
  }

  /* Rules editor */
  function renderRules() {
    $("rules").innerHTML = categories.filter((c) => c.id !== "diger").map((c) =>
      `<div><label for="rule-${esc(c.id)}">${esc(c.name)}</label><textarea id="rule-${esc(c.id)}" data-cat="${esc(c.id)}">${esc(c.keywords.join(", "))}</textarea></div>`).join("");
  }
  function collectRules() {
    document.querySelectorAll("#rules textarea").forEach((a) => {
      const c = categories.find((x) => x.id === a.dataset.cat);
      if (c) c.keywords = a.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    });
  }
  const rulesChanged = (msg) => { save("rules", categories); renderRules(); $("rulesMsg").textContent = msg; if (raw.length) render(); };

  /* Events */
  $("file").addEventListener("change", (e) => readFile(e.target.files[0]));
  ["dragover", "dragleave", "drop"].forEach((n) => $("drop").addEventListener(n, (e) => {
    e.preventDefault();
    $("drop").classList.toggle("over", n === "dragover");
    if (n === "drop") readFile(e.dataTransfer.files[0]);
  }));
  $("read").addEventListener("click", openMapping);
  $("sample").addEventListener("click", () => { $("paste").value = sampleCSV(); $("sign").value = "auto"; openMapping(); analyze(); $("step3").scrollIntoView({ behavior: "smooth" }); });
  $("sampleDl").addEventListener("click", () => window.Lab.download("ornek-ekstre.csv", "\uFEFF" + sampleCSV(), "text/csv;charset=utf-8"));
  $("delim").addEventListener("change", remap);
  $("headerRow").addEventListener("input", fillColumns);
  ["colDate", "colDesc", "colAmount", "colDir", "colDebit", "colCredit", "amountMode", "sign", "numFmt", "dateFmt"].forEach((id) => $(id).addEventListener("change", refreshPreview));
  $("analyze").addEventListener("click", () => { analyze(); $("step3").scrollIntoView({ behavior: "smooth" }); });
  $("remember").addEventListener("change", (e) => {
    if (!e.target.checked) drop("data");
    else if (raw.length) save("data", { text, map: readMapping(), delim: $("delim").value });
  });
  ["month", "exclude"].forEach((id) => $(id).addEventListener("change", () => { shown = 100; render(); }));
  ["q", "fcat"].forEach((id) => $(id).addEventListener("input", () => { shown = 100; renderTable(); }));
  $("more").addEventListener("click", () => { shown += 200; renderTable(); });
  $("tx").addEventListener("change", (e) => {
    const t = items[+e.target.dataset.i];
    if (!t) return;
    if (e.target.value === "gelir") delete manual[t.key]; else manual[t.key] = e.target.value;
    save("manual", manual);
    render();
  });
  $("copy").addEventListener("click", async (e) => {
    const b = e.currentTarget, ok = await window.Lab.copy(summaryText());
    b.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
    setTimeout(() => (b.textContent = "Özeti kopyala"), 1800);
  });
  $("csv").addEventListener("click", exportCSV);
  $("print").addEventListener("click", () => window.print());
  $("saveRules").addEventListener("click", () => { collectRules(); rulesChanged("Kurallar kaydedildi."); });
  $("resetRules").addEventListener("click", () => { categories = copyCats(DEFAULT_CATEGORIES); rulesChanged("Varsayılan kurallar yüklendi."); });
  $("addCat").addEventListener("click", () => {
    const name = $("newCat").value.trim();
    const id = fold(name).replace(/ /g, "-");
    if (!id || id === "gelir" || categories.some((c) => c.id === id || fold(c.name) === fold(name))) { $("rulesMsg").textContent = "Geçerli ve benzersiz bir ad yazın."; return; }
    collectRules();
    categories.splice(categories.length - 1, 0, { id, name, keywords: [] });
    $("newCat").value = "";
    rulesChanged(`“${name}” eklendi; anahtar kelimelerini yazıp kaydedin.`);
  });
  $("wipe").addEventListener("click", () => {
    if (!confirm("Kayıtlı ekstre, kurallar ve kategori seçimleri silinsin mi?")) return;
    ["data", "rules", "manual", "ai"].forEach(drop);
    location.reload();
  });

  renderRules();
  const stored = load("data", null);
  if (stored && stored.text) {
    $("remember").checked = true;
    $("paste").value = text = stored.text;
    $("delim").value = stored.delim;
    remap();
    const m = stored.map;
    $("headerRow").value = m.headerRow;
    fillColumns();
    [["colDate", m.date], ["colDesc", m.desc], ["colAmount", m.amount], ["colDir", m.dir], ["colDebit", m.debit], ["colCredit", m.credit], ["amountMode", m.mode], ["sign", m.sign], ["numFmt", m.numFmt], ["dateFmt", m.dateFmt]]
      .forEach(([id, val]) => ($(id).value = val));
    $("mapCard").classList.remove("hidden");
    analyze();
  }
})();
