import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateBudgetSummary } from "@/lib/budget/calculations";
import {
  checkAllocations,
  coverShortfall,
  normalizeAllocations,
} from "@/lib/funds/allocation";
import {
  availableAt,
  billDate,
  carryForward,
  findShortfall,
  openingBalances,
  type Movement,
} from "@/lib/funds/ledger";

const today = "2026-12-15";
const mv = (source: string, date: string, rupees: number): Movement => ({
  source,
  date,
  cents: rupees * 100,
});

test("savings reduce remaining but are not spent", () => {
  const on = new Date(2026, 11, 1);
  const s = calculateBudgetSummary({
    incomes: [{ amount: 100000, on }],
    expenses: [{ amount: 20000, on }],
    charges: [],
    savings: [{ amount: 30000, on }],
    bills: [],
  });
  assert.equal(s.totalSpent, 20000);
  assert.equal(s.totalSavings, 30000);
  assert.equal(s.remaining, 50000);
});

test("available is what is left after expenses", () => {
  const ledger = [
    mv("bank", "2026-12-01", 100000),
    mv("bank", "2026-12-05", -20000),
  ];
  assert.equal(availableAt(ledger, today, today).bank, 80000 * 100);
  assert.equal(
    findShortfall(ledger, [...ledger, mv("bank", today, -80000)], today, today),
    null,
  );
  const hit = findShortfall(
    ledger,
    [...ledger, mv("bank", today, -80001)],
    today,
    today,
  );
  assert.equal(hit?.missing, 100);
  assert.equal(hit?.available, 80000 * 100);
});

test("backdated entries in this month use today's balance", () => {
  const ledger = [mv("bank", "2026-12-10", 500)];
  assert.equal(availableAt(ledger, "2026-12-02", today).bank, 50000);
});

test("each source carries forward on its own, across gaps", () => {
  const ledger = [
    mv("bank", "2026-09-01", 1000),
    mv("cash", "2026-09-01", 400),
    mv("cash", "2026-09-20", -100),
  ];
  assert.deepEqual(openingBalances(ledger, "2026-12"), {
    bank: 100000,
    cash: 30000,
  });
});

test("legacy overdraft is netted so totals stay honest", () => {
  assert.deepEqual(carryForward({ "": -300, bank: 1000 }), { bank: 700 });
  assert.deepEqual(carryForward({ "": -300 }), {});
});

test("scheduled funds only count from their date", () => {
  const ledger = [mv("bank", "2026-12-20", 1000)];
  assert.equal(availableAt(ledger, today, today).bank ?? 0, 0);
  assert.equal(availableAt(ledger, "2026-12-20", today).bank, 100000);
});

test("scheduled spending reserves money", () => {
  const ledger = [
    mv("bank", "2026-12-01", 1000),
    mv("bank", "2027-01-05", -600),
  ];
  assert.equal(availableAt(ledger, today, today).bank, 40000);
});

test("removing funds already spent next month is blocked", () => {
  const income = mv("bank", "2026-11-01", 1000);
  const spend = mv("bank", "2026-12-03", -800);
  const hit = findShortfall([income, spend], [spend], "2026-11-01", today);
  assert.equal(hit?.missing, 80000);
});

test("legacy negatives do not block unrelated or neutral edits", () => {
  const ledger = [mv("", "2026-12-01", -500), mv("bank", "2026-12-01", 100)];
  assert.equal(findShortfall(ledger, ledger, today, today), null);
  assert.equal(
    findShortfall(ledger, [...ledger, mv("bank", today, -100)], today, today),
    null,
  );
});

test("paid bills count immediately in the current month", () => {
  assert.equal(billDate("2026-12-28", today), "2026-12-01");
  assert.equal(billDate("2027-01-10", today), "2027-01-10");
});

test("shortfall in one source is covered from another", () => {
  const available = { locker: 200000, bank: 500000 };
  const rows = [{ source: "locker", amount: 3000 }];
  assert.deepEqual(checkAllocations(300000, rows, available), {
    kind: "short",
    source: "locker",
    missingCents: 100000,
    haveCents: 200000,
  });
  const split = coverShortfall(300000, rows, available);
  assert.deepEqual(split, [
    { source: "locker", amount: 2000 },
    { source: "bank", amount: 1000 },
  ]);
  assert.equal(checkAllocations(300000, split, available), null);
});

test("split totals must match and duplicates merge", () => {
  assert.deepEqual(
    normalizeAllocations([
      { source: "a", amount: 0.1 },
      { source: "a", amount: 0.2 },
    ]),
    [{ source: "a", amount: 0.3 }],
  );
  assert.deepEqual(
    checkAllocations(1000, [{ source: "a", amount: 4 }], { a: 5000 }),
    { kind: "mismatch", diffCents: 600 },
  );
});
