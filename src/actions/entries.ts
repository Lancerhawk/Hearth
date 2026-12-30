"use server";

import { requireMembership, requireUser } from "@/lib/budget/access";
import {
  ensureMonthlyBudget,
  parsePeriod,
  periodFromDate,
  summaryAsOf,
} from "@/lib/budget/period";
import { revalidateMoneyPaths } from "@/lib/budget/revalidate-money";
import { intlLocale, type Locale } from "@/i18n/config";
import { getDictionary, t } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { createNotification } from "@/lib/notifications/create";
import { calculateBudgetSummary } from "@/lib/budget/calculations";
import { isCarryover } from "@/lib/budget/carryover-key";
import { tryGuardedWrite } from "@/lib/funds/guard";
import { resolveIncomeSource } from "@/lib/funds/resolve-source";
import { getServerT } from "@/lib/funds/server-i18n";
import { saveOutflow } from "@/lib/funds/save-outflow";
import {
  deleteSavings,
  readSavingsTarget,
  saveSavings,
} from "@/lib/funds/save-savings";
import { prisma } from "@/lib/prisma";
import { moneyEntrySchema } from "@/lib/validators/entries";

export type EntryActionState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[]>;
};

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  return year < 2000 || year > 2100 ? null : d;
}

function monthLabel(year: number, month: number, locale: Locale) {
  return new Date(year, month - 1, 1).toLocaleString(intlLocale(locale), {
    month: "long",
    year: "numeric",
  });
}

async function savedMessage(
  kindKey:
    | "system.expenseAdded"
    | "system.incomeAdded"
    | "system.savingsAdded"
    | "system.chargeAdded",
  kindLabel: string,
  viewYear: number,
  viewMonth: number,
  date: Date,
) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const { year, month } = periodFromDate(date);
  if (year === viewYear && month === viewMonth) {
    return t(dict, kindKey);
  }
  return t(dict, "system.savedToMonth", {
    kind: kindLabel,
    month: monthLabel(year, month, locale),
  });
}

async function maybeBudgetLow(
  workspaceId: string,
  workspaceSlug: string,
  budgetId: string,
) {
  const budget = await prisma.monthlyBudget.findUnique({
    where: { id: budgetId },
    include: {
      incomes: true,
      expenses: true,
      charges: true,
      savings: true,
      billInstances: true,
    },
  });
  if (!budget) return;
  const summary = calculateBudgetSummary({
    incomes: budget.incomes.map((i) => ({
      amount: i.amount,
      on: i.earnedOn,
    })),
    expenses: budget.expenses.map((e) => ({
      amount: e.amount,
      on: e.spentOn,
    })),
    charges: budget.charges.map((c) => ({
      amount: c.amount,
      on: c.chargedOn,
    })),
    savings: budget.savings.map((s) => ({
      amount: s.amount,
      flow: s.flow,
      on: s.savedOn,
    })),
    bills: budget.billInstances,
    asOf: summaryAsOf(budget.year, budget.month),
  });
  if (summary.totalIncome <= 0) return;
  if (summary.remaining >= summary.totalIncome * 0.15) return;

  const members = await prisma.workspaceMembership.findMany({
    where: { workspaceId },
    select: { userId: true },
  });
  await prisma.notification.createMany({
    data: members.map((m) => ({
      userId: m.userId,
      workspaceId,
      type: "BUDGET_LOW" as const,
      title: "Budget running low",
      body: `Remaining is under 15% of income for this month.`,
      href: `/app/${workspaceSlug}/dashboard`,
    })),
  });
}

