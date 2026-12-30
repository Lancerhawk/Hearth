import {
  fromCents,
  settleDate,
  toCents,
  type Balances,
  type Movement,
} from "@/lib/funds/ledger";
import type { SavingsType } from "@/types/prisma";

/** Savings are held per account and type, e.g. "HDFC · Fixed deposit". */
export function holdingKey(
  account: string | null | undefined,
  type: SavingsType,
) {
  return `${account ?? ""}|${type}`;
}

export function parseHoldingKey(key: string) {
  const [account, type] = key.split("|");
  return { account, type: type as SavingsType };
}

function timeline(movements: Movement[], today: string, extra: string[] = []) {
  const byDate = new Map<string, Movement[]>(extra.map((d) => [d, []]));
  for (const m of movements) {
    const d = settleDate(m.date, today);
    const list = byDate.get(d);
    if (list) list.push(m);
    else byDate.set(d, [m]);
  }
  const bal: Balances = {};
  return [...byDate.keys()].sort().map((date) => {
    for (const m of byDate.get(date)!) {
      bal[m.source] = (bal[m.source] ?? 0) + m.cents;
    }
    return { date, balances: { ...bal } };
  });
}

/** Most that can be withdrawn from each holding on `date`. */
export function withdrawableAt(
  movements: Movement[],
  date: string,
  today: string,
): Balances {
  const start = settleDate(date, today);
  const points = timeline(movements, today, [start]).filter(
    (p) => p.date >= start,
  );
  const out: Balances = {};
  for (const [k, v] of Object.entries(points[0].balances)) {
    let low = v;
    for (const p of points) low = Math.min(low, p.balances[k] ?? 0);
    if (low > 0) out[k] = low;
  }
  return out;
}

/** First holding a change would push below zero. */
export function findHoldingShortfall(
  before: Movement[],
  after: Movement[],
  today: string,
) {
  const dates = [
    ...new Set([...before, ...after].map((m) => settleDate(m.date, today))),
  ];
  const a = timeline(before, today, dates);
  const b = timeline(after, today, dates);
  for (let i = 0; i < b.length; i++) {
    for (const [key, now] of Object.entries(b[i].balances)) {
      const was = a[i].balances[key] ?? 0;
      if (now < 0 && now < was) {
        return {
          key,
          missing: Math.min(-now, was - now),
          available: Math.max(0, was),
        };
      }
    }
  }
  return null;
}

export type Holding = { account: string; type: SavingsType; amount: number };

/** Net balance per holding, largest first. */
export function summarizeHoldings(
  rows: Array<{ account: string; type: SavingsType; amount: number }>,
): Holding[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = holdingKey(r.account, r.type);
    map.set(k, (map.get(k) ?? 0) + toCents(r.amount));
  }
  return [...map]
    .filter(([, c]) => c !== 0)
    .sort((x, y) => y[1] - x[1])
    .map(([k, c]) => ({ ...parseHoldingKey(k), amount: fromCents(c) }));
}

export type HoldingGroup<K extends string = string> = {
  key: K;
  amount: number;
  share: number;
  items: Holding[];
};

/** Group holdings by account or by type, with each group's share. */
export function groupHoldings<K extends string>(
  holdings: Holding[],
  keyOf: (h: Holding) => K,
): HoldingGroup<K>[] {
  const total = holdings.reduce((a, h) => a + toCents(h.amount), 0);
  const map = new Map<K, Holding[]>();
  for (const h of holdings) {
    const k = keyOf(h);
    map.set(k, [...(map.get(k) ?? []), h]);
  }
  return [...map]
    .map(([key, items]) => {
      const c = items.reduce((a, h) => a + toCents(h.amount), 0);
      return {
        key,
        amount: fromCents(c),
        share: total > 0 ? Math.round((c / total) * 100) : 0,
        items,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}
