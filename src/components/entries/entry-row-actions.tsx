"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { EntryActionState, EntryKind } from "@/actions/entries";
import {
  EntryForm,
  type EntryFormDefaults,
} from "@/components/entries/entry-form";
import {
  SavingsForm,
  type SavingsDefaults,
} from "@/components/savings/savings-form";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type CategoryOption = { id: string; name: string };

export function EntryRowActions({
  type,
  defaults,
  showCategory,
  categories,
  updateAction,
  onDelete,
  savings,
}: {
  type: EntryKind;
  defaults: EntryFormDefaults & { date: string };
  showCategory?: boolean;
  categories?: CategoryOption[];
  updateAction: (
    prev: EntryActionState,
    formData: FormData,
  ) => Promise<EntryActionState>;
  onDelete: () => Promise<EntryActionState | void>;
  savings?: SavingsDefaults;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [deleting, start] = useTransition();

  return (
    <div className="flex items-center gap-1">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={<Button type="button" size="sm" variant="ghost" />}
        >
          {t("common.edit")}
        </DialogTrigger>
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
          showCloseButton
        >
          <DialogHeader>
            <DialogTitle>{t(`entryActions.edit_${type}`)}</DialogTitle>
          </DialogHeader>
          {open && savings ? (
            <SavingsForm
              action={updateAction}
              defaults={savings}
              onSuccess={() => setOpen(false)}
            />
          ) : open ? (
            <EntryForm
              key="edit-entry"
              kind={type}
              action={updateAction}
              categories={categories}
              defaultDate={defaults.date}
              defaults={defaults}
              showCategory={showCategory}
              submitLabel={t("entryActions.saveChanges")}
              bare
              onSuccess={() => setOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={deleting}
        onClick={() =>
          start(async () => {
            const res = await onDelete();
            if (res?.error) toast.error(res.error);
          })
        }
      >
        {deleting ? t("entryActions.deleting") : t("common.delete")}
      </Button>
    </div>
  );
}
