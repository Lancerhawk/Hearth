import type { Metadata } from "next";
import { PageHeader } from "@/components/design/page-header";
import { SectionTitle } from "@/components/design/section-title";
import { Surface } from "@/components/design/surface";
import {
  AccountsBoard,
  AddAccountButton,
} from "@/components/funds/accounts-board";
import { FundsProvider } from "@/components/funds/funds-provider";
import { TransferButton, TransferList } from "@/components/funds/transfers";
import { toIsoDate } from "@/lib/budget/iso-date";
import { loadFundsContext } from "@/lib/funds/sources";
import { prisma } from "@/lib/prisma";
import { getServerT } from "@/lib/funds/server-i18n";
import { requireMembership } from "@/lib/budget/access";
import { loadAccountsOverview } from "@/lib/funds/overview";
import { formatCurrency, toNumber } from "@/lib/money";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const { t, locale } = await getServerT();
  const { workspace } = await requireMembership(workspaceSlug);
  const [overview, funds, transfers] = await Promise.all([
    loadAccountsOverview(workspace.id),
    loadFundsContext(workspace),
    prisma.accountTransfer.findMany({
      where: { budget: { workspaceId: workspace.id } },
      include: {
        from: { select: { name: true } },
        to: { select: { name: true } },
      },
      orderBy: [{ movedOn: "desc" }, { createdAt: "desc" }],
      take: 10,
    }),
  ]);
  const money = (v: number) => formatCurrency(v, workspace.currency, locale);

  const stats = [
    ["accounts.available", "accounts.availableHint", overview.available],
    ["accounts.saved", "accounts.savedHint", overview.saved],
    ["accounts.totalHeld", "accounts.totalHint", overview.total],
  ] as const;

  return (
    <FundsProvider workspaceSlug={workspaceSlug} value={funds}>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <PageHeader
          title={t("accounts.nav")}
          description={t("fundSources.description")}
        />
        <Surface tone="emphasis" padding="none" className="p-5 sm:p-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {stats.map(([label, hint, value], i) => (
              <div
                key={label}
                className={
                  i === 2
                    ? "col-span-2 min-w-0 border-t border-hearth-moss/15 pt-4 sm:col-span-1 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4"
                    : "min-w-0"
                }
              >
                <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-hearth-moss">
                  {t(label)}
                </dt>
                <dd className="mt-1.5 font-heading text-2xl tracking-tight break-words text-hearth-ink tabular-money sm:text-3xl">
                  {money(value)}
                </dd>
                <dd className="text-xs text-hearth-ink/55">{t(hint)}</dd>
              </div>
            ))}
          </dl>
        </Surface>
        <div className="-mb-3 flex flex-wrap gap-2">
          <AddAccountButton workspaceSlug={workspaceSlug} />
          <TransferButton />
        </div>
        <AccountsBoard
          workspaceSlug={workspaceSlug}
          accounts={overview.accounts}
          currency={workspace.currency}
        />
        {transfers.length > 0 || funds.sources.length > 1 ? (
          <section className="space-y-3">
            <SectionTitle>{t("transfers.recent")}</SectionTitle>
            <TransferList
              workspaceSlug={workspaceSlug}
              currency={workspace.currency}
              items={transfers.map((tr) => ({
                id: tr.id,
                from: tr.from?.name ?? "",
                to: tr.to?.name ?? "",
                amount: toNumber(tr.amount),
                date: toIsoDate(tr.movedOn),
                note: tr.note,
              }))}
            />
          </section>
        ) : null}
      </div>
    </FundsProvider>
  );
}
