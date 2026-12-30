import type { FundSourceKind, SavingsFlow, SavingsType } from "@/types/prisma";

export const EVERYDAY_KINDS = ["BANK", "CASH", "WALLET", "OTHER"] as const;
export const INVESTMENT_KINDS = [
  "FIXED_DEPOSIT",
  "RECURRING_DEPOSIT",
  "STOCKS",
  "MUTUAL_FUND",
  "PROVIDENT_FUND",
  "GOLD",
] as const;
export const ACCOUNT_KINDS = [...EVERYDAY_KINDS, ...INVESTMENT_KINDS] as const;
export const SAVINGS_TYPES = [
  "REGULAR",
  ...INVESTMENT_KINDS,
  "OTHER",
] as const satisfies readonly SavingsType[];
export const SAVINGS_FLOWS = [
  "DEPOSIT",
  "WITHDRAWAL",
  "OPENING",
] as const satisfies readonly SavingsFlow[];

export function isInvestmentKind(kind: FundSourceKind | null | undefined) {
  return (INVESTMENT_KINDS as readonly string[]).includes(kind ?? "");
}

/** The savings type an account implies, if it is a dedicated investment. */
export function impliedSavingsType(
  kind: FundSourceKind | null | undefined,
): SavingsType | null {
  return isInvestmentKind(kind) ? (kind as SavingsType) : null;
}

/** English labels for statements, which are not localized. */
export const SAVINGS_TYPE_LABELS: Record<SavingsType, string> = {
  REGULAR: "Savings",
  FIXED_DEPOSIT: "Fixed deposit",
  RECURRING_DEPOSIT: "Recurring deposit",
  STOCKS: "Stocks",
  MUTUAL_FUND: "Mutual fund",
  PROVIDENT_FUND: "PF / PPF",
  GOLD: "Gold",
  OTHER: "Other savings",
};
