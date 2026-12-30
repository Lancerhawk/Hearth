"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  createFundSourceAction,
  updateFundSourceAction,
} from "@/actions/fund-sources";
import { FormBanner } from "@/components/design/form-banner";
import { SourceIcon } from "@/components/funds/source-ui";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FundSourceInfo } from "@/lib/funds/balances";
import { cn } from "@/lib/utils";
import { FUND_SOURCE_KINDS } from "@/lib/validators/funds";
import type { FundSourceKind } from "@/types/prisma";

export function FundSourceDialog({
  workspaceSlug,
  source,
  trigger,
  triggerLabel,
  onSaved,
}: {
  workspaceSlug: string;
  source?: FundSourceInfo;
  trigger: React.ReactElement;
  triggerLabel?: string;
  onSaved?: (id: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} aria-label={triggerLabel} />
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t(source ? "fundSources.editSource" : "fundSources.newSource")}
          </DialogTitle>
        </DialogHeader>
        {open ? (
          <SourceForm
            workspaceSlug={workspaceSlug}
            source={source}
            onDone={(id) => {
              setOpen(false);
              onSaved?.(id);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SourceForm({
  workspaceSlug,
  source,
  onDone,
}: {
  workspaceSlug: string;
  source?: FundSourceInfo;
  onDone: (id: string) => void;
}) {
  const t = useT();
  const uid = useId();
  const [name, setName] = useState(source?.name ?? "");
  const [kind, setKind] = useState<FundSourceKind>(source?.kind ?? "BANK");
  const [holder, setHolder] = useState(source?.holder ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        // Portaled dialogs still bubble submit to an outer entry form.
        e.stopPropagation();
        start(async () => {
          const input = { name, kind, holder };
          const res = source
            ? await updateFundSourceAction(workspaceSlug, source.id, input)
            : await createFundSourceAction(workspaceSlug, input);
          if (res.error || !res.id) {
            setError(res.error ?? t("fundSources.invalid"));
            return;
          }
          toast.success(res.success);
          onDone(res.id);
        });
      }}
    >
      {error ? <FormBanner tone="error">{error}</FormBanner> : null}
      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-name`}>{t("fundSources.name")}</Label>
        <Input
          id={`${uid}-name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("fundSources.namePlaceholder")}
          maxLength={60}
          required
          autoFocus
        />
      </div>
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-sm font-medium">
          {t("fundSources.kind")}
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FUND_SOURCE_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "flex h-10 items-center justify-center gap-1.5 rounded-xl border text-sm transition-colors",
                kind === k
                  ? "border-hearth-moss bg-hearth-moss text-primary-foreground"
                  : "border-border hover:border-hearth-moss/40",
              )}
            >
              <SourceIcon kind={k} />
              {t(`fundSources.kind${k}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-holder`}>{t("fundSources.holder")}</Label>
        <Input
          id={`${uid}-holder`}
          value={holder}
          onChange={(e) => setHolder(e.target.value)}
          placeholder={t("fundSources.holderPlaceholder")}
          maxLength={60}
        />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending
          ? t("common.loading")
          : t(source ? "common.save" : "fundSources.create")}
      </Button>
    </form>
  );
}
