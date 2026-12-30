import { revalidatePath } from "next/cache";

const moneyPages = [
  "dashboard",
  "month",
  "income",
  "accounts",
  "expenses",
  "savings",
  "charges",
  "bills",
  "statements/preview",
] as const;

export type MoneyKind =
  "income" | "expense" | "savings" | "charge" | "bill" | "all";

/**
 * Every money page shows available balances, so any change refreshes all.
 */
export function revalidateMoneyPaths(
  workspaceSlug: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _kind: MoneyKind = "all",
) {
  const base = `/app/${workspaceSlug}`;
  for (const page of moneyPages) {
    revalidatePath(`${base}/${page}`);
  }
}
