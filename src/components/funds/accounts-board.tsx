"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Archive, Pencil, PiggyBank, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  removeFundSourceAction,
  restoreFundSourceAction,
} from "@/actions/fund-sources";
import { EmptyHint } from "@/components/design/empty-hint";
import { SectionTitle } from "@/components/design/section-title";
import { Surface } from "@/components/design/surface";
import { FundSourceDialog } from "@/components/funds/fund-source-dialog";
import { SourceIcon } from "@/components/funds/source-ui";
import { useLocale } from "@/components/i18n/locale-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import type { AccountOverview } from "@/lib/funds/overview";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

export function AddAccountButton({ workspaceSlug }: { workspaceSlug: string }) {
  const { t } = useLocale();
  return (
    <FundSourceDialog
      workspaceSlug={workspaceSlug}
      trigger={
        <Button type="button">
          <Plus />
          {t("fundSources.add")}
        </Button>
      }
    />
  );
}

export function AccountsBoard({
  workspaceSlug,
  accounts,
  currency,
}: {
  workspaceSlug: string;
  accounts: AccountOverview[];
  currency: string;
}) {
  const { t, locale } = useLocale();
  const [pending, start] = useTransition();
  const money = (v: number) => formatCurrency(v, currency, locale);

  const run = (fn: () => Promise<{ error?: string; success?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.error) toast.error(res.error);
      else toast.success(res.success);
    });

  if (accounts.length === 0) {
    return (
      <EmptyHint
        title={t("fundSources.title")}
        description={t("fundSources.empty")}
      />
    );
  }

  const groups: Array<[string, AccountOverview[]]> = [
    [
      "accounts.everyday",
      accounts.filter((a) => !a.isArchived && !a.savingsOnly),
    ],
    [
      "accounts.investments",
      accounts.filter((a) => !a.isArchived && a.savingsOnly),
    ],
    ["accounts.archivedGroup", accounts.filter((a) => a.isArchived)],
  ];

  return (
    <div className="flex flex-col gap-8">
      {groups
        .filter(([, list]) => list.length > 0)
        .map(([label, list]) => (
          <section key={label} className="space-y-3">
            <SectionTitle>{t(label)}</SectionTitle>
            <ul className="grid gap-3 sm:grid-cols-2">
              {list.map((a) => {
                const name = a.name || t("fundSources.unassigned");
                return (
                  <li key={a.id || "none"} className="min-w-0">
                    <Surface
                      className={cn(
                        "flex h-full flex-col gap-4 p-4 sm:p-5",
                        a.isArchived && "opacity-65",
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-hearth-moss/10 text-hearth-moss">
                          <SourceIcon kind={a.kind} className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium break-words text-hearth-ink">
                            {name}
                          </p>
                          <p className="text-xs text-hearth-ink/55">
                            {[
                              a.kind ? t(`fundSources.kind${a.kind}`) : null,
                              a.holder,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        {a.kind ? (
                          <div className="-mr-1.5 -mt-1 flex shrink-0">
                            <FundSourceDialog
                              workspaceSlug={workspaceSlug}
                              source={{ ...a, kind: a.kind }}
                              triggerLabel={`${t("common.edit")} ${name}`}
                              trigger={
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                >
                                  <Pencil />
                                </Button>
                              }
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={pending}
                              aria-label={`${t(a.isArchived ? "fundSources.restore" : "fundSources.archive")} ${name}`}
                              title={t(
                                a.isArchived
                                  ? "fundSources.restore"
                                  : "fundSources.archive",
                              )}
                              onClick={() =>
                                run(() =>
                                  a.isArchived
                                    ? restoreFundSourceAction(
                                        workspaceSlug,
                                        a.id,
                                      )
                                    : removeFundSourceAction(
                                        workspaceSlug,
                                        a.id,
                                      ),
                                )
                              }
                            >
                              {a.isArchived ? <RotateCcw /> : <Archive />}
                            </Button>
                          </div>
                        ) : null}
                      </div>

                      <dl className="grid grid-cols-2 gap-3">
                        {!a.savingsOnly || a.available !== 0 ? (
                          <div className="min-w-0">
                            <dt className="text-xs text-hearth-ink/55">
                              {t("accounts.available")}
                            </dt>
                            <dd
                              className={cn(
                                "font-heading text-xl tracking-tight break-words tabular-money",
                                a.available < 0
                                  ? "text-destructive"
                                  : "text-hearth-ink",
                              )}
                            >
                              {money(a.available)}
                            </dd>
                          </div>
                        ) : null}
                        <div className="min-w-0">
                          <dt className="text-xs text-hearth-ink/55">
                            {t("accounts.saved")}
                          </dt>
                          <dd className="font-heading text-xl tracking-tight break-words text-hearth-moss tabular-money">
                            {money(a.saved)}
                          </dd>
                        </div>
                      </dl>

                      {a.holdings.length > 0 ? (
                        <ul className="space-y-1.5 border-t border-border/60 pt-3">
                          {a.holdings.map((h) => (
                            <li
                              key={h.type}
                              className="flex items-center gap-2 text-sm"
                            >
                              <SourceIcon
                                kind={h.type}
                                className="size-3.5 text-hearth-ink/50"
                              />
                              <span className="min-w-0 flex-1 truncate text-hearth-ink/70">
                                {t(`savingsTypes.${h.type}`)}
                              </span>
                              <span className="tabular-money text-hearth-ink">
                                {money(h.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {a.kind && !a.isArchived ? (
                        <div className="mt-auto">
                          <Link
                            href={`/app/${workspaceSlug}/savings?in=${a.id}#savings-form`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                          >
                            <PiggyBank />
                            {t("accounts.saveHere")}
                          </Link>
                        </div>
                      ) : null}
                    </Surface>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
