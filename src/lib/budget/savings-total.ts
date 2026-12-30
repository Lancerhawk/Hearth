import { cache } from "react";
import { toDateKey } from "@/lib/budget/calculations";
import { actorLabel } from "@/lib/budget/iso-date";
import { creatorSelect } from "@/lib/budget/month-selects";
import { summaryAsOf } from "@/lib/budget/period";
import { savingsDelta } from "@/lib/funds/flows";
import { summarizeHoldings, type Holding } from "@/lib/funds/holdings";
import { fromCents, sourceKey, toCents } from "@/lib/funds/ledger";
import type { FundSourceKind, SavingsFlow, SavingsType } from "@/types/prisma";
import { prisma } from "@/lib/prisma";

export type SavingsTotalRow = {
  id: string;
  title: string;
  /** Signed: negative for withdrawals. */
  amount: number;
  on: Date;
  flow: SavingsFlow;
  type: SavingsType;
  account: string;
  accountName: string;
  accountKind: FundSourceKind | null;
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
  holdings: Array<
    Holding & { accountName: string; accountKind: FundSourceKind | null }
  >;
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
      savedIn: { select: { name: true, kind: true } },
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
      amount: savingsDelta(e),
      on: e.savedOn,
      flow: e.flow,
      type: e.savingsType,
      account: sourceKey(e.savedInId),
      accountName: e.savedIn?.name ?? "",
      accountKind: e.savedIn?.kind ?? null,
      year: e.budget.year,
      month: e.budget.month,
      by: actorLabel(e.createdBy),
    }));

  let broughtForward = 0;
  let thisMonth = 0;
  for (const row of rows) {
    if (row.year === year && row.month === month) {
      thisMonth += toCents(row.amount);
    } else broughtForward += toCents(row.amount);
  }

  const names = new Map(rows.map((r) => [r.account, r]));
  return {
    total: fromCents(broughtForward + thisMonth),
    broughtForward: fromCents(broughtForward),
    thisMonth: fromCents(thisMonth),
    rows,
    holdings: summarizeHoldings(rows).map((h) => ({
      ...h,
      accountName: names.get(h.account)?.accountName ?? "",
      accountKind: names.get(h.account)?.accountKind ?? null,
    })),
  };
});
