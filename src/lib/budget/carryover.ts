import { CARRYOVER_NOTE_PREFIX } from "@/lib/budget/carryover-key";
import { ensureMonthlyBudget, monthName } from "@/lib/budget/period";
import {
  fromCents,
  monthKey,
  openingBalances,
  sourceKey,
  sumBalances,
  toCents,
  type Balances,
} from "@/lib/funds/ledger";
import { loadLedger, type Db } from "@/lib/funds/load-ledger";
import { withLedgerLock } from "@/lib/funds/lock";
import { toNumber } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export { CARRYOVER_NOTE_PREFIX, isCarryover } from "@/lib/budget/carryover-key";

export function previousPeriod(year: number, month: number) {
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

export function carryoverNoteKey(year: number, month: number) {
  return `${CARRYOVER_NOTE_PREFIX}${year}-${String(month).padStart(2, "0")}`;
}

function findCarryoverRows(db: Db, budgetId: string) {
  return db.incomeEntry.findMany({
    where: { budgetId, note: { startsWith: CARRYOVER_NOTE_PREFIX } },
    select: { id: true, amount: true, fundSourceId: true },
  });
}

function isSettled(
  rows: Array<{
    amount: Parameters<typeof toNumber>[0];
    fundSourceId: string | null;
  }>,
  want: Balances,
) {
  if (rows.length !== Object.keys(want).length) return false;
  const seen = new Set<string>();
  for (const row of rows) {
    const key = sourceKey(row.fundSourceId);
    if (seen.has(key)) return false;
    seen.add(key);
    if (want[key] !== toCents(toNumber(row.amount))) return false;
  }
  return true;
}

/**
 * Keep one brought-forward row per fund source equal to that source's
 * leftover from all earlier months.
 */
export async function syncCarryoverFunds(
  workspaceId: string,
  year: number,
  month: number,
) {
  const prev = previousPeriod(year, month);
  const key = monthKey(year, month);
  const budget = await ensureMonthlyBudget(workspaceId, year, month);

  const [ledger, rows] = await Promise.all([
    loadLedger(workspaceId),
    findCarryoverRows(prisma, budget.id),
  ]);
  const want = openingBalances(ledger, key);
  const result = { amount: fromCents(sumBalances(want)), fromMonth: prev };
  if (isSettled(rows, want)) return result;

  await withLedgerLock(workspaceId, async (db) => {
    const fresh = openingBalances(await loadLedger(workspaceId, db), key);
    const current = await findCarryoverRows(db, budget.id);
    if (isSettled(current, fresh)) return;

    const member = await db.workspaceMembership.findFirst({
      where: { workspaceId },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: { userId: true },
    });
    if (!member) return;

    await db.incomeEntry.deleteMany({
      where: { id: { in: current.map((r) => r.id) } },
    });
    await db.incomeEntry.createMany({
      data: Object.entries(fresh).map(([source, cents]) => ({
        title: `Brought forward · ${monthName(prev.year, prev.month)}`,
        amount: fromCents(cents),
        earnedOn: new Date(Date.UTC(year, month - 1, 1, 12, 0, 0)),
        note: carryoverNoteKey(prev.year, prev.month),
        budgetId: budget.id,
        createdById: member.userId,
        fundSourceId: source || null,
      })),
    });
  });

  return result;
}
