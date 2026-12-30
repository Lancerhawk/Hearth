import { loadSavingsTotal } from "@/lib/budget/savings-total";
import { currentPeriod } from "@/lib/budget/period";
import { toDateKey } from "@/lib/budget/calculations";
import type { FundSourceInfo } from "@/lib/funds/balances";
import type { Holding } from "@/lib/funds/holdings";
import { checkpoints, fromCents, toCents } from "@/lib/funds/ledger";
import { loadLedger } from "@/lib/funds/load-ledger";
import { listFundSources } from "@/lib/funds/sources";

export type AccountOverview = Omit<FundSourceInfo, "kind"> & {
  kind: FundSourceInfo["kind"] | null;
  available: number;
  saved: number;
  holdings: Holding[];
};

/** Current available and saved money in every account. */
export async function loadAccountsOverview(workspaceId: string) {
  const { year, month } = currentPeriod();
  const today = toDateKey(new Date());
  const [sources, ledger, savings] = await Promise.all([
    listFundSources(workspaceId),
    loadLedger(workspaceId),
    loadSavingsTotal(workspaceId, year, month),
  ]);
  const now = checkpoints(ledger, today, today)[0]?.balances ?? {};

  const build = (
    s: Omit<AccountOverview, "available" | "saved" | "holdings">,
  ) => {
    const holdings = savings.holdings
      .filter((h) => h.account === s.id)
      .map(({ account, type, amount }) => ({ account, type, amount }));
    return {
      ...s,
      available: fromCents(now[s.id] ?? 0),
      saved: fromCents(holdings.reduce((a, h) => a + toCents(h.amount), 0)),
      holdings,
    };
  };

  const accounts: AccountOverview[] = sources.map(build);
  const none = build({
    id: "",
    name: "",
    kind: null,
    holder: null,
    isArchived: false,
  });
  if (none.available !== 0 || none.saved !== 0) accounts.push(none);

  const sum = (f: "available" | "saved") =>
    accounts.reduce((a, r) => a + toCents(r[f]), 0);
  return {
    accounts,
    available: fromCents(sum("available")),
    saved: fromCents(sum("saved")),
    total: fromCents(sum("available") + sum("saved")),
  };
}
