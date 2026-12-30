import type {
  CounterBreakdown,
  CounterBreakdownGroup,
  CounterBreakdownRow,
  CounterKey,
} from "@/lib/budget/counter-breakdowns";
import { toDateKey } from "@/lib/budget/calculations";
import type { SavingsTotalRow } from "@/lib/budget/savings-total";
import type { SourceBalance } from "@/lib/funds/balances";
import { fromCents, sourceKey, toCents } from "@/lib/funds/ledger";
import { toNumber, type MoneyInput } from "@/lib/money";
import type { SavingsFlow } from "@/types/prisma";

type Alloc = { amount: MoneyInput; fundSourceId: string | null };

type SavingsRow = {
  id: string;
  flow: SavingsFlow;
  allocations: Alloc[];
};

/** Group all-time savings by the account holding them. */
export function groupSavingsByAccount(
  rows: SavingsTotalRow[],
): CounterBreakdownGroup[] | undefined {
  if (!rows.some((r) => r.account)) return undefined;
  const groups = new Map<string, CounterBreakdownGroup>();
  for (const r of rows) {
    const g = groups.get(r.account) ?? {
      id: r.account || "unassigned",
      label: r.accountName,
      source: { kind: r.accountKind },
      total: 0,
      rows: [],
    };
    g.total = fromCents(toCents(g.total) + toCents(r.amount));
    g.rows.push({
      id: r.id,
      title: r.title,
      kind: "Savings",
      date: toDateKey(r.on),
      meta: `added by ${r.by}`,
      amount: Math.abs(r.amount),
      sign: r.amount < 0 ? -1 : 1,
      savingsType: r.type,
      flow: r.flow,
    });
    groups.set(r.account, g);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

/** Attach per-source detail to the funds, spent, and remaining drawers. */
export function withSourceBreakdown(
  breakdowns: Record<CounterKey, CounterBreakdown>,
  balances: SourceBalance[],
  incomes: Array<{ id: string; fundSourceId: string | null }>,
  outflows: Array<{ id: string; allocations: Alloc[] }>,
  savings: SavingsRow[] = [],
  history: SavingsTotalRow[] = [],
): Record<CounterKey, CounterBreakdown> {
  const withdrawn = savings.filter((s) => s.flow === "WITHDRAWAL");
  const withdrawnIds = new Set(withdrawn.map((s) => s.id));
  const fundRows = breakdowns.funds.rows.map((r) =>
    withdrawnIds.has(r.id)
      ? {
          ...r,
          flow: "WITHDRAWAL" as const,
          meta: r.meta?.replace(/^from savings( · )?/, "") || null,
        }
      : r,
  );
  const savingsGroups = groupSavingsByAccount(history);
  breakdowns = {
    ...breakdowns,
    funds: { ...breakdowns.funds, rows: fundRows },
    savings: savingsGroups
      ? { ...breakdowns.savings, groups: savingsGroups }
      : breakdowns.savings,
  };
  if (!balances.some((b) => b.id)) return breakdowns;

  const sourceOf = new Map([
    ...incomes.map((i) => [i.id, sourceKey(i.fundSourceId)] as const),
    ...withdrawn.map(
      (s) => [s.id, sourceKey(s.allocations[0]?.fundSourceId)] as const,
    ),
  ]);
  const allocOf = new Map(outflows.map((o) => [o.id, o.allocations]));

  const group = (
    b: SourceBalance,
    rows: CounterBreakdownRow[],
  ): CounterBreakdownGroup => ({
    id: b.id || "unassigned",
    label: b.holder ? `${b.name} · ${b.holder}` : b.name,
    source: { kind: b.kind, left: b.left, moved: b.moved },
    total: fromCents(rows.reduce((acc, r) => acc + toCents(r.amount), 0)),
    rows,
  });

  const bySource = (rows: CounterBreakdownRow[]) =>
    balances
      .map((b) =>
        group(
          b,
          rows.filter((r) => (sourceOf.get(r.id) ?? "") === b.id),
        ),
      )
      .filter((g) => g.rows.length > 0 || g.source?.moved);

  const spentSlices = breakdowns.spent.rows.flatMap((r) => {
    const allocs = allocOf.get(r.id) ?? [];
    if (allocs.length === 0) return [{ source: "", row: r }];
    return allocs.map((a) => ({
      source: sourceKey(a.fundSourceId),
      row: { ...r, amount: toNumber(a.amount) },
    }));
  });
  const spentGroups = balances
    .map((b) =>
      group(
        b,
        spentSlices.filter((s) => s.source === b.id).map((s) => s.row),
      ),
    )
    .filter((g) => g.rows.length > 0);

  return {
    ...breakdowns,
    funds: { ...breakdowns.funds, groups: bySource(breakdowns.funds.rows) },
    spent: { ...breakdowns.spent, groups: spentGroups },
    remaining: { ...breakdowns.remaining, sources: balances },
  };
}
