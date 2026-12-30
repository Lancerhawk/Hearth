import type { Metadata } from "next";
import {
  addSavingsAction,
  deleteEntryAction,
  updateEntryAction,
} from "@/actions/entries";
import { MonthPicker } from "@/components/budget/month-picker";
import { MoneyList } from "@/components/design/money-list";
import { PageHeader } from "@/components/design/page-header";
import {
  SavingsForm,
  type SavingsPreset,
} from "@/components/savings/savings-form";
import { SAVINGS_FLOWS, SAVINGS_TYPES } from "@/lib/funds/kinds";
import { EntryRowActions } from "@/components/entries/entry-row-actions";
import { SectionTitle } from "@/components/design/section-title";
import { SavingsHoldings } from "@/components/savings/savings-holdings";
import { SavingsSummary } from "@/components/savings/savings-summary";
import { FundsProvider } from "@/components/funds/funds-provider";
import { describeAllocations, toAllocations } from "@/lib/funds/describe";
import { loadFundsContext } from "@/lib/funds/sources";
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
  searchParams: Promise<{
    year?: string;
    month?: string;
    in?: string;
    flow?: string;
    type?: string;
  }>;
}) {
  const { workspaceSlug } = await params;
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const tr = (path: string) => t(dict, path);
  const { workspace } = await requireMembership(workspaceSlug);
  const { year, month } = parsePeriod(sp.year, sp.month);
  const { savings } = await loadSavingsForMonth(workspace.id, year, month);
  const funds = await loadFundsContext(
    workspace,
    savings.map((r) => r.id),
    { holdings: true },
  );
  const preset: SavingsPreset = {
    flow: SAVINGS_FLOWS.find((f) => f === sp.flow),
    account: sp.in,
    type: SAVINGS_TYPES.find((k) => k === sp.type),
  };
  const route = (row: (typeof savings)[number]) => {
    const where = `${row.savedIn?.name ?? tr("fundSources.unassigned")} (${tr(`savingsTypes.${row.savingsType}`)})`;
    const other =
      describeAllocations(row.allocations, {
        currency: workspace.currency,
        locale,
        unassigned: tr("fundSources.unassigned"),
      }) || tr("fundSources.unassigned");
    if (row.flow === "OPENING") {
      return `${tr("savingsFlow.tagOPENING")} · ${where}`;
    }
    if (row.flow === "WITHDRAWAL") {
      return `${tr("savingsFlow.tagWITHDRAWAL")} · ${where} → ${other}`;
    }
    const same =
      row.allocations.length === 1 &&
      row.allocations[0].fundSourceId === row.savedInId;
    return same ? where : `${other} → ${where}`;
  };
  const savingsTotal = await loadSavingsTotal(workspace.id, year, month);
  const action = addSavingsAction.bind(null, workspaceSlug, year, month);
  const upcomingTag = tr("money.upcomingTag");

  return (
    <FundsProvider workspaceSlug={workspaceSlug} value={funds}>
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

        <SavingsHoldings
          workspaceSlug={workspaceSlug}
          holdings={savingsTotal.holdings}
          currency={workspace.currency}
        />

        <SavingsForm
          key={`${sp.flow}|${sp.in}|${sp.type}`}
          action={action}
          preset={preset}
        />

        <section className="space-y-3">
          <SectionTitle>{tr("savingsFlow.activity")}</SectionTitle>
          <MoneyList
            amountTone="moss"
            emptyTitle={tr("money.noSavings")}
            emptyDescription={tr("money.noSavingsBody")}
            items={savings.map((row) => ({
              id: row.id,
              title: row.title,
              meta: `${toIsoDate(row.savedOn)}${isUpcomingDate(row.savedOn) ? ` · ${upcomingTag}` : ""} · ${route(row)} · added by ${actorLabel(row.createdBy)}`,
              amount:
                row.flow === "WITHDRAWAL" ? (
                  <span className="text-hearth-ink/70">
                    −{formatCurrency(row.amount, workspace.currency, locale)}
                  </span>
                ) : (
                  `+${formatCurrency(row.amount, workspace.currency, locale)}`
                ),
              action: (
                <EntryRowActions
                  type="savings"
                  defaults={{ date: toIsoDate(row.savedOn) }}
                  savings={{
                    entryId: row.id,
                    flow: row.flow,
                    title: row.title,
                    amount: String(toNumber(row.amount)),
                    date: toIsoDate(row.savedOn),
                    note: row.note ?? "",
                    account: row.savedInId ?? "",
                    type: row.savingsType,
                    allocations: toAllocations(row.amount, row.allocations),
                  }}
                  updateAction={updateEntryAction.bind(
                    null,
                    workspaceSlug,
                    "savings",
                    row.id,
                  )}
                  onDelete={async () => {
                    "use server";
                    return deleteEntryAction(workspaceSlug, "savings", row.id);
                  }}
                />
              ),
            }))}
          />
        </section>
      </div>
    </FundsProvider>
  );
}
