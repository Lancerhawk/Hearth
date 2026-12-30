"use client";

import { ChevronDown } from "lucide-react";
import { SourceIcon } from "@/components/funds/source-ui";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { intlLocale } from "@/i18n/config";
import type {
  CounterBreakdown,
  CounterBreakdownGroup,
  CounterBreakdownRow,
  CounterKey,
} from "@/lib/budget/counter-breakdowns";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

const TITLE_KEYS: Record<CounterKey, string> = {
  funds: "counters.funds",
  spent: "counters.spent",
  savings: "savingsSummary.tile",
  remaining: "counters.remaining",
  expectedFunds: "counters.expectedFunds",
  upcomingSpend: "counters.upcomingSpend",
  entries: "counters.entries",
  billsDue: "counters.billsDue",
  billsSkipped: "counters.billsSkipped",
};

const DESC_KEYS: Record<CounterKey, string> = {
  funds: "counters.fundsDescription",
  spent: "savingsSummary.spentDescription",
  savings: "savingsSummary.description",
  remaining: "savingsSummary.remainingDescription",
  expectedFunds: "counters.expectedDescription",
  upcomingSpend: "counters.upcomingDescription",
  entries: "counters.entriesDescription",
  billsDue: "counters.billsDueDescription",
  billsSkipped: "counters.billsSkippedDescription",
};

