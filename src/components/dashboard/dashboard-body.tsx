import Link from "next/link";
import { CounterStrip } from "@/components/budget/counter-strip";
import { AfterUpcoming } from "@/components/dashboard/after-upcoming";
import { NextMonthFunds } from "@/components/dashboard/next-month-funds";
import { RemainingHero } from "@/components/dashboard/remaining-hero";
import { TopSpendPanel } from "@/components/dashboard/top-spend-panel";
import { SectionTitle } from "@/components/design/section-title";
import { Surface } from "@/components/design/surface";
import { buttonVariants } from "@/components/ui/button";
import { buildCounterBreakdowns } from "@/lib/budget/counter-breakdowns";
import { actorLabel, toIsoDate } from "@/lib/budget/iso-date";
import { toDateKey } from "@/lib/budget/calculations";
import { loadDashboardMonth } from "@/lib/budget/load-month";
import { mapCounterBreakdownInput } from "@/lib/budget/map-counter-input";
import { currentPeriod, summaryAsOf } from "@/lib/budget/period";
import { getDictionary, t } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { isCarryover } from "@/lib/budget/carryover-key";
import { withSourceBreakdown } from "@/lib/funds/source-breakdown";
import { formatCurrency, toNumber } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { WorkspaceKind } from "@/types/prisma";
import { moneyInLabel } from "@/lib/workspace/labels";

