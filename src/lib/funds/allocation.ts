import { fromCents, toCents, type Balances } from "@/lib/funds/ledger";

/** One slice of an outflow. `source` "" is the unassigned pot. */
export type Allocation = { source: string; amount: number };

export function allocationCents(rows: Allocation[]) {
  return rows.reduce((acc, r) => acc + toCents(r.amount || 0), 0);
}

/** Merge slices from the same source and drop empty ones. */
export function normalizeAllocations(rows: Allocation[]): Allocation[] {
  const merged = new Map<string, number>();
  for (const r of rows) {
    const cents = toCents(r.amount || 0);
    if (cents <= 0) continue;
    merged.set(r.source, (merged.get(r.source) ?? 0) + cents);
  }
  return [...merged].map(([source, cents]) => ({
    source,
    amount: fromCents(cents),
  }));
}

/**
 * Keep what the chosen sources can cover and fill the rest from other
 * sources, richest first. Any amount that cannot be covered is left out.
 */
export function coverShortfall(
  totalCents: number,
  rows: Allocation[],
  available: Balances,
): Allocation[] {
  const out = new Map<string, number>();
  let left = totalCents;

  for (const r of normalizeAllocations(rows)) {
    const take = Math.min(
      left,
      toCents(r.amount),
      Math.max(0, available[r.source] ?? 0),
    );
    if (take > 0) {
      out.set(r.source, take);
      left -= take;
    }
  }

  const chosen = new Set(rows.map((r) => r.source));
  const others = Object.entries(available)
    .filter(([s, c]) => c > 0 && !chosen.has(s))
    .sort((a, b) => b[1] - a[1]);
  const topUps = Object.entries(available).filter(([s]) => chosen.has(s));

  for (const [source, cents] of [...topUps, ...others]) {
    if (left <= 0) break;
    const used = out.get(source) ?? 0;
    const take = Math.min(left, cents - used);
    if (take <= 0) continue;
    out.set(source, used + take);
    left -= take;
  }

  return [...out].map(([source, cents]) => ({
    source,
    amount: fromCents(cents),
  }));
}

export type AllocationProblem =
  | { kind: "empty" }
  | { kind: "mismatch"; diffCents: number }
  | { kind: "short"; source: string; missingCents: number; haveCents: number };

/** Client-side check mirroring the server guard. */
export function checkAllocations(
  totalCents: number,
  rows: Allocation[],
  available: Balances,
): AllocationProblem | null {
  const clean = normalizeAllocations(rows);
  if (clean.length === 0) return { kind: "empty" };
  for (const r of clean) {
    const have = Math.max(0, available[r.source] ?? 0);
    const want = toCents(r.amount);
    if (want > have) {
      return {
        kind: "short",
        source: r.source,
        missingCents: want - have,
        haveCents: have,
      };
    }
  }
  const diff = totalCents - allocationCents(clean);
  return diff === 0 ? null : { kind: "mismatch", diffCents: diff };
}