export function CounterDetailSheet({
  open,
  onOpenChange,
  breakdown,
  currency,
  moneyInLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  breakdown: CounterBreakdown | null;
  currency: string;
  moneyInLabel: string;
}) {
  const { locale, t } = useLocale();
  const money = (value: number) => formatCurrency(value, currency, locale);
  const fundsLabel =
    moneyInLabel === "Income" ? t("counters.income") : t("counters.funds");

  const title = breakdown
    ? breakdown.key === "funds"
      ? fundsLabel
      : breakdown.key === "expectedFunds"
        ? t(TITLE_KEYS[breakdown.key], { label: fundsLabel.toLowerCase() })
        : t(TITLE_KEYS[breakdown.key])
    : "";
  const description = breakdown
    ? t(
        breakdown.key === "funds" && breakdown.groups
          ? "fundsHero.drawerDescription"
          : breakdown.key === "savings" && breakdown.groups?.[0]?.source
            ? "savingsFlow.drawerDescription"
            : DESC_KEYS[breakdown.key],
        {
          label:
            breakdown.key === "funds" ? fundsLabel.toLowerCase() : fundsLabel,
        },
      )
    : "";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-l border-border/70 bg-[color-mix(in_srgb,var(--hearth-paper)_72%,white)] p-0 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:max-w-md"
      >
        {breakdown ? (
          <>
            <SheetHeader className="shrink-0 border-b border-border/60 bg-[color-mix(in_srgb,var(--hearth-paper)_55%,white)] px-5 py-4 pr-12">
              <SheetTitle className="font-heading text-xl tracking-tight text-hearth-ink">
                {title}
              </SheetTitle>
              <SheetDescription className="text-hearth-ink/55">
                {description}
              </SheetDescription>
              <p className="mt-3 font-heading text-3xl tracking-tight break-words text-hearth-ink tabular-money">
                {breakdown.key === "entries" ||
                breakdown.key === "billsDue" ||
                breakdown.key === "billsSkipped"
                  ? String(breakdown.total)
                  : money(breakdown.total)}
              </p>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
              {breakdown.mode === "formula" && breakdown.formula ? (
                <ul className="space-y-3 text-sm">
                  <li className="flex justify-between gap-3">
                    <span className="text-hearth-ink/65">{fundsLabel}</span>
                    <span className="font-heading tabular-money text-hearth-ink">
                      {money(breakdown.formula.funds)}
                    </span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span className="text-hearth-ink/65">
                      {t("counters.spent")}
                    </span>
                    <span className="font-heading tabular-money text-hearth-ink">
                      −{money(breakdown.formula.spent)}
                    </span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span className="text-hearth-ink/65">
                      {t("savingsSummary.saved")}
                    </span>
                    <span className="font-heading tabular-money text-hearth-ink">
                      −{money(breakdown.formula.saved)}
                    </span>
                  </li>
                  <li className="flex justify-between gap-3 border-t border-border/60 pt-3">
                    <span className="font-medium text-hearth-ink">
                      {t("counters.remaining")}
                    </span>
                    <span className="font-heading tabular-money text-hearth-moss">
                      {money(breakdown.formula.remaining)}
                    </span>
                  </li>
                  {breakdown.sources?.length ? (
                    <li className="space-y-3 pt-4">
                      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-hearth-moss">
                        {t("fundsHero.byPlace")}
                      </p>
                      <ul className="space-y-3">
                        {breakdown.sources.map((s) => (
                          <li key={s.id} className="flex items-center gap-2">
                            <SourceIcon
                              kind={s.kind}
                              className="text-hearth-moss"
                            />
                            <span className="min-w-0 flex-1 break-words text-hearth-ink/75">
                              {s.name || t("fundSources.unassigned")}
                            </span>
                            <span className="font-heading tabular-money text-hearth-ink">
                              {money(s.left)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ) : null}
                </ul>
              ) : breakdown.rows.length === 0 ? (
                <p className="text-sm text-hearth-ink/55">
                  {breakdown.key === "savings"
                    ? t("savingsSummary.empty")
                    : t("counters.nothingInTotal")}
                </p>
              ) : breakdown.groups ? (
                <div className="space-y-3">
                  {breakdown.groups.map((group, index) => (
                    <BreakdownGroup
                      key={group.id}
                      group={group}
                      defaultOpen={index === 0 || breakdown.groups!.length <= 3}
                      money={money}
                    />
                  ))}
                </div>
              ) : (
                <ul className="space-y-3">
                  {breakdown.rows.map((row) => (
                    <BreakdownRow
                      key={`${row.kind}-${row.id}`}
                      row={row}
                      money={money}
                    />
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function BreakdownGroup({
  group,
  defaultOpen,
  money,
}: {
  group: CounterBreakdownGroup;
  defaultOpen: boolean;
  money: (value: number) => string;
}) {
  const { locale, t } = useLocale();
  let label = group.label || t("fundSources.unassigned");
  if (group.period) {
    const [y, m] = group.period.split("-").map(Number);
    label = new Date(y, m - 1, 1).toLocaleString(intlLocale(locale), {
      month: "long",
      year: "numeric",
    });
  }

  return (
    <details
      open={defaultOpen}
      className="group rounded-xl border border-border/70 bg-[color-mix(in_srgb,var(--hearth-paper)_35%,white)]"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 -rotate-90 text-hearth-ink/45 transition-transform group-open:rotate-0"
        />
        {group.source ? (
          <SourceIcon kind={group.source.kind} className="text-hearth-moss" />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-hearth-ink">
            {label}
          </span>
          {group.source?.left !== undefined ? (
            <span className="block text-xs text-hearth-ink/55 tabular-money">
              {t("fundsHero.leftOf", { amount: money(group.source.left) })}
            </span>
          ) : null}
          {group.source?.moved && group.rows.every((r) => r.sign > 0) ? (
            <span className="block text-xs text-hearth-ink/55 tabular-money">
              {t(
                group.source.moved > 0 ? "transfers.netIn" : "transfers.netOut",
                {
                  amount: money(Math.abs(group.source.moved)),
                },
              )}
            </span>
          ) : null}
        </span>
        <span className="shrink-0 font-heading text-base tabular-money text-hearth-ink">
          {money(group.total)}
        </span>
      </summary>
      <ul className="space-y-3 border-t border-border/60 px-4 py-3 empty:hidden">
        {group.rows.map((row) => (
          <BreakdownRow key={`${row.kind}-${row.id}`} row={row} money={money} />
        ))}
      </ul>
    </details>
  );
}

function BreakdownRow({
  row,
  money,
}: {
  row: CounterBreakdownRow;
  money: (value: number) => string;
}) {
  const { t } = useLocale();
  const kind = row.savingsType
    ? [
        t(`savingsTypes.${row.savingsType}`),
        row.flow && row.flow !== "DEPOSIT"
          ? t(`savingsFlow.tag${row.flow}`)
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : row.flow === "WITHDRAWAL"
      ? t("savingsFlow.fromSavings")
      : row.kind.toLowerCase();
  return (
    <li className="flex justify-between gap-3 text-sm">
      <span className="min-w-0 break-words">
        <span className="font-medium text-hearth-ink">{row.title}</span>
        <span className="text-hearth-ink/50">
          {" "}
          · {kind}
          {row.date ? ` · ${row.date}` : ""}
          {row.meta ? ` · ${row.meta}` : ""}
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 font-heading tabular-money",
          row.sign > 0 ? "text-hearth-ember" : "text-hearth-ink",
        )}
      >
        {row.sign > 0 ? "+" : row.savingsType ? "−" : ""}
        {money(row.amount)}
      </span>
    </li>
  );
}
