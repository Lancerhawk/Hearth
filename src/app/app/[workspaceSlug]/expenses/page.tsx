import type { Metadata } from "next";
import {
  addExpenseAction,
  deleteEntryAction,
  updateEntryAction,
} from "@/actions/entries";
import { MonthPicker } from "@/components/budget/month-picker";
import { PageHeader } from "@/components/design/page-header";
import { EntryForm } from "@/components/entries/entry-form";
import { EntryRowActions } from "@/components/entries/entry-row-actions";
import { ExpensesExplorer } from "@/components/expenses/expenses-explorer";
import { FundsProvider } from "@/components/funds/funds-provider";
import { describeAllocations, toAllocations } from "@/lib/funds/describe";
import { loadFundsContext } from "@/lib/funds/sources";
import { requireMembership } from "@/lib/budget/access";
import { isUpcomingDate } from "@/lib/budget/calculations";
import { actorLabel, toIsoDate } from "@/lib/budget/iso-date";
import { loadExpensesForMonth } from "@/lib/budget/load-month";
import { parsePeriod } from "@/lib/budget/period";
import { getDictionary, t } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { formatCurrency, toNumber } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<{ year?: string; month?: string; member?: string }>;
}) {
  const { workspaceSlug } = await params;
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const tr = (path: string) => t(dict, path);
  const { workspace } = await requireMembership(workspaceSlug);
  const { year, month } = parsePeriod(sp.year, sp.month);
  const { expenses } = await loadExpensesForMonth(workspace.id, year, month);
  const funds = await loadFundsContext(
    workspace,
    expenses.map((r) => r.id),
  );
  const paidFrom = (rows: (typeof expenses)[number]["allocations"]) => {
    const text = describeAllocations(rows, {
      currency: workspace.currency,
      locale,
      unassigned: tr("fundSources.unassigned"),
    });
    return text ? ` · ${text}` : "";
  };
  const categories = await prisma.category.findMany({
    where: { workspaceId: workspace.id, type: "EXPENSE" },
    orderBy: { name: "asc" },
  });
  const members = await prisma.workspaceMembership.findMany({
    where: { workspaceId: workspace.id },
    include: { user: true },
  });

  const memberFilter = sp.member?.trim() || "";
  const action = addExpenseAction.bind(null, workspaceSlug, year, month);
  const base = `/app/${workspaceSlug}/expenses`;
  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));
  const upcomingTag = tr("money.upcomingTag");

  return (
    <FundsProvider workspaceSlug={workspaceSlug} value={funds}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <PageHeader
          title={tr("money.expensesTitle")}
          description={tr("money.expensesDescription")}
          trailing={<MonthPicker basePath={base} year={year} month={month} />}
        />

        <EntryForm
          kind="expense"
          action={action}
          categories={categoryOptions}
          defaultDate={toIsoDate()}
          showCategory
          submitLabel={tr("money.addExpense")}
        />

        <ExpensesExplorer
          key={`${year}-${month}`}
          base={base}
          year={year}
          month={month}
          initialMember={memberFilter}
          members={members.map((m) => ({
            userId: m.userId,
            label: m.user.name ?? m.user.email,
          }))}
          items={expenses.map((row) => ({
            id: row.id,
            title: row.title,
            meta: `${toIsoDate(row.spentOn)}${row.category ? ` · ${row.category.name}` : ""}${isUpcomingDate(row.spentOn) ? ` · ${upcomingTag}` : ""}${paidFrom(row.allocations)} · added by ${actorLabel(row.createdBy)}`,
            amount: formatCurrency(row.amount, workspace.currency, locale),
            createdById: row.createdById,
            action: (
              <EntryRowActions
                type="expense"
                showCategory
                categories={categoryOptions}
                defaults={{
                  title: row.title,
                  amount: String(toNumber(row.amount)),
                  date: toIsoDate(row.spentOn),
                  note: row.note ?? "",
                  entryId: row.id,
                  allocations: toAllocations(row.amount, row.allocations),
                  categoryId: row.categoryId ?? "",
                }}
                updateAction={updateEntryAction.bind(
                  null,
                  workspaceSlug,
                  "expense",
                  row.id,
                )}
                onDelete={async () => {
                  "use server";
                  await deleteEntryAction(workspaceSlug, "expense", row.id);
                }}
              />
            ),
          }))}
        />
      </div>
    </FundsProvider>
  );
}
