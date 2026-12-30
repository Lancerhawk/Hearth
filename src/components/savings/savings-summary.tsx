import { Surface } from "@/components/design/surface";
import type { Locale } from "@/i18n/config";
import { dictionaryFor, makeT } from "@/i18n/translate";
import type { SavingsTotal } from "@/lib/budget/savings-total";
import { formatCurrency } from "@/lib/money";

export function SavingsSummary({
  savings,
  currency,
  locale,
}: {
  savings: Pick<SavingsTotal, "total" | "broughtForward" | "thisMonth">;
  currency: string;
  locale: Locale;
}) {
  const t = makeT(dictionaryFor(locale));
  const money = (v: number) => formatCurrency(v, currency, locale);
  return (
    <Surface tone="emphasis">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-hearth-moss">
        {t("savingsSummary.tile")}
      </p>
      <p className="mt-2 font-heading text-3xl tracking-tight break-words text-hearth-ink tabular-money sm:text-4xl">
        {money(savings.total)}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-hearth-moss/15 pt-4 text-sm">
        <div className="min-w-0">
          <dt className="text-xs text-hearth-ink/55">
            {t("savingsSummary.broughtForward")}
          </dt>
          <dd className="mt-0.5 font-medium break-words text-hearth-ink tabular-money">
            {money(savings.broughtForward)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-hearth-ink/55">
            {t("savingsSummary.thisMonth")}
          </dt>
          <dd
            className={
              savings.thisMonth < 0
                ? "mt-0.5 font-medium break-words text-hearth-ink tabular-money"
                : "mt-0.5 font-medium break-words text-hearth-moss tabular-money"
            }
          >
            {savings.thisMonth < 0 ? "−" : "+"}
            {money(Math.abs(savings.thisMonth))}
          </dd>
        </div>
      </dl>
    </Surface>
  );
}
