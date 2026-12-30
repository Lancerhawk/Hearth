import type { Metadata } from "next";
import {
  addChargeAction,
  deleteEntryAction,
  updateEntryAction,
} from "@/actions/entries";
import { MonthPicker } from "@/components/budget/month-picker";
import { MoneyList } from "@/components/design/money-list";
import { PageHeader } from "@/components/design/page-header";
import { EntryForm } from "@/components/entries/entry-form";
import { EntryRowActions } from "@/components/entries/entry-row-actions";
import { FundsProvider } from "@/components/funds/funds-provider";
import { describeAllocations, toAllocations } from "@/lib/funds/describe";
import { loadFundsContext } from "@/lib/funds/sources";
import { requireMembership } from "@/lib/budget/access";
import { isUpcomingDate } from "@/lib/budget/calculations";
import { actorLabel, toIsoDate } from "@/lib/budget/iso-date";
import { loadChargesForMonth } from "@/lib/budget/load-month";
import { parsePeriod } from "@/lib/budget/period";
import { getDictionary, t } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { formatCurrency, toNumber } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Charges" };

export default async function ChargesPage({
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
  const { charges } = await loadChargesForMonth(workspace.id, year, month);
  const funds = await loadFundsContext(
    workspace,
    charges.map((r) => r.id),
  );
  const paidFrom = (rows: (typeof charges)[number]["allocations"]) => {
    const text = describeAllocations(rows, {
      currency: workspace.currency,
      locale,
      unassigned: tr("fundSources.unassigned"),
    });
    return text ? ` · ${text}` : "";
  };
  const categories = await prisma.category.findMany({
    where: { workspaceId: workspace.id, type: { in: ["CHARGE", "EXPENSE"] } },
    orderBy: { name: "asc" },
  });
  const action = addChargeAction.bind(null, workspaceSlug, year, month);
  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));
  const upcomingTag = tr("money.upcomingTag");

  return (
    <FundsProvider workspaceSlug={workspaceSlug} value={funds}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <PageHeader
          title={tr("money.chargesTitle")}
          description={tr("money.chargesDescription")}
          trailing={
            <MonthPicker
              basePath={`/app/${workspaceSlug}/charges`}
              year={year}
              month={month}
            />
          }
        />

        <EntryForm
          kind="charge"
          action={action}
          categories={categoryOptions}
          defaultDate={toIsoDate()}
          showCategory
          submitLabel={tr("money.addCharge")}
        />

        <MoneyList
          emptyTitle={tr("money.noCharges")}
          emptyDescription={tr("money.noChargesBody")}
          items={charges.map((row) => ({
            id: row.id,
            title: row.title,
            meta: `${toIsoDate(row.chargedOn)}${row.category ? ` · ${row.category.name}` : ""}${isUpcomingDate(row.chargedOn) ? ` · ${upcomingTag}` : ""}${paidFrom(row.allocations)} · added by ${actorLabel(row.createdBy)}`,
            amount: formatCurrency(row.amount, workspace.currency, locale),
            action: (
              <EntryRowActions
                type="charge"
                showCategory
                categories={categoryOptions}
                defaults={{
                  title: row.title,
                  amount: String(toNumber(row.amount)),
                  date: toIsoDate(row.chargedOn),
                  note: row.note ?? "",
                  entryId: row.id,
                  allocations: toAllocations(row.amount, row.allocations),
                  categoryId: row.categoryId ?? "",
                }}
                updateAction={updateEntryAction.bind(
                  null,
                  workspaceSlug,
                  "charge",
                  row.id,
                )}
                onDelete={async () => {
                  "use server";
                  await deleteEntryAction(workspaceSlug, "charge", row.id);
                }}
              />
            ),
          }))}
        />
      </div>
    </FundsProvider>
  );
}
