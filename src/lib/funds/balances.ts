import { fromCents, sourceKey, toCents } from "@/lib/funds/ledger";
import type { FundSourceKind } from "@/types/prisma";

export type FundSourceInfo = {
  id: string;
  name: string;
  kind: FundSourceKind;
  holder: string | null;
  isArchived: boolean;
  savingsOnly?: boolean;
};

export type SourceBalance = {
  /** "" for the unassigned pot. */
  id: string;
  name: string;
  kind: FundSourceKind | null;
  holder: string | null;
  /** Money in, net of transfers between accounts. */
  received: number;
  /** Net moved in (+) or out (−) by transfers; already inside `received`. */
  moved?: number;
  spent: number;
  saved: number;
  left: number;
};

type Slice = { source: string; cents: number };

/** Received, used, and left per source for one month. */
export function computeSourceBalances(input: {
  sources: FundSourceInfo[];
  incomes: Slice[];
  spends: Slice[];
  savings: Slice[];
  transfers?: Slice[];
  includeEmpty?: boolean;
}): SourceBalance[] {
  const acc = new Map<string, { r: number; s: number; v: number; m: number }>();
  const bump = (rows: Slice[], f: "r" | "s" | "v" | "m") => {
    for (const row of rows) {
      const cur = acc.get(row.source) ?? { r: 0, s: 0, v: 0, m: 0 };
      cur[f] += row.cents;
      acc.set(row.source, cur);
    }
  };
  bump(input.incomes, "r");
  bump(input.spends, "s");
  bump(input.savings, "v");
  bump(input.transfers ?? [], "m");

  const build = (id: string, info: FundSourceInfo | null): SourceBalance => {
    const c = acc.get(id) ?? { r: 0, s: 0, v: 0, m: 0 };
    return {
      id,
      name: info?.name ?? "",
      kind: info?.kind ?? null,
      holder: info?.holder ?? null,
      received: fromCents(c.r + c.m),
      ...(c.m ? { moved: fromCents(c.m) } : {}),
      spent: fromCents(c.s),
      saved: fromCents(c.v),
      left: fromCents(c.r + c.m - c.s - c.v),
    };
  };

  const out = input.sources
    .filter(
      (s) =>
        acc.has(s.id) ||
        (input.includeEmpty && !s.isArchived && !s.savingsOnly),
    )
    .map((s) => build(s.id, s));
  const none = sourceKey(null);
  if (acc.has(none)) out.push(build(none, null));
  return out;
}

export function totalBalances(rows: SourceBalance[]) {
  const sum = (f: "received" | "spent" | "saved" | "left") =>
    fromCents(rows.reduce((a, r) => a + toCents(r[f]), 0));
  return {
    received: sum("received"),
    spent: sum("spent"),
    saved: sum("saved"),
    left: sum("left"),
  };
}
