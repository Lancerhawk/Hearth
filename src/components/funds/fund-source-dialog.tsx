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
import {
  EVERYDAY_KINDS,
  INVESTMENT_KINDS,
  isInvestmentKind,
} from "@/lib/funds/kinds";
import type { FundSourceKind } from "@/types/prisma";

type Purpose = "any" | "everyday" | "savings";

export function FundSourceDialog({
  workspaceSlug,
  source,
  trigger,
  triggerLabel,
  onSaved,
  purpose = "any",
}: {
  workspaceSlug: string;
  source?: FundSourceInfo;
  trigger: React.ReactElement;
  triggerLabel?: string;
  onSaved?: (id: string, kind: FundSourceKind) => void;
  /** Limits choices when opened from a specific form. */
  purpose?: Purpose;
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
            purpose={purpose}
            onDone={(id, kind) => {
              setOpen(false);
              onSaved?.(id, kind);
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
  purpose,
  onDone,
}: {
  workspaceSlug: string;
  source?: FundSourceInfo;
  purpose: Purpose;
  onDone: (id: string, kind: FundSourceKind) => void;
}) {
  const t = useT();
  const uid = useId();
  const [name, setName] = useState(source?.name ?? "");
  const [kind, setKind] = useState<FundSourceKind>(source?.kind ?? "BANK");
  const [holder, setHolder] = useState(source?.holder ?? "");
  const [savingsOnly, setSavingsOnly] = useState(source?.savingsOnly ?? false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const groups: Array<[string, readonly FundSourceKind[]]> = [
    ["accounts.everyday", EVERYDAY_KINDS],
    ...(purpose === "everyday"
      ? []
      : ([["accounts.investments", INVESTMENT_KINDS]] as Array<
          [string, readonly FundSourceKind[]]
        >)),
  ];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        // Portaled dialogs still bubble submit to an outer entry form.
        e.stopPropagation();
        start(async () => {
          const input = { name, kind, holder, savingsOnly };
          const res = source
            ? await updateFundSourceAction(workspaceSlug, source.id, input)
            : await createFundSourceAction(workspaceSlug, input);
          if (res.error || !res.id) {
            setError(res.error ?? t("fundSources.invalid"));
            return;
          }
          toast.success(res.success);
          onDone(res.id, kind);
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
      <fieldset className="space-y-3">
        <legend className="mb-1.5 text-sm font-medium">
          {t("fundSources.kind")}
        </legend>
        {groups.map(([label, kinds]) => (
          <div key={label} className="space-y-1.5">
            {groups.length > 1 ? (
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-hearth-ink/50">
                {t(label)}
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              {kinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k);
                    if (!source && purpose !== "everyday") {
                      setSavingsOnly(isInvestmentKind(k));
                    }
                  }}
                  className={cn(
                    "flex min-h-10 items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-sm transition-colors",
                    kind === k
                      ? "border-hearth-moss bg-hearth-moss text-primary-foreground"
                      : "border-border hover:border-hearth-moss/40",
                  )}
                >
                  <SourceIcon kind={k} />
                  <span className="min-w-0 leading-tight">
                    {t(`fundSources.kind${k}`)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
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
      {purpose !== "everyday" ? (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 p-3">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[var(--hearth-moss)]"
            checked={savingsOnly}
            onChange={(e) => setSavingsOnly(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium">
              {t("accounts.savingsOnly")}
            </span>
            <span className="block text-xs text-hearth-ink/55">
              {t("accounts.savingsOnlyHint")}
            </span>
          </span>
        </label>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending
          ? t("common.loading")
          : t(source ? "common.save" : "fundSources.create")}
      </Button>
    </form>
  );
}
