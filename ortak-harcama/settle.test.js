// Run: node settle.test.js
"use strict";
const assert = require("node:assert/strict");
const S = require("./settle.js");

let count = 0;
function test(name, fn) { fn(); count++; console.log("✓ " + name); }
const sum = (a) => a.reduce((x, y) => x + y, 0);
const bal = (nets) => nets.map((net, i) => ({ id: "p" + i, net }));
function assertSettles(list, transfers) {
  const left = Object.fromEntries(list.map((b) => [b.id, b.net]));
  for (const t of transfers) {
    assert.ok(Number.isInteger(t.amount) && t.amount > 0);
    assert.notEqual(t.from, t.to);
    left[t.from] += t.amount;
    left[t.to] -= t.amount;
  }
  assert.ok(Object.values(left).every((v) => v === 0), "balances are not zero");
}
// Independent brute force for the minimum transfer count.
function brute(nets) {
  const v = nets.filter((x) => x !== 0);
  function go(i) {
    while (i < v.length && v[i] === 0) i++;
    if (i === v.length) return 0;
    let best = Infinity;
    for (let j = i + 1; j < v.length; j++) {
      if (v[i] * v[j] < 0) {
        const old = v[j];
        v[j] += v[i];
        best = Math.min(best, 1 + go(i + 1));
        v[j] = old;
      }
    }
    return best;
  }
  return go(0);
}

test("amount parsing (Turkish and plain)", () => {
  assert.equal(S.parseAmount("1.234,56"), 123456);
  assert.equal(S.parseAmount("1234.56"), 123456);
  assert.equal(S.parseAmount("1.500"), 150000);
  assert.equal(S.parseAmount("12,5"), 1250);
  assert.equal(S.parseAmount("₺ 250 TL"), 25000);
  for (const bad of ["", "abc", "-5", "1,2,3", "1e5", "12,345", "999999999999"]) assert.ok(Number.isNaN(S.parseAmount(bad)), bad);
});

test("equal split never loses a kuruş", () => {
  assert.deepEqual(S.sharesOf({ amount: 10000, mode: "equal", parts: { a: 1, b: 1, c: 1 } }), { a: 3334, b: 3333, c: 3333 });
});

test("split by shares and exact amounts", () => {
  assert.deepEqual(S.sharesOf({ amount: 10000, mode: "shares", parts: { a: 2, b: 1, c: 1 } }), { a: 5000, b: 2500, c: 2500 });
  assert.deepEqual(S.sharesOf({ amount: 900, mode: "exact", parts: { a: 400, b: 500 } }), { a: 400, b: 500 });
});

test("balances add up to zero", () => {
  const members = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const list = S.balances(members, [
    { payer: "a", amount: 30000, mode: "equal", parts: { a: 1, b: 1, c: 1 } },
    { payer: "b", amount: 6000, mode: "exact", parts: { c: 6000 } },
  ]);
  assert.deepEqual(list.map((b) => b.net), [20000, -4000, -16000]);
  const transfers = S.settle(list);
  assert.deepEqual(transfers, [{ from: "c", to: "a", amount: 16000 }, { from: "b", to: "a", amount: 4000 }]);
});

test("nothing to settle", () => {
  assert.deepEqual(S.settle(bal([0, 0, 0])), []);
  assert.deepEqual(S.settle([]), []);
});

test("finds fewer transfers than plain greedy", () => {
  const list = bal([300, -400, 300, 400, -600]);
  const best = S.settle(list);
  assertSettles(list, best);
  assert.equal(best.length, brute(list.map((b) => b.net)));
  assert.ok(best.length < S.greedy(list).length);
});

test("random groups match brute force", () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 2000; run++) {
    const nets = Array.from({ length: 1 + rnd(7) }, () => rnd(11) - 5);
    nets.push(-sum(nets));
    const list = bal(nets), out = S.settle(list);
    assertSettles(list, out);
    assert.equal(out.length, brute(nets), JSON.stringify(nets));
  }
});

test("large groups still settle quickly", () => {
  for (const n of [16, 40]) {
    const nets = Array.from({ length: n - 1 }, (_, i) => ((i * 7919) % 201) - 100);
    nets.push(-sum(nets));
    const list = bal(nets), started = Date.now(), out = S.settle(list);
    assertSettles(list, out);
    assert.ok(out.length <= n - 1);
    assert.ok(Date.now() - started < 2000);
  }
});

test("Turkish dative suffix", () => {
  const cases = { "Ayşe": "Ayşe’ye", "Ali": "Ali’ye", "Can": "Can’a", "Burcu": "Burcu’ya", "Mehmet": "Mehmet’e", "Işıl": "Işıl’a", "İNCİ": "İNCİ’ye", "Gül": "Gül’e" };
  for (const [name, expected] of Object.entries(cases)) assert.equal(S.dative(name), expected);
});

console.log(count + " test geçti.");
