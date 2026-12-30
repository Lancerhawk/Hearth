import { toNumber, type MoneyInput } from "@/lib/money";
import type { SavingsFlow } from "@/types/prisma";

type FlowRow = { amount: MoneyInput; flow?: SavingsFlow };

/** Effect on the savings balance. */
export function savingsDelta(row: FlowRow) {
  const v = toNumber(row.amount);
  return row.flow === "WITHDRAWAL" ? -v : v;
}

/**
 * Split savings rows by their effect on available funds: deposits leave,
 * withdrawals come back in, opening balances touch neither.
 */
export function splitSavingsFlows<T extends FlowRow>(rows: T[]) {
  return {
    deposits: rows.filter((r) => (r.flow ?? "DEPOSIT") === "DEPOSIT"),
    withdrawals: rows.filter((r) => r.flow === "WITHDRAWAL"),
  };
}
