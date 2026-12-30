import Link from "next/link";
import { Surface } from "@/components/design/surface";
import { SourceIcon } from "@/components/funds/source-ui";
import type { Locale } from "@/i18n/config";
import { dictionaryFor, makeT } from "@/i18n/translate";
import { totalBalances, type SourceBalance } from "@/lib/funds/balances";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

function pct(part: number, whole: number) {
  return whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0;
}

function UsageBar({
  received,
  spent,
  saved,
  className,
}: {
  received: number;
  spent: number;
  saved: number;
  className?: string;
}) {
  const a = pct(spent, received);
  const b = Math.min(100 - a, pct(saved, received));
  return (
    <div
      aria-hidden
      className={cn(
        "flex overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--hearth-moss)_12%,white)]",
        className,
      )}
    >
      <div className="h-full bg-hearth-moss" style={{ width: `${a}%` }} />
      <div className="h-full bg-hearth-ember" style={{ width: `${b}%` }} />
    </div>
  );
}

export function RemainingHero({
  remaining,
  income,
  spent,
  saved,
  caption,
  balances,
  currency,
  locale,
  fundsHref,
}: {
  remaining: number;
  income: number;
  spent: number;
  saved: number;
  caption: string;
  balances: SourceBalance[];
  currency: string;
  locale: Locale;
  fundsHref: string;
}) {
  const t = makeT(dictionaryFor(locale));
  const money = (v: number) => formatCurrency(v, currency, locale);
  const hasSources = balances.some((b) => b.id);
  const total = totalBalances(balances);
  const showSaved = total.saved > 0;
  const cols = showSaved
    ? "md:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]"
    : "md:grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))]";

  const cell = (label: string, value: number) => (
    <div className="min-w-0 md:text-right">
      <dt className="text-[11px] text-hearth-ink/50 md:sr-only">{label}</dt>
      <dd className="text-[13px] break-words text-hearth-ink/70 tabular-money md:text-sm">
        {money(value)}
      </dd>
    </div>
  );

  const rowGrid = cn(
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 md:gap-x-4 md:gap-y-0",
    cols,
  );

  const figures = (
    r: Omit<SourceBalance, "id" | "name" | "kind" | "holder">,
  ) => (
    <>
      <div
        className={cn(
          "order-last col-span-2 grid gap-2 border-t border-hearth-moss/10 pt-2.5 md:contents",
          showSaved ? "grid-cols-3" : "grid-cols-2",
        )}
      >
        {cell(t("fundSources.received"), r.received)}
        {cell(t("fundsHero.spent"), r.spent)}
        {showSaved ? cell(t("savingsSummary.saved"), r.saved) : null}
      </div>
      <div className="min-w-0 text-right">
        <dt className="text-[11px] text-hearth-ink/50 md:sr-only">
          {t("fundSources.left")}
        </dt>
        <dd
          className={cn(
            "font-heading text-lg leading-tight tabular-money md:text-base",
            r.left < 0 ? "text-destructive" : "text-hearth-ink",
          )}
        >
          {money(r.left)}
        </dd>
      </div>
    </>
  );

  return (
    <Surface tone="emphasis" padding="none" className="p-5 sm:p-7">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-hearth-moss">
        {t("dashboard.remainingAvailable")}
      </p>
      <p className="mt-2 font-heading text-[clamp(2rem,10vw,3rem)] leading-tight tracking-tight break-words text-hearth-ink tabular-money md:text-6xl">
        {money(remaining)}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-hearth-ink/60">
        {caption}
      </p>
      <UsageBar
        received={income}
        spent={spent}
        saved={saved}
        className="mt-5 h-2"
      />
      {saved > 0 ? (
        <p className="mt-2 text-xs text-hearth-ink/50">
          {t("fundsHero.legend")}
        </p>
      ) : null}

      {hasSources ? (
        <div className="mt-6 border-t border-hearth-moss/15 pt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-hearth-moss">
              {t("fundsHero.byPlace")}
            </p>
            <Link
              href={fundsHref}
              className="text-xs font-medium text-hearth-moss underline-offset-2 hover:underline"
            >
              {t("fundSources.manage")}
            </Link>
          </div>

          <div
            aria-hidden
            className={cn(
              "hidden pb-2 text-xs text-hearth-ink/50 md:grid md:gap-x-4",
              cols,
            )}
          >
            <span>{t("fundsHero.place")}</span>
            <span className="text-right">{t("fundSources.received")}</span>
            <span className="text-right">{t("fundsHero.spent")}</span>
            {showSaved ? (
              <span className="text-right">{t("savingsSummary.saved")}</span>
            ) : null}
            <span className="text-right">{t("fundSources.left")}</span>
          </div>

          <ul className="space-y-2 md:space-y-0 md:divide-y md:divide-hearth-moss/10">
            {balances.map((b) => (
              <li
                key={b.id}
                className="rounded-xl bg-white/50 p-3.5 md:rounded-none md:bg-transparent md:px-0 md:py-3"
              >
                <dl className={rowGrid}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-hearth-moss/10 text-hearth-moss">
                      <SourceIcon kind={b.kind} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <dt className="sr-only">{t("fundsHero.place")}</dt>
                      <dd className="text-sm break-words font-medium text-hearth-ink">
                        {b.name || t("fundSources.unassigned")}
                      </dd>
                      {b.holder ? (
                        <dd className="truncate text-xs text-hearth-ink/55">
                          {b.holder}
                        </dd>
                      ) : null}
                      {b.moved ? (
                        <dd className="text-xs text-hearth-ink/55 tabular-money">
                          {t(
                            b.moved > 0
                              ? "accounts.movedIn"
                              : "accounts.movedOut",
                            { amount: money(Math.abs(b.moved)) },
                          )}
                        </dd>
                      ) : null}
                      <UsageBar
                        received={b.received}
                        spent={b.spent}
                        saved={b.saved}
                        className="mt-1.5 hidden h-1 max-w-40 md:flex"
                      />
                    </div>
                  </div>
                  {figures(b)}
                </dl>
                <UsageBar
                  received={b.received}
                  spent={b.spent}
                  saved={b.saved}
                  className="mt-3 h-1 md:hidden"
                />
              </li>
            ))}
          </ul>

          <dl
            className={cn(
              rowGrid,
              "mt-3 rounded-xl bg-hearth-moss/10 p-3.5 md:mt-0 md:rounded-none md:border-t md:border-hearth-moss/25 md:bg-transparent md:px-0 md:pb-0 [&_dd]:font-semibold",
            )}
          >
            <div>
              <dt className="text-sm font-semibold text-hearth-ink">
                {t("fundSources.total")}
              </dt>
            </div>
            {figures(total)}
          </dl>
        </div>
      ) : (
        <p className="mt-5 border-t border-hearth-moss/15 pt-4 text-sm text-hearth-ink/60">
          {t("fundsHero.setup")}{" "}
          <Link
            href={fundsHref}
            className="font-medium text-hearth-moss underline underline-offset-2"
          >
            {t("fundSources.add")}
          </Link>
        </p>
      )}
    </Surface>
  );
}
