"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Split, Wand2, X } from "lucide-react";
import { useFunds } from "@/components/funds/funds-provider";
import { selectClass, sourceLabel } from "@/components/funds/source-ui";
import { useLocale } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  allocationCents,
  checkAllocations,
  coverShortfall,
  normalizeAllocations,
  type Allocation,
} from "@/lib/funds/allocation";
import { fromCents, sumBalances, toCents } from "@/lib/funds/ledger";
import {
  allocationsToRows,
  defaultSource,
  formAvailability,
  moveShortfall,
  rowsToAllocations,
  type SplitRow,
} from "@/lib/funds/split-state";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

export function SplitField({
  amount,
  date,
  mode = "spend",
  entryId,
  initial,
  disabled,
  onBlockedChange,
  onAmountChange,
  onSourcesChange,
}: {
  amount: number;
  date: string;
  mode?: "spend" | "save";
  entryId?: string;
  initial?: Allocation[];
  disabled?: boolean;
  onBlockedChange?: (blocked: boolean) => void;
  onAmountChange?: (amount: number) => void;
  /** Comma-joined ids of the accounts currently paying. */
  onSourcesChange?: (ids: string) => void;
}) {
  const funds = useFunds();
  const { t, locale } = useLocale();
  const uid = useId();
  const [picked, setPicked] = useState<string | null>(
    initial?.[0]?.source ?? null,
  );
  const [rows, setRows] = useState<SplitRow[] | null>(
    initial && initial.length > 1 ? allocationsToRows(initial) : null,
  );

  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : (funds?.today ?? "");
  const available = useMemo(
    () =>
      funds
        ? formAvailability(
            funds.movements,
            day,
            funds.today,
            entryId ? funds.byRef[entryId] : undefined,
          )
        : {},
    [funds, day, entryId],
  );

  const total = toCents(Number.isFinite(amount) && amount > 0 ? amount : 0);
  const totalAvailable = sumBalances(available);
  const kept = new Set([
    ...(initial ?? []).map((a) => a.source),
    ...(rows ?? []).map((r) => r.source),
  ]);
  const options = [
    ...(funds?.sources ?? [])
      .filter(
        (s) =>
          (!s.isArchived && !s.savingsOnly) ||
          (available[s.id] ?? 0) > 0 ||
          kept.has(s.id),
      )
      .map((s) => s.id),
    ...((available[""] ?? 0) > 0 || kept.has("") ? [""] : []),
  ];
  if (options.length === 0) options.push("");

  const single = picked ?? defaultSource(available, options);
  const allocations: Allocation[] = rows
    ? rowsToAllocations(rows)
    : [{ source: single, amount: fromCents(total) }];
  const problem =
    total > 0 ? checkAllocations(total, allocations, available) : null;
  const blocked = Boolean(funds) && problem !== null;

  useEffect(() => {
    onBlockedChange?.(blocked);
  }, [blocked, onBlockedChange]);

  const sourceIds = (rows ? rows.map((r) => r.source) : [single]).join(",");
  useEffect(() => {
    onSourcesChange?.(sourceIds);
  }, [sourceIds, onSourcesChange]);

  if (!funds) return null;

  const money = (c: number) =>
    formatCurrency(fromCents(c), funds.currency, locale);
  const byId = new Map(funds.sources.map((s) => [s.id, s]));
  const name = (id: string) =>
    sourceLabel(byId.get(id), t("fundSources.unassigned"));
  const have = (id: string) => available[id] ?? 0;
  const optionText = (id: string) =>
    `${name(id)} — ${t("split.available", { amount: money(have(id)) })}`;
  const label = t(mode === "save" ? "split.saveFrom" : "split.payFrom");
  const overTotal = total > totalAvailable;
  const assigned = allocationCents(allocations);

  const usedBy = (id: string) =>
    allocationCents(allocations.filter((a) => a.source === id));
  const spare = options
    .filter((o) => have(o) - usedBy(o) > 0)
    .sort((a, b) => have(b) - usedBy(b) - (have(a) - usedBy(a)));

  const applyRows = (next: Allocation[], target = total) => {
    if (next.length === 0) return;
    if (next.length === 1 && allocationCents(next) === target) {
      setPicked(next[0].source);
      setRows(null);
      return;
    }
    setRows(allocationsToRows(next));
  };

  const startSplit = () => {
    const first = Math.min(total, have(single));
    const other =
      spare.find((o) => o !== single) ?? options.find((o) => o !== single);
    if (other === undefined) return;
    const rest = total - first;
    setRows([
      { source: single, value: first > 0 ? String(fromCents(first)) : "" },
      { source: other, value: rest > 0 ? String(fromCents(rest)) : "" },
    ]);
  };

  const updateRow = (i: number, patch: Partial<SplitRow>) =>
    setRows((cur) =>
      cur ? cur.map((r, j) => (j === i ? { ...r, ...patch } : r)) : cur,
    );

  const unused = options.filter((o) => !rows?.some((r) => r.source === o));

  return (
    <div className="space-y-2.5 rounded-xl border border-border/70 bg-white/40 p-3 sm:p-4">
      <input
        type="hidden"
        name="allocations"
        value={JSON.stringify(normalizeAllocations(allocations))}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={rows ? undefined : `${uid}-single`}>{label}</Label>
        {rows ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => {
              setPicked(rows[0]?.source ?? null);
              setRows(null);
            }}
          >
            {t("split.single")}
          </Button>
        ) : options.length > 1 ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={startSplit}
          >
            <Split />
            {t("split.splitToggle")}
          </Button>
        ) : null}
      </div>

      {rows ? (
        <div className="space-y-2">
          {rows.map((r, i) => {
            const over = toCents(Number(r.value) || 0) > have(r.source);
            return (
              <div
                key={i}
                className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_9rem_auto]"
              >
                <select
                  aria-label={label}
                  className={cn(selectClass, "col-span-2 sm:col-span-1")}
                  value={r.source}
                  disabled={disabled}
                  onChange={(e) => updateRow(i, { source: e.target.value })}
                >
                  {options
                    .filter((o) => o === r.source || unused.includes(o))
                    .map((o) => (
                      <option key={o} value={o}>
                        {optionText(o)}
                      </option>
                    ))}
                </select>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="0"
                  aria-label={t("split.rowAmount", { source: name(r.source) })}
                  aria-invalid={over || undefined}
                  value={r.value}
                  disabled={disabled}
                  onChange={(e) => updateRow(i, { value: e.target.value })}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-10"
                  aria-label={t("split.removeRow")}
                  disabled={disabled}
                  onClick={() => {
                    const next = rows.filter((_, j) => j !== i);
                    if (next.length === 1) {
                      setPicked(next[0].source);
                      setRows(null);
                    } else setRows(next);
                  }}
                >
                  <X />
                </Button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-2">
            {unused.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  const next =
                    spare.find((o) => unused.includes(o)) ?? unused[0];
                  const gap = Math.min(total - assigned, have(next));
                  setRows([
                    ...rows,
                    {
                      source: next,
                      value: gap > 0 ? String(fromCents(gap)) : "",
                    },
                  ]);
                }}
              >
                <Plus />
                {t("split.addRow")}
              </Button>
            ) : null}
            {total > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  applyRows(coverShortfall(total, allocations, available))
                }
              >
                <Wand2 />
                {t("split.autoFill")}
              </Button>
            ) : null}
            <p
              className={cn(
                "ml-auto text-xs font-medium tabular-money",
                total === 0
                  ? "text-hearth-ink/55"
                  : assigned === total
                    ? "text-hearth-moss"
                    : "text-destructive",
              )}
              aria-live="polite"
            >
              {total === 0
                ? t("split.enterAmount")
                : assigned === total
                  ? t("split.balanced")
                  : assigned < total
                    ? t("split.remaining", { amount: money(total - assigned) })
                    : t("split.over", { amount: money(assigned - total) })}
            </p>
          </div>
        </div>
      ) : (
        <select
          id={`${uid}-single`}
          className={selectClass}
          value={single}
          disabled={disabled}
          onChange={(e) => setPicked(e.target.value)}
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {optionText(o)}
            </option>
          ))}
        </select>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-hearth-ink/60 tabular-money">
        <span>
          {t(mode === "save" ? "split.canSave" : "split.totalAvailable", {
            amount: money(totalAvailable),
          })}
        </span>
        {mode === "save" && onAmountChange && totalAvailable > 0 ? (
          <button
            type="button"
            className="font-medium text-hearth-moss underline-offset-2 hover:underline"
            disabled={disabled}
            onClick={() => {
              onAmountChange(fromCents(totalAvailable));
              applyRows(
                coverShortfall(totalAvailable, allocations, available),
                totalAvailable,
              );
            }}
          >
            {t("split.useMax")}
          </button>
        ) : null}
      </div>

      {totalAvailable === 0 || overTotal ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {totalAvailable === 0
            ? t("split.noFunds")
            : t(mode === "save" ? "split.overSavings" : "split.overTotal", {
                missing: money(total - totalAvailable),
                available: money(totalAvailable),
              })}{" "}
          <Link
            href={`/app/${funds.workspaceSlug}/income`}
            className="font-medium underline underline-offset-2"
          >
            {t("split.addFunds")}
          </Link>
        </div>
      ) : problem?.kind === "short" ? (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
        >
          <p>
            {t("split.short", {
              source: name(problem.source),
              available: money(problem.haveCents),
              missing: money(problem.missingCents),
            })}
          </p>
          <p className="text-xs font-medium text-hearth-ink/70">
            {t("split.coverWith", { missing: money(problem.missingCents) })}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {spare
              .filter((o) => o !== problem.source)
              .map((o) => (
                <Button
                  key={o}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-auto min-h-8 py-1 text-left whitespace-normal text-hearth-ink"
                  disabled={disabled}
                  onClick={() =>
                    applyRows(
                      moveShortfall(allocations, problem.source, o, available),
                    )
                  }
                >
                  {name(o)} · {money(have(o) - usedBy(o))}
                </Button>
              ))}
            {spare.length > 1 ? (
              <Button
                type="button"
                size="sm"
                disabled={disabled}
                onClick={() =>
                  applyRows(coverShortfall(total, allocations, available))
                }
              >
                <Wand2 />
                {t("split.coverAuto")}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
