import { cache } from "react";
import { toDateKey } from "@/lib/budget/calculations";
import { actorLabel } from "@/lib/budget/iso-date";
import { creatorSelect } from "@/lib/budget/month-selects";
import { summaryAsOf } from "@/lib/budget/period";
import { toNumber } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export type SavingsTotalRow = {
  id: string;
  title: string;
  amount: number;
  on: Date;
  year: number;
  month: number;
  by: string;
};

export type SavingsTotal = {
  /** Everything saved up to and including the viewed month. */
  total: number;
  broughtForward: number;
  thisMonth: number;
  rows: SavingsTotalRow[];
};

/** Cumulative savings through the viewed month (committed rows only). */
export const loadSavingsTotal = cache(async function loadSavingsTotal(
  workspaceId: string,
  year: number,
  month: number,
): Promise<SavingsTotal> {
  const entries = await prisma.savingsEntry.findMany({
    where: {
      budget: {
        workspaceId,
        OR: [{ year: { lt: year } }, { year, month: { lte: month } }],
      },
    },
    include: {
      createdBy: creatorSelect,
      budget: { select: { year: true, month: true } },
    },
    orderBy: [{ savedOn: "desc" }, { createdAt: "desc" }],
  });

  const asOf = summaryAsOf(year, month);
  const asOfKey = asOf ? toDateKey(asOf) : null;

  const rows = entries
    .filter((e) => !asOfKey || toDateKey(e.savedOn) <= asOfKey)
    .map((e) => ({
      id: e.id,
      title: e.title,
      amount: toNumber(e.amount),
      on: e.savedOn,
      year: e.budget.year,
      month: e.budget.month,
      by: actorLabel(e.createdBy),
    }));

  let broughtForward = 0;
  let thisMonth = 0;
  for (const row of rows) {
    if (row.year === year && row.month === month) thisMonth += row.amount;
    else broughtForward += row.amount;
  }

  return {
    total: broughtForward + thisMonth,
    broughtForward,
    thisMonth,
    rows,
  };
});
