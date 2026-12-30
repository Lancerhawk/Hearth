import { cache } from "react";
import { toDateKey } from "@/lib/budget/calculations";
import { summaryAsOf } from "@/lib/budget/period";
import {
  computeSourceBalances,
  type FundSourceInfo,
} from "@/lib/funds/balances";
import {
  compactMovements,
  sourceKey,
  toCents,
  type Movement,
} from "@/lib/funds/ledger";
import { splitSavingsFlows } from "@/lib/funds/flows";
import {
  loadHoldingsLedger,
  loadLedger,
  outflowSlices,
  type LedgerMovement,
} from "@/lib/funds/load-ledger";
import { toNumber, type MoneyInput } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export const listFundSources = cache(async function listFundSources(
  workspaceId: string,
): Promise<FundSourceInfo[]> {
  return prisma.fundSource.findMany({
    where: { workspaceId },
    select: {
      id: true,
      name: true,
      kind: true,
      holder: true,
      isArchived: true,
      savingsOnly: true,
    },
    orderBy: [{ isArchived: "asc" }, { createdAt: "asc" }],
  });
});

const alloc = { select: { amount: true, fundSourceId: true } } as const;

/** Per-source balances for a month, using the same cutoff as the summary. */
export async function loadSourceBalances(
  workspaceId: string,
  budgetId: string,
  year: number,
  month: number,
  includeEmpty = false,
) {
  const where = { budgetId };
  const [sources, incomes, expenses, charges, savings, bills, transfers] =
    await Promise.all([
      listFundSources(workspaceId),
      prisma.incomeEntry.findMany({
        where,
        select: { amount: true, earnedOn: true, fundSourceId: true },
      }),
      prisma.expenseEntry.findMany({
        where,
        select: { amount: true, spentOn: true, allocations: alloc },
      }),
      prisma.chargeEntry.findMany({
        where,
        select: { amount: true, chargedOn: true, allocations: alloc },
      }),
      prisma.savingsEntry.findMany({
        where,
        select: { amount: true, savedOn: true, flow: true, allocations: alloc },
      }),
      prisma.billInstance.findMany({
        where: { budgetId, status: "PAID" },
        select: { amount: true, allocations: alloc },
      }),
      prisma.accountTransfer.findMany({
        where,
        select: { amount: true, movedOn: true, fromId: true, toId: true },
      }),
    ]);

  const asOf = summaryAsOf(year, month);
  const cutoff = asOf ? toDateKey(asOf) : null;
  const counted = (d: Date) => !cutoff || toDateKey(d) <= cutoff;
  const slices = (
    rows: Array<{
      amount: MoneyInput;
      allocations: Array<{ amount: MoneyInput; fundSourceId: string | null }>;
    }>,
  ) => rows.flatMap((r) => outflowSlices(r.amount, r.allocations));

  const flows = splitSavingsFlows(savings.filter((s) => counted(s.savedOn)));

  return computeSourceBalances({
    sources,
    includeEmpty,
    incomes: [
      ...incomes
        .filter((i) => counted(i.earnedOn))
        .map((i) => ({
          source: sourceKey(i.fundSourceId),
          cents: toCents(toNumber(i.amount)),
        })),
      ...slices(flows.withdrawals),
    ],
    transfers: transfers
      .filter((t) => counted(t.movedOn))
      .flatMap((t) => {
        const cents = toCents(toNumber(t.amount));
        return [
          { source: sourceKey(t.fromId), cents: -cents },
          { source: sourceKey(t.toId), cents },
        ];
      }),
    spends: [
      ...slices(expenses.filter((e) => counted(e.spentOn))),
      ...slices(charges.filter((c) => counted(c.chargedOn))),
      ...slices(bills),
    ],
    savings: slices(flows.deposits),
  });
}

/** Serializable ledger handed to forms for live availability. */
export type FundsContext = {
  currency: string;
  today: string;
  sources: FundSourceInfo[];
  movements: Movement[];
  /** Movements of entries on this page, so edits can exclude themselves. */
  byRef: Record<string, Movement[]>;
  /** Savings holdings ledger, loaded only on the savings page. */
  holdings?: { movements: Movement[]; byRef: Record<string, Movement[]> };
};

function pack(ledger: LedgerMovement[], refs: string[]) {
  const wanted = new Set(refs);
  const byRef: Record<string, Movement[]> = {};
  for (const { ref, ...mv } of ledger) {
    if (wanted.has(ref)) (byRef[ref] ??= []).push(mv);
  }
  return {
    movements: compactMovements(
      ledger.map(({ source, date, cents }) => ({ source, date, cents })),
    ),
    byRef,
  };
}

export async function loadFundsContext(
  workspace: { id: string; currency: string },
  refs: string[] = [],
  opts: { holdings?: boolean } = {},
): Promise<FundsContext> {
  const today = toDateKey(new Date());
  const [sources, ledger, holdings] = await Promise.all([
    listFundSources(workspace.id),
    loadLedger(workspace.id, prisma, today),
    opts.holdings ? loadHoldingsLedger(workspace.id) : null,
  ]);
  return {
    currency: workspace.currency,
    today,
    sources,
    ...pack(ledger, refs),
    ...(holdings ? { holdings: pack(holdings, refs) } : {}),
  };
}
