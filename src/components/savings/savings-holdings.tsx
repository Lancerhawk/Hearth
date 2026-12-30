"use client";

import { useState } from "react";
import Link from "next/link";
import { SectionTitle } from "@/components/design/section-title";
import { Surface } from "@/components/design/surface";
import { SourceIcon } from "@/components/funds/source-ui";
import { useLocale } from "@/components/i18n/locale-provider";
import { buttonVariants } from "@/components/ui/button";
import type { SavingsTotal } from "@/lib/budget/savings-total";
import { groupHoldings } from "@/lib/funds/holdings";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { SavingsType } from "@/types/prisma";

export function SavingsHoldings({
  workspaceSlug,
  holdings,
  currency,
}: {
  workspaceSlug: string;
  holdings: SavingsTotal["holdings"];
  currency: string;
}) {
  const { t, locale } = useLocale();
  const [view, setView] = useState<"account" | "type">("account");
  if (holdings.length === 0) return null;

  const money = (v: number) => formatCurrency(v, currency, locale);
  const info = new Map(holdings.map((h) => [h.account, h]));
  const accountName = (id: string) =>
    info.get(id)?.accountName || t("fundSources.unassigned");
  const typeName = (k: string) => t(`savingsTypes.${k}`);
  const groups = groupHoldings<string>(holdings, (h) =>
    view === "account" ? h.account : h.type,
  );
  const href = (flow: string, account: string, type: SavingsType) =>
    `/app/${workspaceSlug}/savings?flow=${flow}&in=${account}&type=${type}#savings-form`;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle>{t("savingsFlow.holdings")}</SectionTitle>
        <div className="flex rounded-lg bg-hearth-ink/5 p-0.5 text-xs font-medium">
          {(["account", "type"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                "rounded-md px-3 py-1.5 transition-colors",
                view === v
                  ? "bg-white text-hearth-ink shadow-sm"
                  : "text-hearth-ink/60",
              )}
            >
              {t(
                v === "account"
                  ? "savingsFlow.byAccount"
                  : "savingsFlow.byType",
              )}
            </button>
          ))}
        </div>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {groups.map((g) => (
          <li key={g.key || "none"} className="min-w-0">
            <Surface className="h-full p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-hearth-moss/10 text-hearth-moss">
                  <SourceIcon
                    kind={
                      view === "account"
                        ? (info.get(g.key)?.accountKind ?? null)
                        : (g.key as SavingsType)
                    }
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-hearth-ink">
                    {view === "account" ? accountName(g.key) : typeName(g.key)}
                  </p>
                  <p className="text-xs text-hearth-ink/55">
                    {t("savingsFlow.share", { pct: g.share })}
                  </p>
                </div>
                <p className="font-heading text-lg tracking-tight text-hearth-moss tabular-money">
                  {money(g.amount)}
                </p>
              </div>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-hearth-moss/10">
                <div
                  className="h-full rounded-full bg-hearth-moss"
                  style={{ width: `${g.share}%` }}
                />
              </div>
              <ul className="mt-3 space-y-3">
                {g.items.map((h) => (
                  <li key={`${h.account}|${h.type}`} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate text-hearth-ink/75">
                        {view === "account"
                          ? typeName(h.type)
                          : accountName(h.account)}
                      </span>
                      <span className="tabular-money text-hearth-ink">
                        {money(h.amount)}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      {h.account ? (
                        <Link
                          href={href("DEPOSIT", h.account, h.type)}
                          className={buttonVariants({
                            variant: "outline",
                            size: "xs",
                          })}
                        >
                          {t("savingsFlow.DEPOSIT")}
                        </Link>
                      ) : null}
                      <Link
                        href={href("WITHDRAWAL", h.account, h.type)}
                        className={buttonVariants({
                          variant: "outline",
                          size: "xs",
                        })}
                      >
                        {t("savingsFlow.WITHDRAWAL")}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              {view === "account" && !g.key ? (
                <p className="mt-3 text-xs text-hearth-ink/55">
                  {t("savingsFlow.unassignedHint")}
                </p>
              ) : null}
            </Surface>
          </li>
        ))}
      </ul>
    </section>
  );
}
