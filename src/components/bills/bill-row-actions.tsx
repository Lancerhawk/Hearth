"use client";

import { useState } from "react";
import type { BillActionState } from "@/actions/bills";
import { BillForm, type BillFormDefaults } from "@/components/bills/bill-form";
import {
  BillPaymentForm,
  type BillFunding,
} from "@/components/bills/bill-payment-form";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function RecurringBillEditButton({
  defaults,
  updateAction,
}: {
  defaults: BillFormDefaults;
  updateAction: (
    prev: BillActionState,
    formData: FormData,
  ) => Promise<BillActionState>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" size="sm" variant="ghost" />}
      >
        Edit
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit bill template</DialogTitle>
        </DialogHeader>
        {open ? (
          <BillForm
            key="edit-template"
            action={updateAction}
            defaults={defaults}
            submitLabel="Save changes"
            bare
            onSuccess={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function BillInstanceEditButton({
  amount,
  funding,
  updateAction,
}: {
  amount: number;
  funding?: BillFunding;
  updateAction: (
    prev: BillActionState,
    formData: FormData,
  ) => Promise<BillActionState>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" size="sm" variant="ghost" />}
      >
        {t("common.edit")}
      </DialogTrigger>
      <DialogContent
        className={
          funding ? "max-h-[90dvh] overflow-y-auto sm:max-w-lg" : "sm:max-w-sm"
        }
      >
        <DialogHeader>
          <DialogTitle>{t("billPay.editAmount")}</DialogTitle>
        </DialogHeader>
        {open ? (
          <BillPaymentForm
            amount={amount}
            editAmount
            funding={funding}
            submitLabel={t("entryActions.saveChanges")}
            onSubmit={async (data) => {
              const res = await updateAction({}, data);
              if (res.success) setOpen(false);
              return res;
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
