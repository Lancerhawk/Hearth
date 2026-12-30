"use client";

import { startTransition, useActionState, useId, useState } from "react";
import type { EntryActionState, EntryKind } from "@/actions/entries";
import { FormBanner } from "@/components/design/form-banner";
import { Surface } from "@/components/design/surface";
import { IncomeSourceField } from "@/components/funds/income-source-field";
import { SplitField } from "@/components/funds/split-field";
import { selectClass } from "@/components/funds/source-ui";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Allocation } from "@/lib/funds/allocation";

type CategoryOption = { id: string; name: string };

export type EntryFormDefaults = {
  title?: string;
  amount?: string;
  date?: string;
  note?: string;
  categoryId?: string;
  fundSourceId?: string;
  allocations?: Allocation[];
  /** Id of the entry being edited. */
  entryId?: string;
};

export function EntryForm({
  action,
  kind,
  categories,
  defaultDate,
  defaults,
  showCategory,
  submitLabel,
  bare = false,
  onSuccess,
}: {
  action: (
    prev: EntryActionState,
    formData: FormData,
  ) => Promise<EntryActionState>;
  kind?: EntryKind;
  categories?: CategoryOption[];
  defaultDate: string;
  defaults?: EntryFormDefaults;
  showCategory?: boolean;
  submitLabel: string;
  bare?: boolean;
  onSuccess?: () => void;
}) {
  const t = useT();
  const uid = useId();
  const [title, setTitle] = useState(defaults?.title ?? "");
  const [amount, setAmount] = useState(defaults?.amount ?? "");
  const [date, setDate] = useState(defaults?.date ?? defaultDate);
  const [note, setNote] = useState(defaults?.note ?? "");
  const [categoryId, setCategoryId] = useState(defaults?.categoryId ?? "");
  const [round, setRound] = useState(0);
  const [blocked, setBlocked] = useState(false);

  const [state, formAction, pending] = useActionState(
    async (prev: EntryActionState, formData: FormData) => {
      const result = await action(prev, formData);
      if (result.success) {
        if (!defaults) {
          setTitle("");
          setAmount("");
          setNote("");
          setCategoryId("");
          setDate(defaultDate);
          setRound((r) => r + 1);
        }
        onSuccess?.();
      }
      return result;
    },
    {},
  );

  const form = (
    <form
      className="space-y-3"
      // Manual submit keeps typed values when the server rejects the entry.
      onSubmit={(e) => {
        e.preventDefault();
        if (blocked) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {state.error ? <FormBanner tone="error">{state.error}</FormBanner> : null}
      {state.success ? (
        <FormBanner tone="success">{state.success}</FormBanner>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-title`}>{t("money.title")}</Label>
          <Input
            id={`${uid}-title`}
            name="title"
            required
            maxLength={120}
            disabled={pending}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-amount`}>{t("money.amount")}</Label>
          <Input
            id={`${uid}-amount`}
            name="amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            disabled={pending}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-date`}>{t("money.date")}</Label>
          <Input
            id={`${uid}-date`}
            name="date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            disabled={pending}
          />
          <p className="text-xs text-muted-foreground">{t("money.dateHint")}</p>
        </div>
        {showCategory ? (
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-category`}>{t("money.category")}</Label>
            <select
              id={`${uid}-category`}
              name="categoryId"
              className={selectClass}
              disabled={pending}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">{t("common.none")}</option>
              {(categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {kind === "income" ? (
        <IncomeSourceField
          key={round}
          initial={defaults ? (defaults.fundSourceId ?? "") : undefined}
          editing={Boolean(defaults)}
          disabled={pending}
        />
      ) : null}
      {kind && kind !== "income" ? (
        <SplitField
          key={round}
          amount={Number(amount) || 0}
          date={date}
          mode={kind === "savings" ? "save" : "spend"}
          entryId={defaults?.entryId}
          initial={defaults?.allocations}
          disabled={pending}
          onBlockedChange={setBlocked}
          onAmountChange={(v) => setAmount(String(v))}
        />
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-note`}>{t("money.note")}</Label>
        <Textarea
          id={`${uid}-note`}
          name="note"
          rows={2}
          disabled={pending}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <Button
        type="submit"
        size="lg"
        className="w-full sm:w-auto"
        disabled={pending || blocked}
      >
        {pending ? t("common.loading") : submitLabel}
      </Button>
    </form>
  );

  if (bare) return form;
  return <Surface tone="quiet">{form}</Surface>;
}
