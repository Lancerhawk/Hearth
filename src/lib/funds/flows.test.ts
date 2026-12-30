import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateBudgetSummary } from "@/lib/budget/calculations";
import { buildCounterBreakdowns } from "@/lib/budget/counter-breakdowns";
import { mapCounterBreakdownInput } from "@/lib/budget/map-counter-input";
import { computeSourceBalances, totalBalances } from "@/lib/funds/balances";
import { withSourceBreakdown } from "@/lib/funds/source-breakdown";
import { buildStatementRows } from "@/lib/statements/build-rows";

const on = new Date(2026, 11, 10, 12);
const savings = [
  { id: "d", title: "FD", amount: 300, savedOn: on, flow: "DEPOSIT" as const },
  {
    id: "w",
    title: "Out",
    amount: 100,
    savedOn: on,
    flow: "WITHDRAWAL" as const,
  },
  { id: "o", title: "Old", amount: 900, savedOn: on, flow: "OPENING" as const },
];

test("summary counts deposits out, withdrawals in, and ignores openings", () => {
  const s = calculateBudgetSummary({
    incomes: [{ amount: 1000, on }],
    expenses: [],
    charges: [],
    bills: [],
    savings: savings.map((r) => ({ ...r, on })),
  });
  assert.equal(s.totalIncome, 1100);
  assert.equal(s.totalSavings, 300);
  assert.equal(s.remaining, 800);
});

test("counter drawers agree with the summary", () => {
  const b = buildCounterBreakdowns(
    mapCounterBreakdownInput({
      moneyInLabel: "Funds",
      asOf: null,
      incomes: [{ id: "i", title: "Pay", amount: 1000, earnedOn: on }],
      expenses: [],
      charges: [],
      savings,
      billInstances: [],
    }),
  );
  assert.equal(b.remaining.total, 800);
  const out = withSourceBreakdown(
    b,
    [],
    [],
    [],
    savings.map((s) => ({ ...s, allocations: [] })),
    [
      {
        id: "w",
        title: "Out",
        amount: -100,
        on,
        flow: "WITHDRAWAL",
        type: "GOLD",
        account: "a",
        accountName: "A",
        accountKind: "BANK",
        year: 2026,
        month: 12,
        by: "me",
      },
    ],
  );
  assert.equal(out.savings.groups?.[0].rows[0].sign, -1);
  assert.equal(out.funds.rows.find((r) => r.id === "w")?.flow, "WITHDRAWAL");
});

test("transfers shift money without changing totals", () => {
  const acc = (id: string) => ({
    id,
    name: id,
    kind: "BANK" as const,
    holder: null,
    isArchived: false,
  });
  const rows = computeSourceBalances({
    sources: [acc("a"), acc("b")],
    incomes: [{ source: "a", cents: 10000 }],
    spends: [],
    savings: [],
    transfers: [
      { source: "a", cents: -4000 },
      { source: "b", cents: 4000 },
    ],
  });
  assert.deepEqual(
    rows.map((r) => r.left),
    [60, 40],
  );
  assert.equal(totalBalances(rows).received, 100);
});

test("statements show where savings went", () => {
  const [row] = buildStatementRows({
    savings: [
      {
        ...savings[1],
        createdAt: on,
        savingsType: "FIXED_DEPOSIT",
        savedIn: { name: "HDFC" },
      },
    ],
  });
  assert.equal(row.sign, 1);
  assert.equal(row.category, "Savings withdrawal · Fixed deposit · HDFC");
});
