"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { FundSourceDialog } from "@/components/funds/fund-source-dialog";
import { useFunds } from "@/components/funds/funds-provider";
import { selectClass, sourceLabel } from "@/components/funds/source-ui";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function IncomeSourceField({
  initial,
  editing,
  disabled,
}: {
  initial?: string;
  editing?: boolean;
  disabled?: boolean;
}) {
  const t = useT();
  const funds = useFunds();
  const uid = useId();
  const options = (funds?.sources ?? []).filter(
    (s) => (!s.isArchived && !s.savingsOnly) || s.id === initial,
  );
  const [value, setValue] = useState(
    initial ?? (options.length === 1 ? options[0].id : ""),
  );
  if (!funds) return null;

  // Older entries without a place may stay unassigned.
  const allowNone = (editing && !initial) || options.length === 0;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={uid}>{t("fundSources.keptIn")}</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          id={uid}
          name="fundSourceId"
          className={selectClass}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required={!allowNone}
          disabled={disabled}
        >
          <option value="" disabled={!allowNone}>
            {t(allowNone ? "fundSources.unassigned" : "fundSources.choose")}
          </option>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {sourceLabel(s, "")}
            </option>
          ))}
        </select>
        <FundSourceDialog
          workspaceSlug={funds.workspaceSlug}
          purpose="everyday"
          onSaved={setValue}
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
    </div>
  );
}
