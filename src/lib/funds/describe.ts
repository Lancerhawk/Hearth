import type { Allocation } from "@/lib/funds/allocation";
import { sourceKey } from "@/lib/funds/ledger";
import { formatCurrency, toNumber, type MoneyInput } from "@/lib/money";
import type { Locale } from "@/i18n/config";

type Row = {
  amount: MoneyInput;
  fundSourceId: string | null;
  fundSource: { name: string } | null;
};

export function toAllocations(amount: MoneyInput, rows: Row[]): Allocation[] {
  if (rows.length === 0) return [{ source: "", amount: toNumber(amount) }];
  return rows.map((r) => ({
    source: sourceKey(r.fundSourceId),
    amount: toNumber(r.amount),
  }));
}

/** "Locker" or "Locker ₹2,000 + HDFC ₹1,000". Empty for legacy rows. */
export function describeAllocations(
  rows: Row[],
  opts: { currency: string; locale: Locale; unassigned: string },
) {
  if (rows.length === 0) return "";
  if (rows.length === 1) {
    return rows[0].fundSource?.name ?? "";
  }
  return rows
    .map(
      (r) =>
        `${r.fundSource?.name ?? opts.unassigned} ${formatCurrency(r.amount, opts.currency, opts.locale)}`,
    )
    .join(" + ");
}
