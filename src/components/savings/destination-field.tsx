"use client";

import { useId } from "react";
import { Plus } from "lucide-react";
import { FundSourceDialog } from "@/components/funds/fund-source-dialog";
import { useFunds } from "@/components/funds/funds-provider";
import {
  selectClass,
  SourceIcon,
  sourceLabel,
} from "@/components/funds/source-ui";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { impliedSavingsType, SAVINGS_TYPES } from "@/lib/funds/kinds";
import { cn } from "@/lib/utils";
import type { SavingsType } from "@/types/prisma";

export function DestinationField({
  account,
  type,
  sameAs,
  allowNone,
  disabled,
  onChange,
}: {
  account: string;
  type: SavingsType;
  /** The single account money comes from, if any. */
  sameAs?: string;
  allowNone?: boolean;
  disabled?: boolean;
  onChange: (next: { account: string; type: SavingsType }) => void;
}) {
  const t = useT();
  const funds = useFunds();
  const uid = useId();
  if (!funds) return null;

  const options = funds.sources.filter(
    (s) => !s.isArchived || s.id === account,
  );
  const everyday = options.filter((s) => !s.savingsOnly);
  const investments = options.filter((s) => s.savingsOnly);
  const selected = funds.sources.find((s) => s.id === account);
  const implied = impliedSavingsType(selected?.kind);
  // A dedicated investment account decides the type itself.
  const types =
    implied && type === implied
      ? [implied]
      : (SAVINGS_TYPES as readonly SavingsType[]);
  const none = allowNone || options.length === 0;

  const choose = (
    id: string,
    kind = funds.sources.find((s) => s.id === id)?.kind,
  ) => {
    const next = impliedSavingsType(kind);
    onChange({ account: id, type: next ?? (implied ? "REGULAR" : type) });
  };

  const option = (s: (typeof options)[number]) => (
    <option key={s.id} value={s.id}>
      {sourceLabel(s, "")}
      {s.id === sameAs ? ` (${t("savingsFlow.sameAccount")})` : ""}
    </option>
  );

  return (
    <div className="space-y-3 rounded-xl border border-hearth-moss/20 bg-hearth-moss/5 p-3 sm:p-4">
      <input type="hidden" name="savingsType" value={type} />
      <div className="space-y-1.5">
        <Label htmlFor={uid}>{t("savingsFlow.saveIn")}</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            id={uid}
            name="savedInId"
            className={selectClass}
            value={account}
            required={!none}
            disabled={disabled}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="" disabled={!none}>
              {t(none ? "fundSources.unassigned" : "savingsFlow.chooseAccount")}
            </option>
            {investments.length > 0 && everyday.length > 0 ? (
              <>
                <optgroup label={t("accounts.investments")}>
                  {investments.map(option)}
                </optgroup>
                <optgroup label={t("accounts.everyday")}>
                  {everyday.map(option)}
                </optgroup>
              </>
            ) : (
              options.map(option)
            )}
          </select>
          <FundSourceDialog
            workspaceSlug={funds.workspaceSlug}
            purpose="savings"
            onSaved={(id, kind) => choose(id, kind)}
            trigger={
              <Button
                type="button"
                variant="outline"
                className="h-10 shrink-0"
                disabled={disabled}
              >
                <Plus />
                {t("fundSources.newSource")}
              </Button>
            }
          />
        </div>
        {options.length === 0 ? (
          <p className="text-xs text-hearth-ink/60">
            {t("savingsFlow.noAccounts")}
          </p>
        ) : null}
      </div>

      <fieldset disabled={disabled}>
        <legend className="mb-1.5 text-sm font-medium">
          {t("savingsFlow.saveAs")}
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {types.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={type === k}
              onClick={() => onChange({ account, type: k })}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                type === k
                  ? "border-hearth-moss bg-hearth-moss text-primary-foreground"
                  : "border-border bg-white/50 text-hearth-ink/75 hover:border-hearth-moss/40",
              )}
            >
              <SourceIcon kind={k} className="size-3.5" />
              {t(`savingsTypes.${k}`)}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
