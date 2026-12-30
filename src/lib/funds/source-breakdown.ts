import type {
  CounterBreakdown,
  CounterBreakdownGroup,
  CounterBreakdownRow,
  CounterKey,
} from "@/lib/budget/counter-breakdowns";
import type { SourceBalance } from "@/lib/funds/balances";
import { fromCents, sourceKey, toCents } from "@/lib/funds/ledger";
import { toNumber, type MoneyInput } from "@/lib/money";

type Alloc = { amount: MoneyInput; fundSourceId: string | null };

/** Attach per-source detail to the funds, spent, and remaining drawers. */
export function withSourceBreakdown(
  breakdowns: Record<CounterKey, CounterBreakdown>,
  balances: SourceBalance[],
  incomes: Array<{ id: string; fundSourceId: string | null }>,
  outflows: Array<{ id: string; allocations: Alloc[] }>,
): Record<CounterKey, CounterBreakdown> {
  if (!balances.some((b) => b.id)) return breakdowns;

  const sourceOf = new Map(
    incomes.map((i) => [i.id, sourceKey(i.fundSourceId)]),
  );
  const allocOf = new Map(outflows.map((o) => [o.id, o.allocations]));

  const group = (
    b: SourceBalance,
    rows: CounterBreakdownRow[],
  ): CounterBreakdownGroup => ({
    id: b.id || "unassigned",
    label: b.holder ? `${b.name} · ${b.holder}` : b.name,
    source: { kind: b.kind, left: b.left },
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
      .filter((g) => g.rows.length > 0);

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
