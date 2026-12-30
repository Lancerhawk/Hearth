import assert from "node:assert/strict";
import { test } from "node:test";
import { computeSourceBalances, totalBalances } from "@/lib/funds/balances";
import {
  defaultSource,
  formAvailability,
  moveShortfall,
} from "@/lib/funds/split-state";
import { parseAllocations } from "@/lib/validators/funds";

const today = "2026-12-15";

test("moving a shortfall keeps what the first source has", () => {
  const out = moveShortfall(
    [{ source: "locker", amount: 3000 }],
    "locker",
    "bank",
    { locker: 200000, bank: 500000 },
  );
  assert.deepEqual(out, [
    { source: "locker", amount: 2000 },
    { source: "bank", amount: 1000 },
  ]);
});

test("editing an entry frees its own amount", () => {
  const own = [{ source: "a", date: today, cents: -4000 }];
  const all = [{ source: "a", date: today, cents: 10000 }, ...own];
  assert.equal(formAvailability(all, today, today, own).a, 10000);
  assert.equal(formAvailability(all, today, today).a, 6000);
});

test("default source is the richest", () => {
  assert.equal(defaultSource({ a: 1, b: 5 }, ["a", "b"]), "b");
});

test("source balances add up to the month total", () => {
  const rows = computeSourceBalances({
    sources: [
      { id: "a", name: "A", kind: "BANK", holder: null, isArchived: false },
    ],
    incomes: [
      { source: "a", cents: 10000 },
      { source: "", cents: 5000 },
    ],
    spends: [{ source: "a", cents: 2000 }],
    savings: [{ source: "", cents: 1000 }],
  });
  assert.equal(rows[0].left, 80);
  assert.deepEqual(totalBalances(rows), {
    received: 150,
    spent: 20,
    saved: 10,
    left: 120,
  });
});

test("allocation payloads are validated", () => {
  assert.equal(parseAllocations(null), undefined);
  assert.equal(parseAllocations("nope"), null);
  assert.equal(parseAllocations('[{"source":"a","amount":-1}]'), null);
  assert.deepEqual(parseAllocations('[{"source":"a","amount":5}]'), [
    { source: "a", amount: 5 },
  ]);
});
