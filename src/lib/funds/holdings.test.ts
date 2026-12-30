import assert from "node:assert/strict";
import { test } from "node:test";
import { savingsDelta, splitSavingsFlows } from "@/lib/funds/flows";
import {
  findHoldingShortfall,
  holdingKey,
  parseHoldingKey,
  summarizeHoldings,
  withdrawableAt,
} from "@/lib/funds/holdings";
import { impliedSavingsType } from "@/lib/funds/kinds";

const today = "2026-12-15";
const fd = holdingKey("hdfc", "FIXED_DEPOSIT");

test("holding keys round-trip", () => {
  assert.deepEqual(parseHoldingKey(fd), {
    account: "hdfc",
    type: "FIXED_DEPOSIT",
  });
  assert.equal(parseHoldingKey(holdingKey(null, "GOLD")).account, "");
});

test("holdings accumulate across months", () => {
  const mv = [
    { source: fd, date: "2026-09-01", cents: 5000 },
    { source: fd, date: "2026-11-01", cents: 3000 },
    { source: fd, date: "2026-12-01", cents: -2000 },
  ];
  assert.equal(withdrawableAt(mv, today, today)[fd], 6000);
  assert.equal(withdrawableAt(mv, "2026-09-10", today)[fd], 5000);
  assert.equal(withdrawableAt(mv, "2026-08-10", today)[fd], undefined);
});

test("removing a deposit that was later withdrawn is rejected", () => {
  const dep = { source: fd, date: "2026-10-01", cents: 5000 };
  const wd = { source: fd, date: "2026-12-01", cents: -4000 };
  const hit = findHoldingShortfall([dep, wd], [wd], today);
  assert.equal(hit?.missing, 4000);
  assert.equal(findHoldingShortfall([dep, wd], [dep], today), null);
});

test("flows move savings and funds in the right direction", () => {
  assert.equal(savingsDelta({ amount: 10, flow: "WITHDRAWAL" }), -10);
  assert.equal(savingsDelta({ amount: 10, flow: "OPENING" }), 10);
  const s = splitSavingsFlows([
    { amount: 1, flow: "DEPOSIT" as const },
    { amount: 2, flow: "WITHDRAWAL" as const },
    { amount: 3, flow: "OPENING" as const },
  ]);
  assert.equal(s.deposits.length, 1);
  assert.equal(s.withdrawals.length, 1);
});

test("holdings summary nets and sorts", () => {
  const out = summarizeHoldings([
    { account: "a", type: "GOLD", amount: 100 },
    { account: "a", type: "GOLD", amount: -100 },
    { account: "b", type: "STOCKS", amount: 50 },
    { account: "a", type: "REGULAR", amount: 80 },
  ]);
  assert.deepEqual(
    out.map((h) => h.amount),
    [80, 50],
  );
  assert.equal(impliedSavingsType("STOCKS"), "STOCKS");
  assert.equal(impliedSavingsType("BANK"), null);
});

test("holdings group with shares", async () => {
  const { groupHoldings } = await import("@/lib/funds/holdings");
  const g = groupHoldings(
    [
      { account: "a", type: "GOLD", amount: 25 },
      { account: "b", type: "GOLD", amount: 25 },
      { account: "b", type: "STOCKS", amount: 50 },
    ],
    (h) => h.account,
  );
  assert.deepEqual(
    g.map((x) => [x.key, x.share]),
    [
      ["b", 75],
      ["a", 25],
    ],
  );
});
