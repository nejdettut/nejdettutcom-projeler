// Pure calculation logic (no DOM). Money is always an integer number of kuruş.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Settle = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var MAX_AMOUNT = 10000000000; // 100 million TL
  var EXACT_LIMIT = 16; // above this many open balances, plain greedy is used

  /** Parse Turkish or plain notation ("1.234,56", "1234.56", "1.500") into kuruş; NaN if invalid. */
  function parseAmount(text) {
    var s = String(text == null ? "" : text).replace(/[\s₺]|TL/gi, "");
    if (/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
    var kurus = Math.round(Number(s) * 100);
    return kurus <= MAX_AMOUNT ? kurus : NaN;
  }

  /** Divide `amount` proportionally to weights (largest remainder), so shares always add up exactly. */
  function splitByWeight(amount, ids, weights) {
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    if (!ids.length || !(total > 0)) return {};
    var rows = ids.map(function (id, i) {
      var raw = (amount * weights[i]) / total, base = Math.floor(raw + 1e-7);
      return { id: id, base: base, rest: raw - base, i: i };
    });
    var left = amount - rows.reduce(function (a, r) { return a + r.base; }, 0);
    rows.slice().sort(function (a, b) { return Math.abs(b.rest - a.rest) > 1e-7 ? b.rest - a.rest : a.i - b.i; })
      .slice(0, left).forEach(function (r) { r.base += 1; });
    var out = {};
    rows.forEach(function (r) { out[r.id] = r.base; });
    return out;
  }

  /** How much of one expense each participant owes. */
  function sharesOf(expense) {
    var ids = Object.keys(expense.parts);
    if (expense.mode === "exact") {
      var out = {};
      ids.forEach(function (id) { out[id] = expense.parts[id]; });
      return out;
    }
    return splitByWeight(expense.amount, ids, ids.map(function (id) { return expense.mode === "shares" ? expense.parts[id] : 1; }));
  }

  /** Per member: paid, owed, and net (positive = should receive money). */
  function balances(members, expenses) {
    var map = Object.create(null);
    members.forEach(function (m) { map[m.id] = { id: m.id, paid: 0, owed: 0, net: 0 }; });
    expenses.forEach(function (e) {
      map[e.payer].paid += e.amount;
      var shares = sharesOf(e);
      Object.keys(shares).forEach(function (id) { map[id].owed += shares[id]; });
    });
    return members.map(function (m) { var b = map[m.id]; b.net = b.paid - b.owed; return b; });
  }

  /** Largest debtor pays largest creditor until everything is zero (at most n-1 transfers). */
  function greedy(list) {
    var debtors = [], creditors = [], out = [];
    list.forEach(function (b) {
      if (b.net < 0) debtors.push({ id: b.id, v: -b.net });
      if (b.net > 0) creditors.push({ id: b.id, v: b.net });
    });
    function bySize(a, b) { return b.v - a.v; }
    while (debtors.length && creditors.length) {
      debtors.sort(bySize); creditors.sort(bySize);
      var d = debtors[0], c = creditors[0], pay = Math.min(d.v, c.v);
      out.push({ from: d.id, to: c.id, amount: pay });
      d.v -= pay; c.v -= pay;
      if (!d.v) debtors.shift();
      if (!c.v) creditors.shift();
    }
    return out;
  }

  /**
   * Fewest transfers. Every independent zero-sum subgroup saves one transfer, so find the
   * largest number of such subgroups (bitmask DP) and run greedy inside each one.
   */
  function settle(list) {
    var open = list.filter(function (b) { return b.net !== 0; });
    var n = open.length;
    if (n < 4 || n > EXACT_LIMIT) return greedy(open);
    var size = 1 << n, sum = new Array(size), best = new Int8Array(size), mask, i;
    sum[0] = 0;
    for (mask = 1; mask < size; mask++) {
      var low = mask & -mask;
      sum[mask] = sum[mask ^ low] + open[31 - Math.clz32(low)].net;
      var top = 0;
      for (i = 0; i < n; i++) if (mask & (1 << i)) top = Math.max(top, best[mask ^ (1 << i)]);
      best[mask] = top + (sum[mask] === 0 ? 1 : 0);
    }
    // Walk back from the full set; each time a zero-sum mask is passed, one subgroup closes.
    var out = [], group = [];
    mask = size - 1;
    while (mask) {
      var need = best[mask] - (sum[mask] === 0 ? 1 : 0);
      for (i = 0; i < n; i++) if (mask & (1 << i) && best[mask ^ (1 << i)] === need) break;
      group.push(open[i]);
      mask ^= 1 << i;
      if (sum[mask] === 0) { out = out.concat(greedy(group)); group = []; }
    }
    return out;
  }

  /** Turkish dative suffix for a proper name: Ayşe → Ayşe'ye, Can → Can'a. */
  function dative(name) {
    var lower = String(name).trim().toLocaleLowerCase("tr-TR");
    var vowels = lower.match(/[aeıioöuüâîû]/g);
    var back = vowels ? /[aıouâû]/.test(vowels[vowels.length - 1]) : false;
    var buffer = /[aeıioöuüâîû]$/.test(lower) ? "y" : "";
    return String(name).trim() + "’" + buffer + (back ? "a" : "e");
  }

  return { MAX_AMOUNT: MAX_AMOUNT, parseAmount: parseAmount, splitByWeight: splitByWeight, sharesOf: sharesOf, balances: balances, greedy: greedy, settle: settle, dative: dative };
});
