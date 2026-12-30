"use client";

import { useId, useState, useTransition } from "react";
import type { BillActionState } from "@/actions/bills";
import { FormBanner } from "@/components/design/form-banner";
import { SplitField } from "@/components/funds/split-field";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Allocation } from "@/lib/funds/allocation";

export type BillFunding = {
  instanceId: string;
  date: string;
  allocations?: Allocation[];
};

/** Form for paying a bill or editing its amount, with a funding picker. */
export function BillPaymentForm({
  amount,
  editAmount,
  funding,
  submitLabel,
  onSubmit,
}: {
  amount: number;
  editAmount?: boolean;
  funding?: BillFunding;
  submitLabel: string;
  onSubmit: (data: FormData) => Promise<BillActionState>;
}) {
  const t = useT();
  const uid = useId();
  const [value, setValue] = useState(String(amount));
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (blocked) return;
        const data = new FormData(e.currentTarget);
        start(async () => {
          const res = await onSubmit(data);
          setError(res.error ?? null);
        });
      }}
    >
      {error ? <FormBanner tone="error">{error}</FormBanner> : null}
      {editAmount ? (
        <div className="space-y-1.5">
          <Label htmlFor={uid}>{t("money.amount")}</Label>
          <Input
            id={uid}
            name="amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            disabled={pending}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
      ) : null}
      {funding ? (
        <SplitField
          amount={Number(value) || 0}
          date={funding.date}
          entryId={funding.instanceId}
          initial={funding.allocations}
          disabled={pending}
          onBlockedChange={setBlocked}
        />
      ) : null}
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
}
