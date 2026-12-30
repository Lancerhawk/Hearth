import { toDateKey } from "@/lib/budget/calculations";
import {
  findShortfall,
  fromCents,
  type Movement,
  type Shortfall,
} from "@/lib/funds/ledger";
import {
  loadLedger,
  type Db,
  type LedgerMovement,
} from "@/lib/funds/load-ledger";
import { withLedgerLock } from "@/lib/funds/lock";
import { getServerT } from "@/lib/funds/server-i18n";
import { formatCurrency } from "@/lib/money";
import { prisma } from "@/lib/prisma";

/** Thrown inside a guarded write to roll it back with a message key. */
export class FundsError extends Error {
  constructor(
    public key: string,
    public shortfall?: Shortfall,
  ) {
    super(key);
  }
}

function signature(rows: LedgerMovement[]) {
  const map = new Map<string, string[]>();
  for (const r of rows) {
    const list = map.get(r.ref) ?? [];
    list.push(`${r.source}|${r.date}|${r.cents}`);
    map.set(r.ref, list);
  }
  return new Map([...map].map(([k, v]) => [k, v.sort().join(",")]));
}

/** Earliest date touched by a change, or null when nothing moved. */
function firstTouched(before: LedgerMovement[], after: LedgerMovement[]) {
  const a = signature(before);
  const b = signature(after);
  let first: string | null = null;
  for (const m of [...before, ...after]) {
    if (a.get(m.ref) === b.get(m.ref)) continue;
    if (!first || m.date < first) first = m.date;
  }
  return first;
}

export type GuardContext = { db: Db; ledger: Movement[]; today: string };

/**
 * Run a money write atomically and roll it back if it would push any
 * fund source below zero.
 */
export async function guardedWrite<T>(
  workspaceId: string,
  fn: (ctx: GuardContext) => Promise<T>,
): Promise<T> {
  const today = toDateKey(new Date());
  return withLedgerLock(workspaceId, async (db) => {
    const before = await loadLedger(workspaceId, db, today);
    const result = await fn({ db, ledger: before, today });
    const after = await loadLedger(workspaceId, db, today);
    const from = firstTouched(before, after);
    if (from) {
      const shortfall = findShortfall(before, after, from, today);
      if (shortfall) throw new FundsError("short", shortfall);
    }
    return result;
  });
}

/** Same as guardedWrite, returning a translated error instead of throwing. */
export async function tryGuardedWrite<T>(
  workspace: { id: string; currency: string },
  mode: "spend" | "save" | "income",
  fn: (ctx: GuardContext) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await guardedWrite(workspace.id, fn) };
  } catch (err) {
    if (!(err instanceof FundsError)) throw err;
    const { t, locale } = await getServerT();
    if (!err.shortfall) return { ok: false, error: t(err.key) };

    const s = err.shortfall;
    const source = s.source
      ? await prisma.fundSource.findUnique({
          where: { id: s.source },
          select: { name: true },
        })
      : null;
    const money = (c: number) =>
      formatCurrency(fromCents(c), workspace.currency, locale);
    const key =
      mode === "income"
        ? "spendLimits.incomeInUse"
        : mode === "save"
          ? "spendLimits.shortSavings"
          : "spendLimits.short";
    return {
      ok: false,
      error: t(key, {
        source: source?.name ?? t("fundSources.unassigned"),
        available: money(s.available),
        missing: money(s.missing),
      }),
    };
  }
}
