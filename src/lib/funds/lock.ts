import type { Db } from "@/lib/funds/load-ledger";
import { prisma } from "@/lib/prisma";

/** Serialize money writes per workspace so two saves can't overdraw together. */
export function withLedgerLock<T>(
  workspaceId: string,
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${workspaceId}))`;
      return fn(tx);
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}
