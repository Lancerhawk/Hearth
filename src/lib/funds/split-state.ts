import { normalizeAllocations, type Allocation } from "@/lib/funds/allocation";
import {
  availableAt,
  fromCents,
  monthOf,
  settleDate,
  toCents,
  type Balances,
  type Movement,
} from "@/lib/funds/ledger";

export type SplitRow = { source: string; value: string };

export function rowsToAllocations(rows: SplitRow[]): Allocation[] {
  return rows.map((r) => ({ source: r.source, amount: Number(r.value) || 0 }));
}

export function allocationsToRows(rows: Allocation[]): SplitRow[] {
  return rows.map((r) => ({ source: r.source, value: String(r.amount) }));
}

export function withoutEntry(all: Movement[], own: Movement[] = []) {
  return [...all, ...own.map((m) => ({ ...m, cents: -m.cents }))];
}

/**
 * Availability for the form. When editing an entry that was overdrawn before
 * limits existed, its original amount stays allowed, matching the server.
 */
export function formAvailability(
  all: Movement[],
  date: string,
  today: string,
  own: Movement[] = [],
): Balances {
  const base = availableAt(withoutEntry(all, own), date, today);
  if (own.length === 0) return base;
  const sameWindow =
    settleDate(own[0].date, today) === settleDate(date, today) &&
    monthOf(own[0].date) === monthOf(date);
  if (!sameWindow) return base;
  for (const m of own) {
    base[m.source] = Math.max(base[m.source] ?? 0, -m.cents);
  }
  return base;
}

/** Richest source, preferring one that covers the whole amount. */
export function defaultSource(available: Balances, options: string[]) {
  let best = options[0] ?? "";
  for (const o of options) {
    if ((available[o] ?? 0) > (available[best] ?? 0)) best = o;
  }
  return best;
}

/** Trim an overdrawn row to what it has and move the rest to `target`. */
export function moveShortfall(
  rows: Allocation[],
  from: string,
  target: string,
  available: Balances,
): Allocation[] {
  const clean = normalizeAllocations(rows);
  const row = clean.find((r) => r.source === from);
  if (!row) return clean;
  const have = Math.max(0, available[from] ?? 0);
  const missing = toCents(row.amount) - have;
  if (missing <= 0) return clean;
  const used = toCents(clean.find((r) => r.source === target)?.amount ?? 0);
  const room = Math.max(0, (available[target] ?? 0) - used);
  const moved = Math.min(missing, room);
  return normalizeAllocations([
    ...clean.map((r) =>
      r.source === from
        ? { source: from, amount: fromCents(toCents(r.amount) - moved) }
        : r,
    ),
    { source: target, amount: fromCents(moved) },
  ]);
}
