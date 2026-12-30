"use client";

import { useState } from "react";
import { CounterDetailSheet } from "@/components/budget/counter-detail-sheet";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { StatTile } from "@/components/design/stat-tile";
import type {
  CounterBreakdown,
  CounterKey,
} from "@/lib/budget/counter-breakdowns";
import { formatCurrency } from "@/lib/money";

export function CounterStrip({
  currency,
  income,
  spent,
  savings,
  remaining,
  entryCount,
  pendingBills,
  skippedBills,
  upcoming,
  expectedFunds,
  moneyInLabel = "Funds",
  showRemaining = true,
  breakdowns,
}: {
  currency: string;
  income: number;
  spent: number;
  /** Cumulative savings across all months. */
  savings?: number;
  remaining: number;
  entryCount: number;
  pendingBills: number;
  skippedBills?: number;
  upcoming?: number;
  /** Same-month funds dated after today */
  expectedFunds?: number;
  moneyInLabel?: string;
  /** Set false when Remaining is already shown in a hero above. */
  showRemaining?: boolean;
  /** When set, tiles open a detail sheet for that total. */
  breakdowns?: Record<CounterKey, CounterBreakdown>;
}) {
  const t = useT();
  const { locale } = useLocale();
  const [openKey, setOpenKey] = useState<CounterKey | null>(null);
  const interactive = Boolean(breakdowns);
  const fundsLabel =
    moneyInLabel === "Income" ? t("counters.income") : t("counters.funds");

  const items: Array<{
    key: CounterKey;
    label: string;
    value: string;
    hint?: string;
    tone: "default" | "ember" | "moss";
  }> = [
    {
      key: "funds",
      label: fundsLabel,
      value: formatCurrency(income, currency, locale),
      tone: "ember",
    },
    {
      key: "spent",
      label: t("counters.spent"),
      value: formatCurrency(spent, currency, locale),
      tone: "default",
    },
    ...(savings != null
      ? [
          {
            key: "savings" as const,
            label: t("savingsSummary.tile"),
            value: formatCurrency(savings, currency, locale),
            hint: t("savingsSummary.tileHint"),
            tone: "moss" as const,
          },
        ]
      : []),
    ...(showRemaining
      ? [
          {
            key: "remaining" as const,
            label: t("counters.remaining"),
            value: formatCurrency(remaining, currency, locale),
            tone: "moss" as const,
          },
        ]
      : []),
    ...(expectedFunds != null && expectedFunds > 0
      ? [
          {
            key: "expectedFunds" as const,
            label: t("counters.expectedFunds", {
              label: fundsLabel.toLowerCase(),
            }),
            value: formatCurrency(expectedFunds, currency, locale),
            tone: "ember" as const,
          },
        ]
      : []),
    ...(upcoming != null && upcoming > 0
      ? [
          {
            key: "upcomingSpend" as const,
            label: t("counters.upcomingSpend"),
            value: formatCurrency(upcoming, currency, locale),
            tone: "default" as const,
          },
        ]
      : []),
    {
      key: "entries",
      label: t("counters.entries"),
      value: String(entryCount),
      tone: "default",
    },
    {
      key: "billsDue",
      label: t("counters.billsDue"),
      value: String(pendingBills),
      tone: "default",
    },
    {
      key: "billsSkipped",
      label: t("counters.billsSkipped"),
      value: String(skippedBills ?? 0),
      tone: "default",
    },
  ];

  const active = openKey && breakdowns ? breakdowns[openKey] : null;

  return (
    <>
      <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => (
          <StatTile
            key={item.key}
            label={item.label}
            value={item.value}
            hint={item.hint}
            tone={item.tone}
            expanded={interactive && openKey === item.key}
            onClick={interactive ? () => setOpenKey(item.key) : undefined}
          />
        ))}
      </div>

      {breakdowns ? (
        <CounterDetailSheet
          open={openKey !== null}
          onOpenChange={(open) => {
            if (!open) setOpenKey(null);
          }}
          breakdown={active}
          currency={currency}
          moneyInLabel={moneyInLabel}
        />
      ) : null}
    </>
  );
}