export async function DashboardBody({
  workspaceId,
  workspaceSlug,
  currency,
  workspaceKind,
  year,
  month,
}: {
  workspaceId: string;
  workspaceSlug: string;
  currency: string;
  workspaceKind: WorkspaceKind;
  year: number;
  month: number;
}) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const tr = (path: string, vars?: Record<string, string | number>) =>
    t(dict, path, vars);
  const {
    budget,
    summary,
    upcoming,
    nextMonthFunds,
    savingsTotal,
    sourceBalances,
  } = await loadDashboardMonth(workspaceId, year, month);
  const base = `/app/${workspaceSlug}`;
  const inLabel = moneyInLabel(workspaceKind);
  const fundsLabel =
    inLabel === "Income" ? tr("counters.income") : tr("counters.funds");
  const fundsLower = fundsLabel.toLowerCase();
  const asOf = summaryAsOf(year, month);
  const asOfKey = asOf ? toDateKey(asOf) : null;
  const isCommitted = (on: Date) => !asOfKey || toDateKey(on) <= asOfKey;
  const now = currentPeriod();
  const viewingCurrent = year === now.year && month === now.month;

  // Ranking uses committed spend only (date ≤ as-of).
  const categoryTotals = new Map<string, number>();
  for (const e of budget.expenses) {
    if (!isCommitted(e.spentOn)) continue;
    const key = e.category?.name ?? "Uncategorized";
    categoryTotals.set(
      key,
      (categoryTotals.get(key) ?? 0) + toNumber(e.amount),
    );
  }
  for (const c of budget.charges) {
    if (!isCommitted(c.chargedOn)) continue;
    const key = "Charges";
    categoryTotals.set(
      key,
      (categoryTotals.get(key) ?? 0) + toNumber(c.amount),
    );
  }
  const ranking = [...categoryTotals.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  const recent = [
    ...budget.expenses
      .filter((e) => isCommitted(e.spentOn))
      .map((e) => ({
        id: e.id,
        label: e.title,
        kind: "Expense",
        amount: toNumber(e.amount),
        at: e.createdAt,
        by: actorLabel(e.createdBy),
      })),
    ...budget.incomes
      .filter((e) => isCommitted(e.earnedOn) && !isCarryover(e.note))
      .map((e) => ({
        id: e.id,
        label: e.title,
        kind: inLabel,
        amount: toNumber(e.amount),
        at: e.createdAt,
        by: actorLabel(e.createdBy),
      })),
    ...budget.charges
      .filter((c) => isCommitted(c.chargedOn))
      .map((c) => ({
        id: c.id,
        label: c.title,
        kind: "Charge",
        amount: toNumber(c.amount),
        at: c.createdAt,
        by: actorLabel(c.createdBy),
      })),
    ...budget.savings
      .filter((s) => isCommitted(s.savedOn))
      .map((s) => ({
        id: s.id,
        label: s.title,
        kind:
          s.flow === "WITHDRAWAL"
            ? tr("savingsFlow.fromSavings")
            : s.flow === "OPENING"
              ? tr("savingsFlow.tagOPENING")
              : "Savings",
        amount: toNumber(s.amount),
        at: s.createdAt,
        by: actorLabel(s.createdBy),
      })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 8);

  const progress =
    summary.totalIncome > 0
      ? Math.min(
          100,
          Math.round((summary.totalSpent / summary.totalIncome) * 100),
        )
      : 0;

  function upcomingKindLabel(kind: string) {
    if (kind === "Income") return inLabel;
    return kind;
  }

  const money = (v: number) => formatCurrency(v, currency, locale);
  const caption = [
    tr("dashboard.ofFunds", {
      amount: money(summary.totalIncome),
      label: fundsLower,
    }),
    tr("dashboard.spentSoFar", { pct: progress }),
    summary.totalSavings > 0 && summary.totalIncome > 0
      ? tr("savingsSummary.savedSoFar", {
          pct: Math.round((summary.totalSavings / summary.totalIncome) * 100),
        })
      : null,
    summary.upcomingInflow > 0
      ? tr("dashboard.expectedFunds", {
          amount: money(summary.upcomingInflow),
          label: fundsLower,
        })
      : null,
    summary.upcomingOutflow > 0
      ? tr("dashboard.upcomingSpend", {
          amount: money(summary.upcomingOutflow),
        })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const breakdowns = withSourceBreakdown(
    buildCounterBreakdowns(
      mapCounterBreakdownInput({
        moneyInLabel: inLabel,
        asOf,
        incomes: budget.incomes,
        expenses: budget.expenses,
        charges: budget.charges,
        savings: budget.savings,
        billInstances: budget.billInstances,
        savingsHistory: savingsTotal.rows,
      }),
    ),
    sourceBalances,
    budget.incomes,
    [...budget.expenses, ...budget.charges, ...budget.billInstances],
    budget.savings,
    savingsTotal.rows,
  );

  return (
    <div className="flex flex-col gap-8">
      <RemainingHero
        remaining={summary.remaining}
        income={summary.totalIncome}
        spent={summary.totalSpent}
        saved={summary.totalSavings}
        caption={caption}
        balances={sourceBalances}
        currency={currency}
        locale={locale}
        fundsHref={`${base}/accounts`}
      />

      <CounterStrip
        currency={currency}
        income={summary.totalIncome}
        spent={summary.totalSpent}
        savings={savingsTotal.total}
        remaining={summary.remaining}
        entryCount={summary.monthEntryCount}
        pendingBills={summary.pendingBillsCount}
        skippedBills={summary.skippedBillsCount}
        upcoming={summary.upcomingOutflow}
        expectedFunds={summary.upcomingInflow}
        moneyInLabel={inLabel}
        showRemaining={false}
        breakdowns={breakdowns}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Surface tone="quiet">
          <TopSpendPanel
            rows={ranking}
            currency={currency}
            totalSpent={summary.totalSpent}
          />
        </Surface>

        <Surface tone="quiet">
          <SectionTitle>{tr("dashboard.upcoming")}</SectionTitle>
          <p className="mt-1 text-xs text-hearth-ink/50">
            {tr("dashboard.upcomingHint")}
          </p>
          <ul className="mt-4 space-y-3">
            {upcoming.length === 0 ? (
              <li className="text-sm text-hearth-ink/55">
                {tr("dashboard.nothingScheduled")}
              </li>
            ) : (
              upcoming.map((row) => (
                <li
                  key={`${row.kind}-${row.id}`}
                  className="flex justify-between gap-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium text-hearth-ink">
                      {row.title}
                    </span>
                    <span className="text-hearth-ink/50">
                      {" "}
                      · {upcomingKindLabel(row.kind).toLowerCase()} ·{" "}
                      {toIsoDate(row.on)}
                      {row.meta ? ` · ${row.meta}` : ""}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-heading tabular-money",
                      row.kind === "Income"
                        ? "text-hearth-ember"
                        : "text-hearth-ink",
                    )}
                  >
                    {row.kind === "Income" ? "+" : ""}
                    {formatCurrency(toNumber(row.amount), currency, locale)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </Surface>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Surface tone="quiet">
          <AfterUpcoming
            currency={currency}
            remaining={summary.remaining}
            stillAhead={summary.pendingBillsTotal + summary.upcomingOutflow}
            expectedIn={summary.upcomingInflow}
            projectedRemaining={summary.projectedRemaining}
            moneyInLabel={inLabel}
            billsHref={`${base}/bills`}
          />
        </Surface>

        {viewingCurrent ? (
          <Surface tone="quiet">
            <NextMonthFunds
              currency={currency}
              moneyInLabel={inLabel}
              label={nextMonthFunds.label}
              year={nextMonthFunds.year}
              month={nextMonthFunds.month}
              amount={nextMonthFunds.amount}
              count={nextMonthFunds.count}
              leftoverHint={Math.max(0, summary.remaining)}
              rows={nextMonthFunds.rows}
              href={`${base}/income`}
            />
          </Surface>
        ) : (
          <Surface tone="quiet">
            <SectionTitle>{tr("dashboard.recentActivity")}</SectionTitle>
            <ul className="mt-4 space-y-3">
              {recent.length === 0 ? (
                <li className="text-sm text-hearth-ink/55">
                  {tr("dashboard.nothingCommitted")}
                </li>
              ) : (
                recent.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap justify-between gap-2 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-hearth-ink">
                        {row.label}
                      </span>
                      <span className="text-hearth-ink/50">
                        {" "}
                        · {row.kind} · {row.by}
                      </span>
                    </span>
                    <span className="font-heading tabular-money text-hearth-ink">
                      {formatCurrency(row.amount, currency, locale)}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </Surface>
        )}
      </div>

      {viewingCurrent ? (
        <Surface tone="quiet">
          <SectionTitle>{tr("dashboard.recentActivity")}</SectionTitle>
          <ul className="mt-4 space-y-3">
            {recent.length === 0 ? (
              <li className="text-sm text-hearth-ink/55">
                {tr("dashboard.nothingCommitted")}
              </li>
            ) : (
              recent.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap justify-between gap-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium text-hearth-ink">
                      {row.label}
                    </span>
                    <span className="text-hearth-ink/50">
                      {" "}
                      · {row.kind} · {row.by}
                    </span>
                  </span>
                  <span className="font-heading tabular-money text-hearth-ink">
                    {formatCurrency(row.amount, currency, locale)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </Surface>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Link
          href={`${base}/month`}
          className={cn(buttonVariants({ size: "lg" }))}
        >
          {tr("dashboard.openCalendar")}
        </Link>
        <Link
          href={`${base}/statements/preview?year=${year}&month=${month}`}
          className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
        >
          {tr("dashboard.exportStatement")}
        </Link>
      </div>
    </div>
  );
}
