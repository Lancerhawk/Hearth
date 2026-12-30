"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  setBillStatusAction,
  toggleRecurringBillAction,
} from "@/actions/bills";
import { BillPaymentForm } from "@/components/bills/bill-payment-form";
import { useFunds } from "@/components/funds/funds-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/money";

const STATUSES = ["PENDING", "PAID", "SKIPPED"] as const;
type BillStatus = (typeof STATUSES)[number];

export function BillStatusButtons({
  workspaceSlug,
  instanceId,
  status,
  name,
  amount,
  date,
}: {
  workspaceSlug: string;
  instanceId: string;
  status: BillStatus;
  name: string;
  amount: number;
  date: string;
}) {
  const { t, locale } = useLocale();
  const funds = useFunds();
  const [paying, setPaying] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [optimisticStatus, setOptimisticStatus] = useOptimistic(status);

  function setStatus(next: BillStatus) {
    if (next === optimisticStatus || isPending) return;
    if (next === "PAID") {
      setPaying(true);
      return;
    }
    startTransition(async () => {
      setOptimisticStatus(next);
      const res = await setBillStatusAction(workspaceSlug, instanceId, next);
      if (res.error) toast.error(res.error);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={isPending}>
      {STATUSES.map((s) => (
        <Button
          key={s}
          type="button"
          size="sm"
          variant={optimisticStatus === s ? "default" : "outline"}
          disabled={isPending}
          aria-pressed={optimisticStatus === s}
          onClick={() => setStatus(s)}
        >
          {t(`bills.${s.toLowerCase()}`)}
        </Button>
      ))}
      <Dialog open={paying} onOpenChange={setPaying}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("billPay.title", { name })}</DialogTitle>
            <DialogDescription className="font-heading text-2xl text-hearth-ink tabular-money">
              {formatCurrency(amount, funds?.currency, locale)}
            </DialogDescription>
          </DialogHeader>
          {paying ? (
            <BillPaymentForm
              amount={amount}
              funding={{ instanceId, date }}
              submitLabel={t("billPay.confirm")}
              onSubmit={async (data) => {
                const res = await setBillStatusAction(
                  workspaceSlug,
                  instanceId,
                  "PAID",
                  String(data.get("allocations") ?? ""),
                );
                if (!res.error) setPaying(false);
                return res;
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function BillActiveToggle({
  workspaceSlug,
  billId,
  isActive,
}: {
  workspaceSlug: string;
  billId: string;
  isActive: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [optimisticActive, setOptimisticActive] = useOptimistic(isActive);

  function toggle() {
    if (isPending) return;
    const next = !optimisticActive;
    startTransition(async () => {
      setOptimisticActive(next);
      await toggleRecurringBillAction(workspaceSlug, billId, next);
    });
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={toggle}
    >
      {isPending ? "Updating…" : optimisticActive ? "Deactivate" : "Activate"}
    </Button>
  );
}
