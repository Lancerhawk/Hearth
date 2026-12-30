import { toDateKey } from "@/lib/budget/calculations";
import { FundsError } from "@/lib/funds/guard";
import type { Db } from "@/lib/funds/load-ledger";

/** Parse a YYYY-MM-DD form value at local noon. */
export function parseDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00`);
  if (Number.isNaN(d.getTime()) || toDateKey(d) !== value) return null;
  const year = d.getFullYear();
  return year < 2000 || year > 2100 ? null : d;
}

/**
 * Validate an account chosen to receive money. Empty is allowed only when
 * the workspace has no suitable account or the entry was already unassigned.
 */
export async function checkReceivingAccount(
  db: Db,
  workspaceId: string,
  id: string,
  opts: {
    everyday?: boolean;
    current?: string | null;
    requiredKey?: string;
  } = {},
): Promise<string | null> {
  if (!id) {
    if (opts.current === null) return null;
    const active = await db.fundSource.count({
      where: {
        workspaceId,
        isArchived: false,
        ...(opts.everyday ? { savingsOnly: false } : {}),
      },
    });
    if (active > 0) {
      throw new FundsError(opts.requiredKey ?? "fundSources.required");
    }
    return null;
  }
  const account = await db.fundSource.findFirst({
    where: { id, workspaceId },
    select: { id: true, name: true, isArchived: true, savingsOnly: true },
  });
  if (!account) throw new FundsError("fundSources.notFound");
  if (account.id === opts.current) return account.id;
  if (account.isArchived) throw new FundsError("fundSources.notFound");
  if (opts.everyday && account.savingsOnly) {
    throw new FundsError("accounts.notEveryday", undefined, {
      source: account.name,
    });
  }
  return account.id;
}
