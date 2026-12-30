import { toDateKey } from "@/lib/budget/calculations";
import {
  findShortfall,
  fromCents,
  type Movement,
  type Shortfall,
} from "@/lib/funds/ledger";
import { findHoldingShortfall, parseHoldingKey } from "@/lib/funds/holdings";
import {
  loadHoldingsLedger,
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
    public vars?: Record<string, string>,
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

export type GuardContext = {
  db: Db;
  ledger: Movement[];
  /** Savings holdings ledger; empty unless the write touches savings. */
  holdings: LedgerMovement[];
  today: string;
};

export type GuardMode = "spend" | "save" | "income" | "withdraw" | "transfer";

/**
 * Run a money write atomically and roll it back if it would push any
 * fund source below zero.
 */
export async function guardedWrite<T>(
  workspaceId: string,
  fn: (ctx: GuardContext) => Promise<T>,
  withHoldings = false,
): Promise<T> {
  const today = toDateKey(new Date());
  return withLedgerLock(workspaceId, async (db) => {
    const before = await loadLedger(workspaceId, db, today);
    const holdings = withHoldings
      ? await loadHoldingsLedger(workspaceId, db)
      : [];
    const result = await fn({ db, ledger: before, holdings, today });
    if (withHoldings) {
      const hit = findHoldingShortfall(
        holdings,
        await loadHoldingsLedger(workspaceId, db),
        today,
      );
      if (hit) {
        throw new FundsError("holding", {
          source: hit.key,
          date: today,
          missing: hit.missing,
          available: hit.available,
        });
      }
    }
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
  mode: GuardMode,
  fn: (ctx: GuardContext) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    const withHoldings = mode === "save" || mode === "withdraw";
    return {
      ok: true,
      value: await guardedWrite(workspace.id, fn, withHoldings),
    };
  } catch (err) {
    if (!(err instanceof FundsError)) throw err;
    const { t, locale } = await getServerT();
    if (!err.shortfall) return { ok: false, error: t(err.key, err.vars) };

    const s = err.shortfall;
    const holding = err.key === "holding" ? parseHoldingKey(s.source) : null;
    const accountId = holding ? holding.account : s.source;
    const source = accountId
      ? await prisma.fundSource.findUnique({
          where: { id: accountId },
          select: { name: true },
        })
      : null;
    const money = (c: number) =>
      formatCurrency(fromCents(c), workspace.currency, locale);
    const key = holding
      ? mode === "withdraw"
        ? "savingsFlow.overWithdraw"
        : "savingsFlow.inUse"
      : mode === "income"
        ? "spendLimits.incomeInUse"
        : mode === "withdraw"
          ? "transfers.inUse"
          : mode === "save"
            ? "spendLimits.shortSavings"
            : "spendLimits.short";
    const name = source?.name ?? t("fundSources.unassigned");
    return {
      ok: false,
      error: t(key, {
        source: holding
          ? `${name} · ${t(`savingsTypes.${holding.type}`)}`
          : name,
        available: money(s.available),
        missing: money(s.missing),
      }),
    };
  }
}
