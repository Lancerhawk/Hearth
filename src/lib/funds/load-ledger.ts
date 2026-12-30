import { savingsDelta } from "@/lib/funds/flows";
import { holdingKey } from "@/lib/funds/holdings";
import { isCarryover } from "@/lib/budget/carryover-key";
import { toDateKey } from "@/lib/budget/calculations";
import {
  billDate,
  lastDayOf,
  monthKey,
  monthOf,
  sourceKey,
  toCents,
  type Movement,
} from "@/lib/funds/ledger";
import { toNumber, type MoneyInput } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export type Db = Omit<
  typeof prisma,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends"
>;

export type LedgerMovement = Movement & {
  /** Id of the entry or bill instance behind this movement. */
  ref: string;
};

type AllocRow = { amount: MoneyInput; fundSourceId: string | null };

/** Slices of an outflow; rows without allocations draw from unassigned. */
export function outflowSlices(amount: MoneyInput, allocations: AllocRow[]) {
  if (allocations.length === 0) {
    return [{ source: sourceKey(null), cents: toCents(toNumber(amount)) }];
  }
  return allocations.map((a) => ({
    source: sourceKey(a.fundSourceId),
    cents: toCents(toNumber(a.amount)),
  }));
}

/** Keep legacy rows inside the month they are filed under. */
export function filedDate(date: Date, year: number, month: number) {
  const key = toDateKey(date);
  const filed = monthKey(year, month);
  if (monthOf(key) === filed) return key;
  return monthOf(key) < filed ? `${filed}-01` : lastDayOf(filed);
}

const budgetSelect = { select: { year: true, month: true } } as const;
const allocSelect = { select: { amount: true, fundSourceId: true } } as const;

/** Every real movement in the workspace. Carryover rows are derived, so skipped. */
export async function loadLedger(
  workspaceId: string,
  db: Db = prisma,
  today = toDateKey(new Date()),
): Promise<LedgerMovement[]> {
  const where = { budget: { workspaceId } };
  const [incomes, expenses, savings, charges, bills, transfers] =
    await Promise.all([
      db.incomeEntry.findMany({
        where,
        select: {
          id: true,
          amount: true,
          earnedOn: true,
          note: true,
          fundSourceId: true,
          budget: budgetSelect,
        },
      }),
      db.expenseEntry.findMany({
        where,
        select: {
          id: true,
          amount: true,
          spentOn: true,
          allocations: allocSelect,
          budget: budgetSelect,
        },
      }),
      db.savingsEntry.findMany({
        where,
        select: {
          id: true,
          amount: true,
          savedOn: true,
          flow: true,
          allocations: allocSelect,
          budget: budgetSelect,
        },
      }),
      db.chargeEntry.findMany({
        where,
        select: {
          id: true,
          amount: true,
          chargedOn: true,
          allocations: allocSelect,
          budget: budgetSelect,
        },
      }),
      db.billInstance.findMany({
        where: { ...where, status: "PAID" },
        select: {
          id: true,
          amount: true,
          dueDate: true,
          allocations: allocSelect,
          budget: budgetSelect,
        },
      }),
      db.accountTransfer.findMany({
        where,
        select: {
          id: true,
          amount: true,
          movedOn: true,
          fromId: true,
          toId: true,
          budget: budgetSelect,
        },
      }),
    ]);

  const out: LedgerMovement[] = [];
  for (const i of incomes) {
    if (isCarryover(i.note)) continue;
    out.push({
      ref: i.id,
      source: sourceKey(i.fundSourceId),
      date: filedDate(i.earnedOn, i.budget.year, i.budget.month),
      cents: toCents(toNumber(i.amount)),
    });
  }

  const push = (
    row: {
      id: string;
      amount: MoneyInput;
      allocations: AllocRow[];
    },
    date: string,
  ) => {
    for (const s of outflowSlices(row.amount, row.allocations)) {
      out.push({ ref: row.id, source: s.source, date, cents: -s.cents });
    }
  };
  for (const e of expenses) {
    push(e, filedDate(e.spentOn, e.budget.year, e.budget.month));
  }
  for (const s of savings) {
    const date = filedDate(s.savedOn, s.budget.year, s.budget.month);
    if (s.flow === "DEPOSIT") push(s, date);
    if (s.flow === "WITHDRAWAL") {
      for (const slice of outflowSlices(s.amount, s.allocations)) {
        out.push({ ref: s.id, source: slice.source, date, cents: slice.cents });
      }
    }
  }
  for (const tr of transfers) {
    const date = filedDate(tr.movedOn, tr.budget.year, tr.budget.month);
    const cents = toCents(toNumber(tr.amount));
    out.push({ ref: tr.id, source: sourceKey(tr.fromId), date, cents: -cents });
    out.push({ ref: tr.id, source: sourceKey(tr.toId), date, cents });
  }
  for (const c of charges) {
    push(c, filedDate(c.chargedOn, c.budget.year, c.budget.month));
  }
  for (const b of bills) {
    push(
      b,
      billDate(filedDate(b.dueDate, b.budget.year, b.budget.month), today),
    );
  }
  return out;
}

/** Movements of each savings holding (account + type). */
export async function loadHoldingsLedger(
  workspaceId: string,
  db: Db = prisma,
): Promise<LedgerMovement[]> {
  const rows = await db.savingsEntry.findMany({
    where: { budget: { workspaceId } },
    select: {
      id: true,
      amount: true,
      savedOn: true,
      flow: true,
      savedInId: true,
      savingsType: true,
      budget: budgetSelect,
    },
  });
  return rows.map((r) => ({
    ref: r.id,
    source: holdingKey(r.savedInId, r.savingsType),
    date: filedDate(r.savedOn, r.budget.year, r.budget.month),
    cents: toCents(savingsDelta(r)),
  }));
}