export async function addExpenseAction(
  workspaceSlug: string,
  year: number,
  month: number,
  _prev: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  const { workspace, user } = await requireMembership(workspaceSlug);
  const parsed = moneyEntrySchema.safeParse({
    title: formData.get("title"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || "",
    categoryId: formData.get("categoryId") || "",
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      error: "Please fix the highlighted fields.",
    };
  }
  const spentOn = parseDate(parsed.data.date);
  if (!spentOn) return { error: "Invalid date." };

  const period = periodFromDate(spentOn);
  const budget = await ensureMonthlyBudget(
    workspace.id,
    period.year,
    period.month,
  );
  const limitError = await saveOutflow({
    workspace,
    kind: "expense",
    budgetId: budget.id,
    date: spentOn,
    data: parsed.data,
    formData,
    target: { createdById: user.id },
  });
  if (limitError) return { error: limitError };
  await maybeBudgetLow(workspace.id, workspaceSlug, budget.id);
  revalidateMoneyPaths(workspaceSlug, "expense");
  return {
    success: await savedMessage(
      "system.expenseAdded",
      "Expense",
      year,
      month,
      spentOn,
    ),
  };
}

export async function addIncomeAction(
  workspaceSlug: string,
  year: number,
  month: number,
  _prev: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  const { workspace, user } = await requireMembership(workspaceSlug);
  const parsed = moneyEntrySchema.safeParse({
    title: formData.get("title"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || "",
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      error: "Please fix the highlighted fields.",
    };
  }
  const earnedOn = parseDate(parsed.data.date);
  if (!earnedOn) return { error: "Invalid date." };
  const period = periodFromDate(earnedOn);
  const budget = await ensureMonthlyBudget(
    workspace.id,
    period.year,
    period.month,
  );
  const source = await resolveIncomeSource(
    workspace.id,
    formData.get("fundSourceId"),
  );
  if ("error" in source) {
    const { t: tr } = await getServerT();
    return { error: tr(source.error) };
  }
  if (isCarryover(parsed.data.note)) {
    const { t: tr } = await getServerT();
    return { error: tr("spendLimits.invalidNote") };
  }
  await prisma.incomeEntry.create({
    data: {
      fundSourceId: source.id,
      title: parsed.data.title,
      amount: parsed.data.amount,
      earnedOn,
      note: parsed.data.note || null,
      budgetId: budget.id,
      createdById: user.id,
    },
  });
  revalidateMoneyPaths(workspaceSlug, "income");
  return {
    success: await savedMessage(
      "system.incomeAdded",
      "Entry",
      year,
      month,
      earnedOn,
    ),
  };
}

export async function addSavingsAction(
  workspaceSlug: string,
  year: number,
  month: number,
  _prev: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  const { workspace, user } = await requireMembership(workspaceSlug);
  const parsed = moneyEntrySchema.safeParse({
    title: formData.get("title"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || "",
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      error: "Please fix the highlighted fields.",
    };
  }
  const savedOn = parseDate(parsed.data.date);
  if (!savedOn) return { error: "Invalid date." };
  const period = periodFromDate(savedOn);
  const budget = await ensureMonthlyBudget(
    workspace.id,
    period.year,
    period.month,
  );
  const limitError = await saveSavings({
    workspace,
    budgetId: budget.id,
    date: savedOn,
    data: parsed.data,
    formData,
    target: { createdById: user.id },
  });
  if (limitError) return { error: limitError };
  const flow = readSavingsTarget(formData).data?.flow ?? "DEPOSIT";
  if (flow === "DEPOSIT") {
    await maybeBudgetLow(workspace.id, workspaceSlug, budget.id);
  }
  revalidateMoneyPaths(workspaceSlug, "savings");
  if (flow !== "DEPOSIT") {
    const { t: tr } = await getServerT();
    return { success: tr(`savingsFlow.done${flow}`) };
  }
  return {
    success: await savedMessage(
      "system.savingsAdded",
      "Savings",
      year,
      month,
      savedOn,
    ),
  };
}

export async function addChargeAction(
  workspaceSlug: string,
  year: number,
  month: number,
  _prev: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  const { workspace, user } = await requireMembership(workspaceSlug);
  const parsed = moneyEntrySchema.safeParse({
    title: formData.get("title"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || "",
    categoryId: formData.get("categoryId") || "",
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      error: "Please fix the highlighted fields.",
    };
  }
  const chargedOn = parseDate(parsed.data.date);
  if (!chargedOn) return { error: "Invalid date." };
  const period = periodFromDate(chargedOn);
  const budget = await ensureMonthlyBudget(
    workspace.id,
    period.year,
    period.month,
  );
  const limitError = await saveOutflow({
    workspace,
    kind: "charge",
    budgetId: budget.id,
    date: chargedOn,
    data: parsed.data,
    formData,
    target: { createdById: user.id },
  });
  if (limitError) return { error: limitError };
  await maybeBudgetLow(workspace.id, workspaceSlug, budget.id);
  revalidateMoneyPaths(workspaceSlug, "charge");
  return {
    success: await savedMessage(
      "system.chargeAdded",
      "Charge",
      year,
      month,
      chargedOn,
    ),
  };
}

export type EntryKind = "expense" | "income" | "savings" | "charge";

async function assertEntryInWorkspace(
  type: EntryKind,
  id: string,
  workspaceId: string,
) {
  if (type === "expense") {
    const row = await prisma.expenseEntry.findUnique({
      where: { id },
      include: { budget: { select: { workspaceId: true, id: true } } },
    });
    if (!row || row.budget.workspaceId !== workspaceId) return null;
    return row.budget.id;
  }
  if (type === "income") {
    const row = await prisma.incomeEntry.findUnique({
      where: { id },
      include: { budget: { select: { workspaceId: true, id: true } } },
    });
    if (!row || row.budget.workspaceId !== workspaceId) return null;
    return row.budget.id;
  }
  if (type === "savings") {
    const row = await prisma.savingsEntry.findUnique({
      where: { id },
      include: { budget: { select: { workspaceId: true, id: true } } },
    });
    if (!row || row.budget.workspaceId !== workspaceId) return null;
    return row.budget.id;
  }
  const row = await prisma.chargeEntry.findUnique({
    where: { id },
    include: { budget: { select: { workspaceId: true, id: true } } },
  });
  if (!row || row.budget.workspaceId !== workspaceId) return null;
  return row.budget.id;
}

export async function updateEntryAction(
  workspaceSlug: string,
  type: EntryKind,
  id: string,
  _prev: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  const { workspace } = await requireMembership(workspaceSlug);
  const parsed = moneyEntrySchema.safeParse({
    title: formData.get("title"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || "",
    categoryId: formData.get("categoryId") || "",
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      error: "Please fix the highlighted fields.",
    };
  }
  const onDate = parseDate(parsed.data.date);
  if (!onDate) return { error: "Invalid date." };

  const existingBudgetId = await assertEntryInWorkspace(type, id, workspace.id);
  if (!existingBudgetId) return { error: "Entry not found." };

  const period = periodFromDate(onDate);
  const budget = await ensureMonthlyBudget(
    workspace.id,
    period.year,
    period.month,
  );

  if (type === "expense") {
    const limitError = await saveOutflow({
      workspace,
      kind: "expense",
      budgetId: budget.id,
      date: onDate,
      data: parsed.data,
      formData,
      target: { id },
    });
    if (limitError) return { error: limitError };
  } else if (type === "income") {
    const { t: tr } = await getServerT();
    const existing = await prisma.incomeEntry.findUniqueOrThrow({
      where: { id },
      select: { note: true, fundSourceId: true },
    });
    if (isCarryover(existing.note)) {
      return { error: tr("fundSources.carryoverLocked") };
    }
    const source = await resolveIncomeSource(
      workspace.id,
      formData.get("fundSourceId"),
      existing.fundSourceId,
    );
    if ("error" in source) return { error: tr(source.error) };
    if (isCarryover(parsed.data.note)) {
      return { error: tr("spendLimits.invalidNote") };
    }
    const res = await tryGuardedWrite(workspace, "income", ({ db }) =>
      db.incomeEntry.update({
        where: { id },
        data: {
          fundSourceId: source.id,
          title: parsed.data.title,
          amount: parsed.data.amount,
          earnedOn: onDate,
          note: parsed.data.note || null,
          budgetId: budget.id,
        },
      }),
    );
    if (!res.ok) return { error: res.error };
  } else if (type === "savings") {
    const limitError = await saveSavings({
      workspace,
      budgetId: budget.id,
      date: onDate,
      data: parsed.data,
      formData,
      target: {
        id,
        flow: (
          await prisma.savingsEntry.findUniqueOrThrow({
            where: { id },
            select: { flow: true },
          })
        ).flow,
      },
    });
    if (limitError) return { error: limitError };
  } else {
    const limitError = await saveOutflow({
      workspace,
      kind: "charge",
      budgetId: budget.id,
      date: onDate,
      data: parsed.data,
      formData,
      target: { id },
    });
    if (limitError) return { error: limitError };
  }

  if (type !== "income") {
    await maybeBudgetLow(workspace.id, workspaceSlug, budget.id);
  }
  const kind =
    type === "expense"
      ? "expense"
      : type === "income"
        ? "income"
        : type === "savings"
          ? "savings"
          : "charge";
  revalidateMoneyPaths(workspaceSlug, kind);
  const dict = await getDictionary(await getLocale());
  return { success: t(dict, "system.updated") };
}

export async function deleteEntryAction(
  workspaceSlug: string,
  type: EntryKind,
  id: string,
): Promise<EntryActionState | void> {
  const { workspace } = await requireMembership(workspaceSlug);
  const budgetId = await assertEntryInWorkspace(type, id, workspace.id);
  if (!budgetId) return;

  if (type === "expense") await prisma.expenseEntry.delete({ where: { id } });
  if (type === "income") {
    const existing = await prisma.incomeEntry.findUnique({
      where: { id },
      select: { note: true },
    });
    if (isCarryover(existing?.note)) {
      const { t: tr } = await getServerT();
      return { error: tr("fundSources.carryoverLocked") };
    }
    const res = await tryGuardedWrite(workspace, "income", ({ db }) =>
      db.incomeEntry.delete({ where: { id } }),
    );
    if (!res.ok) return { error: res.error };
  }
  if (type === "savings") {
    const row = await prisma.savingsEntry.findUnique({
      where: { id },
      select: { flow: true },
    });
    if (!row) return;
    const error = await deleteSavings(workspace, id, row.flow);
    if (error) return { error };
  }
  if (type === "charge") await prisma.chargeEntry.delete({ where: { id } });
  const kind =
    type === "expense"
      ? "expense"
      : type === "income"
        ? "income"
        : type === "savings"
          ? "savings"
          : "charge";
  revalidateMoneyPaths(workspaceSlug, kind);
}

export async function getPeriodFromSearch(searchParams: {
  year?: string;
  month?: string;
}) {
  return parsePeriod(searchParams.year, searchParams.month);
}

// silence unused in some builds
void requireUser;
void createNotification;
