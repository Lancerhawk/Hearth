import {
  allocationCents,
  coverShortfall,
  normalizeAllocations,
  type Allocation,
} from "@/lib/funds/allocation";
import { FundsError, type GuardContext } from "@/lib/funds/guard";
import { availableAt, fromCents, toCents } from "@/lib/funds/ledger";
import { outflowSlices, type LedgerMovement } from "@/lib/funds/load-ledger";
import type { MoneyInput } from "@/lib/money";
import { parseAllocations } from "@/lib/validators/funds";

export type AllocationData = { amount: number; fundSourceId: string | null };

export function toAllocationData(rows: Allocation[]): AllocationData[] {
  return rows.map((r) => ({
    amount: r.amount,
    fundSourceId: r.source || null,
  }));
}

/**
 * Decide which sources pay for an outflow. Without an explicit split, keep
 * the entry's previous split when possible, else draw from what is available.
 */
export async function resolveAllocations(
  ctx: GuardContext,
  input: {
    workspaceId: string;
    amount: number;
    date: string;
    raw: FormDataEntryValue | null;
    existing?: {
      id: string;
      amount: MoneyInput;
      allocations: Array<{ amount: MoneyInput; fundSourceId: string | null }>;
    };
  },
): Promise<AllocationData[]> {
  const total = toCents(input.amount);
  const parsed = parseAllocations(input.raw);
  if (parsed === null) throw new FundsError("spendLimits.invalidSplit");

  if (parsed) {
    const rows = normalizeAllocations(parsed);
    if (rows.length === 0) throw new FundsError("spendLimits.invalidSplit");
    if (allocationCents(rows) !== total) {
      throw new FundsError("spendLimits.mismatch");
    }
    const ids = rows.map((r) => r.source).filter(Boolean);
    if (ids.length > 0) {
      const found = await ctx.db.fundSource.count({
        where: { workspaceId: input.workspaceId, id: { in: ids } },
      });
      if (found !== ids.length) throw new FundsError("fundSources.notFound");
    }
    return toAllocationData(rows);
  }

  const previous = input.existing
    ? outflowSlices(input.existing.amount, input.existing.allocations).map(
        (s) => ({ source: s.source, amount: fromCents(s.cents) }),
      )
    : [];
  if (previous.length > 0 && allocationCents(previous) === total) {
    return toAllocationData(previous);
  }
  if (previous.length === 1) {
    return toAllocationData([
      { source: previous[0].source, amount: fromCents(total) },
    ]);
  }

  const others = (ctx.ledger as LedgerMovement[]).filter(
    (m) => m.ref !== input.existing?.id,
  );
  const rows = coverShortfall(
    total,
    previous,
    availableAt(others, input.date, ctx.today),
  );
  if (allocationCents(rows) < total)
    throw new FundsError("spendLimits.noFunds");
  return toAllocationData(rows);
}
