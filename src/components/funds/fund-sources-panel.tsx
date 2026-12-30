"use client";

import { useTransition } from "react";
import { Archive, Pencil, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  removeFundSourceAction,
  restoreFundSourceAction,
} from "@/actions/fund-sources";
import { SectionTitle } from "@/components/design/section-title";
import { Surface } from "@/components/design/surface";
import { FundSourceDialog } from "@/components/funds/fund-source-dialog";
import { SourceIcon } from "@/components/funds/source-ui";
import { useLocale } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import {
  totalBalances,
  type FundSourceInfo,
  type SourceBalance,
} from "@/lib/funds/balances";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

export function FundSourcesPanel({
  workspaceSlug,
  sources,
  balances,
  currency,
}: {
  workspaceSlug: string;
  sources: FundSourceInfo[];
  balances: SourceBalance[];
  currency: string;
}) {
  const { t, locale } = useLocale();
  const [pending, start] = useTransition();
  const money = (v: number) => formatCurrency(v, currency, locale);
  const byId = new Map(balances.map((b) => [b.id, b]));
  const unassigned = byId.get("");
  const total = totalBalances(balances);

  const run = (fn: () => Promise<{ error?: string; success?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.error) toast.error(res.error);
      else toast.success(res.success);
    });

  const amounts = (b?: SourceBalance) => (
    <div className="text-right">
      <p
        className={cn(
          "font-heading text-lg tracking-tight tabular-money",
          (b?.left ?? 0) < 0 ? "text-destructive" : "text-hearth-ink",
        )}
      >
        {money(b?.left ?? 0)}
      </p>
      <p className="text-xs text-hearth-ink/55 tabular-money">
        {t("fundSources.received")} {money(b?.received ?? 0)}
      </p>
    </div>
  );

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <SectionTitle>{t("fundSources.title")}</SectionTitle>
          <p className="mt-1 text-sm text-hearth-ink/60">
            {t("fundSources.description")}
          </p>
        </div>
        <FundSourceDialog
          workspaceSlug={workspaceSlug}
          trigger={
            <Button type="button" variant="outline">
              <Plus />
              {t("fundSources.add")}
            </Button>
          }
        />
      </div>

      {sources.length === 0 ? (
        <Surface tone="quiet" className="text-sm text-hearth-ink/60">
          {t("fundSources.empty")}
        </Surface>
      ) : null}

      {sources.length > 0 || unassigned ? (
        <Surface padding="none" className="overflow-hidden">
          <ul className="divide-y divide-border/60">
            {sources.map((s) => (
              <li
                key={s.id}
                className={cn(
                  "flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:px-5",
                  s.isArchived && "opacity-60",
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-hearth-moss/10 text-hearth-moss">
                  <SourceIcon kind={s.kind} />
                </span>
                <div className="min-w-[8rem] flex-1">
                  <p className="font-medium break-words text-hearth-ink">
                    {s.name}
                  </p>
                  <p className="text-xs text-hearth-ink/55">
                    {[
                      t(`fundSources.kind${s.kind}`),
                      s.holder,
                      s.isArchived ? t("fundSources.archived") : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-1">
                  <div className="mr-1">{amounts(byId.get(s.id))}</div>
                  <FundSourceDialog
                    workspaceSlug={workspaceSlug}
                    source={s}
                    triggerLabel={`${t("common.edit")} ${s.name}`}
                    trigger={
                      <Button type="button" size="icon" variant="ghost">
                        <Pencil />
                      </Button>
                    }
                  />
                  {s.isArchived ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={pending}
                      aria-label={`${t("fundSources.restore")} ${s.name}`}
                      title={t("fundSources.restore")}
                      onClick={() =>
                        run(() => restoreFundSourceAction(workspaceSlug, s.id))
                      }
                    >
                      <RotateCcw />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={pending}
                      aria-label={`${t("fundSources.archive")} ${s.name}`}
                      title={t("fundSources.archive")}
                      onClick={() =>
                        run(() => removeFundSourceAction(workspaceSlug, s.id))
                      }
                    >
                      <Archive />
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {unassigned ? (
              <li className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-hearth-ink/5 text-hearth-ink/60">
                  <SourceIcon kind={null} />
                </span>
                <p className="flex-1 font-medium text-hearth-ink">
                  {t("fundSources.unassigned")}
                </p>
                {amounts(unassigned)}
              </li>
            ) : null}
          </ul>
          <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-hearth-moss/5 px-4 py-3 sm:px-5">
            <span className="text-sm font-medium text-hearth-ink">
              {t("fundSources.total")} · {t("fundSources.left")}
            </span>
            <span className="font-heading text-lg text-hearth-moss tabular-money">
              {money(total.left)}
            </span>
          </div>
        </Surface>
      ) : null}
    </section>
  );
}
