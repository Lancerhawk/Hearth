import type { Metadata } from "next";
import {
  addSavingsAction,
  deleteEntryAction,
  updateEntryAction,
} from "@/actions/entries";
import { MonthPicker } from "@/components/budget/month-picker";
import { MoneyList } from "@/components/design/money-list";
import { PageHeader } from "@/components/design/page-header";
import { EntryForm } from "@/components/entries/entry-form";
import { EntryRowActions } from "@/components/entries/entry-row-actions";
import { SavingsSummary } from "@/components/savings/savings-summary";
import { requireMembership } from "@/lib/budget/access";
import { isUpcomingDate } from "@/lib/budget/calculations";
import { actorLabel, toIsoDate } from "@/lib/budget/iso-date";
import { loadSavingsForMonth } from "@/lib/budget/load-month";
import { parsePeriod } from "@/lib/budget/period";
import { loadSavingsTotal } from "@/lib/budget/savings-total";
import { getDictionary, t } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { formatCurrency, toNumber } from "@/lib/money";

export const metadata: Metadata = { title: "Savings" };

export default async function SavingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const { workspaceSlug } = await params;
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const tr = (path: string) => t(dict, path);
  const { workspace } = await requireMembership(workspaceSlug);
  const { year, month } = parsePeriod(sp.year, sp.month);
  const { savings } = await loadSavingsForMonth(workspace.id, year, month);
  const savingsTotal = await loadSavingsTotal(workspace.id, year, month);
  const action = addSavingsAction.bind(null, workspaceSlug, year, month);
  const upcomingTag = tr("money.upcomingTag");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <PageHeader
        title={tr("money.savingsTitle")}
        description={tr("savingsSummary.pageDescription")}
        trailing={
          <MonthPicker
            basePath={`/app/${workspaceSlug}/savings`}
            year={year}
            month={month}
          />
        }
      />

      <SavingsSummary
        savings={savingsTotal}
        currency={workspace.currency}
        locale={locale}
      />

      <EntryForm
        action={action}
        defaultDate={toIsoDate()}
        submitLabel={tr("money.addSavings")}
      />

      <MoneyList
        amountTone="moss"
        emptyTitle={tr("money.noSavings")}
        emptyDescription={tr("money.noSavingsBody")}
        items={savings.map((row) => ({
          id: row.id,
          title: row.title,
          meta: `${toIsoDate(row.savedOn)}${isUpcomingDate(row.savedOn) ? ` · ${upcomingTag}` : ""} · added by ${actorLabel(row.createdBy)}`,
          amount: formatCurrency(row.amount, workspace.currency, locale),
          action: (
            <EntryRowActions
              type="savings"
              defaults={{
                title: row.title,
                amount: String(toNumber(row.amount)),
                date: toIsoDate(row.savedOn),
                note: row.note ?? "",
              }}
              updateAction={updateEntryAction.bind(
                null,
                workspaceSlug,
                "savings",
                row.id,
              )}
              onDelete={async () => {
                "use server";
                await deleteEntryAction(workspaceSlug, "savings", row.id);
              }}
            />
          ),
        }))}
      />
    </div>
  );
}
