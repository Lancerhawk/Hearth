/**
 * Pure per-source money ledger. Amounts are integer cents so sums never drift.
 * Shared by the server guard and the client form so both agree.
 */

/** Key for money that has no fund source (entries made before sources). */
export const UNASSIGNED = "";

export type Movement = {
  /** Fund source id, or UNASSIGNED. */
  source: string;
  /** YYYY-MM-DD */
  date: string;
  /** Positive in, negative out. */
  cents: number;
};

export type Balances = Record<string, number>;

export function toCents(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100);
}

export function fromCents(cents: number) {
  return cents / 100;
}

export function sourceKey(id: string | null | undefined) {
  return id || UNASSIGNED;
}

export function monthOf(date: string) {
  return date.slice(0, 7);
}

export function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function lastDayOf(month: string) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  return `${month}-${String(days).padStart(2, "0")}`;
}

/**
 * The day on which a movement is checked against available money.
 * Past months settle at month end, anything up to today settles today,
 * and scheduled money settles on its own date.
 */
export function settleDate(date: string, today: string) {
  const month = monthOf(date);
  if (month < monthOf(today)) return lastDayOf(month);
  return date <= today ? today : date;
}

/** Paid bills always count in their own month, even before the due date. */
export function billDate(due: string, today: string) {
  const month = monthOf(due);
  return month <= monthOf(today) ? `${month}-01` : due;
}

export function sumBalances(balances: Balances) {
  let total = 0;
  for (const v of Object.values(balances)) total += v;
  return total;
}

/**
 * What moves into the next month. Each source keeps its own leftover.
 * Older overdrawn sources (from before limits existed) are netted against
 * the others so the total carried equals the month's total leftover.
 */
export function carryForward(closing: Balances): Balances {
  const total = sumBalances(closing);
  if (total <= 0) return {};
  let deficit = 0;
  const positive: Array<[string, number]> = [];
  for (const [k, v] of Object.entries(closing)) {
    if (v < 0) deficit -= v;
    else if (v > 0) positive.push([k, v]);
  }
  positive.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const out: Balances = {};
  for (const [k, v] of positive) {
    const take = Math.min(deficit, v);
    deficit -= take;
    if (v - take > 0) out[k] = v - take;
  }
  return out;
}

function add(target: Balances, source: string, cents: number) {
  target[source] = (target[source] ?? 0) + cents;
}

function groupByMonth(movements: Movement[]) {
  const months = new Map<string, Movement[]>();
  for (const mv of movements) {
    const key = monthOf(mv.date);
    const list = months.get(key);
    if (list) list.push(mv);
    else months.set(key, [mv]);
  }
  return months;
}

/** Opening balance per source for `month`, built from all earlier months. */
export function openingBalances(movements: Movement[], month: string) {
  const months = groupByMonth(movements);
  let opening: Balances = {};
  for (const key of [...months.keys()].sort()) {
    if (key >= month) break;
    const closing = { ...opening };
    for (const mv of months.get(key)!) add(closing, mv.source, mv.cents);
    opening = carryForward(closing);
  }
  return opening;
}

export type Checkpoint = { date: string; balances: Balances };

/**
 * Balances at every settle date from `from` onward (inclusive).
 * `extraDates` forces checkpoints so two ledgers can be compared.
 */
export function checkpoints(
  movements: Movement[],
  from: string,
  today: string,
  extraDates: string[] = [],
): Checkpoint[] {
  const start = settleDate(from, today);
  const months = groupByMonth(movements);
  const forced = new Map<string, string[]>();
  for (const d of [start, ...extraDates.map((x) => settleDate(x, today))]) {
    if (d < start) continue;
    const key = monthOf(d);
    forced.set(key, [...(forced.get(key) ?? []), d]);
  }

  const keys = [...new Set([...months.keys(), ...forced.keys()])].sort();
  const out: Checkpoint[] = [];
  let balances: Balances = {};

  for (const key of keys) {
    const byDate = new Map<string, Movement[]>();
    for (const d of forced.get(key) ?? []) byDate.set(d, []);
    for (const mv of months.get(key) ?? []) {
      const d = settleDate(mv.date, today);
      const list = byDate.get(d);
      if (list) list.push(mv);
      else byDate.set(d, [mv]);
    }
    for (const d of [...byDate.keys()].sort()) {
      for (const mv of byDate.get(d)!) add(balances, mv.source, mv.cents);
      if (d >= start) out.push({ date: d, balances: { ...balances } });
    }
    balances = carryForward(balances);
  }
  return out;
}

/**
 * Most that can be drawn from each source on `date` without pushing that
 * source below zero then or on any later scheduled date.
 */
export function availableAt(
  movements: Movement[],
  date: string,
  today: string,
): Balances {
  const points = checkpoints(movements, date, today);
  const out: Balances = {};
  for (const [source, cents] of Object.entries(points[0]?.balances ?? {})) {
    let low = cents;
    for (const p of points) low = Math.min(low, p.balances[source] ?? 0);
    out[source] = Math.max(0, low);
  }
  return out;
}

export type Shortfall = {
  source: string;
  date: string;
  /** Cents missing at the worst checkpoint. */
  missing: number;
  /** Cents that were available for this change. */
  available: number;
};

/**
 * First source that a change pushes below zero. Balances that were already
 * negative before limits existed only fail when the change makes them worse.
 */
export function findShortfall(
  before: Movement[],
  after: Movement[],
  from: string,
  today: string,
): Shortfall | null {
  const dates = [...new Set([...before, ...after].map((m) => m.date))];
  const a = checkpoints(before, from, today, dates);
  const b = checkpoints(after, from, today, dates);

  let worst: Shortfall | null = null;
  for (let i = 0; i < b.length; i++) {
    for (const [source, now] of Object.entries(b[i].balances)) {
      const was = a[i].balances[source] ?? 0;
      if (now >= 0 || now >= was) continue;
      if (worst && worst.source !== source) continue;
      const missing = Math.min(-now, was - now);
      if (!worst || missing > worst.missing) {
        worst = {
          source,
          date: b[i].date,
          missing,
          available: Math.max(0, was),
        };
      }
    }
  }
  return worst;
}

/** Collapse movements sharing a source and date. */
export function compactMovements(movements: Movement[]): Movement[] {
  const map = new Map<string, Movement>();
  for (const mv of movements) {
    const key = `${mv.source}|${mv.date}`;
    const hit = map.get(key);
    if (hit) hit.cents += mv.cents;
    else map.set(key, { ...mv });
  }
  return [...map.values()].filter((m) => m.cents !== 0);
}
