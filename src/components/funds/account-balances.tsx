import Link from "next/link";
import { SourceIcon } from "@/components/funds/source-ui";
import type { Locale } from "@/i18n/config";
import { dictionaryFor, makeT } from "@/i18n/translate";
import type { SourceBalance } from "@/lib/funds/balances";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Compact per-account balances for the month, linking to Accounts. */
export function AccountBalances({
  balances,
  currency,
  locale,
  href,
}: {
  balances: SourceBalance[];
  currency: string;
  locale: Locale;
  href: string;
}) {
  const t = makeT(dictionaryFor(locale));
  const money = (v: number) => formatCurrency(v, currency, locale);
  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-hearth-moss">
          {t("fundsHero.byPlace")}
        </h2>
        <Link
          href={href}
          className="text-xs font-medium text-hearth-moss underline-offset-2 hover:underline"
        >
          {t(
            balances.some((b) => b.id)
              ? "fundSources.manage"
              : "fundSources.add",
          )}
        </Link>
      </div>
      {balances.length === 0 ? (
        <p className="text-sm text-hearth-ink/60">{t("fundSources.empty")}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {balances.map((b) => (
            <li
              key={b.id || "none"}
              className="min-w-0 rounded-xl border border-border/70 bg-[color-mix(in_srgb,var(--hearth-paper)_35%,white)] p-3"
            >
              <p className="flex items-center gap-1.5 text-xs text-hearth-ink/65">
                <SourceIcon
                  kind={b.kind}
                  className="size-3.5 text-hearth-moss"
                />
                <span className="truncate">
                  {b.name || t("fundSources.unassigned")}
                </span>
              </p>
              <p
                className={cn(
                  "mt-1 font-heading text-lg tracking-tight break-words tabular-money",
                  b.left < 0 ? "text-destructive" : "text-hearth-ink",
                )}
              >
                {money(b.left)}
              </p>
              <p className="text-[11px] text-hearth-ink/50 tabular-money">
                {t("fundSources.received")} {money(b.received)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
