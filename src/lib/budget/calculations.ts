import { splitSavingsFlows } from "@/lib/funds/flows";
import { toNumber, type MoneyInput } from "@/lib/money";
import type { SavingsFlow } from "@/types/prisma";

export type MoneyRow = { amount: MoneyInput };
export type DatedMoneyRow = MoneyRow & { on: Date };
export type BillRow = {
  amount: MoneyInput;
  status: "PENDING" | "PAID" | "SKIPPED";
  dueDate?: Date;
};

export function sumAmounts(rows: MoneyRow[]): number {
  return rows.reduce((acc, row) => acc + toNumber(row.amount), 0);
}

export function toDateKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** True when the entry date is after today (local calendar). */
export function isUpcomingDate(on: Date, today = new Date()) {
  return toDateKey(on) > toDateKey(today);
}

/** Split dated rows into committed (on ≤ asOf) vs upcoming (on > asOf). */
export function splitByAsOf(rows: DatedMoneyRow[], asOf: Date | null) {
  if (!asOf) {
    return { committed: rows, upcoming: [] as DatedMoneyRow[] };
  }
  const key = toDateKey(asOf);
  const committed: DatedMoneyRow[] = [];
  const upcoming: DatedMoneyRow[] = [];
  for (const row of rows) {
    if (toDateKey(row.on) <= key) committed.push(row);
    else upcoming.push(row);
  }
  return { committed, upcoming };
}

/**
 * Month totals.
 * - `asOf` null: everything committed (past months / statements).
 * - `asOf` set: only money on or before that day counts in Funds/Spent/Remaining;
 *   later-dated funds and outflows stay Upcoming until that day.
 */
export function calculateBudgetSummary(input: {
  incomes: DatedMoneyRow[];
  expenses: DatedMoneyRow[];
  charges: DatedMoneyRow[];
  savings: Array<DatedMoneyRow & { flow?: SavingsFlow }>;
  bills: BillRow[];
  asOf?: Date | null;
}) {
  const asOf = input.asOf ?? null;
  // Money withdrawn from savings returns to available funds.
  const flows = splitSavingsFlows(input.savings);
  const incomes = splitByAsOf([...input.incomes, ...flows.withdrawals], asOf);
  const expenses = splitByAsOf(input.expenses, asOf);
  const charges = splitByAsOf(input.charges, asOf);
  const savings = splitByAsOf(flows.deposits, asOf);

  const totalIncome = sumAmounts(incomes.committed);
  const upcomingInflow = sumAmounts(incomes.upcoming);
  const totalExpenses = sumAmounts(expenses.committed);
  const totalCharges = sumAmounts(charges.committed);
  const totalSavings = sumAmounts(savings.committed);

  const paidBills = input.bills.filter((b) => b.status === "PAID");
  const pendingBills = input.bills.filter((b) => b.status === "PENDING");
  const skippedBills = input.bills.filter((b) => b.status === "SKIPPED");
  const totalPaidBills = sumAmounts(paidBills);

  // Pending bills due after asOf stay "upcoming obligations"; due on/before asOf stay pending-now.
  const pendingNow = asOf
    ? pendingBills.filter(
        (b) => !b.dueDate || toDateKey(b.dueDate) <= toDateKey(asOf),
      )
    : pendingBills;
  const pendingUpcoming = asOf
    ? pendingBills.filter(
        (b) => b.dueDate && toDateKey(b.dueDate) > toDateKey(asOf),
      )
    : [];

  const pendingBillsTotal = sumAmounts(pendingNow);
  const upcomingOutflow =
    sumAmounts(expenses.upcoming) +
    sumAmounts(charges.upcoming) +
    sumAmounts(savings.upcoming) +
    sumAmounts(pendingUpcoming);

  // Savings leave the available pot but are not spending.
  const totalSpent = totalExpenses + totalCharges + totalPaidBills;
  const remaining = totalIncome - totalSpent - totalSavings;
  const projectedRemaining =
    remaining + upcomingInflow - pendingBillsTotal - upcomingOutflow;
  const monthEntryCount =
    expenses.committed.length +
    charges.committed.length +
    expenses.upcoming.length +
    charges.upcoming.length;

  return {
    totalIncome,
    upcomingInflow,
    upcomingInflowCount: incomes.upcoming.length,
    totalExpenses,
    totalCharges,
    totalSavings,
    totalPaidBills,
    pendingBillsTotal,
    /** All pending bills in this month (due now or later). */
    pendingBillsCount: pendingBills.length,
    /** Skipped bills filed under this month. */
    skippedBillsCount: skippedBills.length,
    upcomingOutflow,
    upcomingCount:
      expenses.upcoming.length +
      charges.upcoming.length +
      savings.upcoming.length +
      pendingUpcoming.length +
      incomes.upcoming.length,
    totalSpent,
    remaining,
    projectedRemaining,
    monthEntryCount,
  };
}

export function daySpend(
  expenses: Array<{ amount: MoneyInput; spentOn: Date }>,
  charges: Array<{ amount: MoneyInput; chargedOn: Date }>,
  dateKey: string,
) {
  const exp = expenses.filter((e) => toDateKey(e.spentOn) === dateKey);
  const ch = charges.filter((c) => toDateKey(c.chargedOn) === dateKey);
  return {
    amount: sumAmounts(exp) + sumAmounts(ch),
    count: exp.length + ch.length,
  };
}
