"use client";

import {
  startTransition,
  useActionState,
  useId,
  useMemo,
  useState,
} from "react";
import { ArrowDownToLine, ArrowUpFromLine, History } from "lucide-react";
import type { EntryActionState } from "@/actions/entries";
import { FormBanner } from "@/components/design/form-banner";
import { Surface } from "@/components/design/surface";
import { useFunds } from "@/components/funds/funds-provider";
import { selectClass, sourceLabel } from "@/components/funds/source-ui";
import { SplitField } from "@/components/funds/split-field";
import { useLocale } from "@/components/i18n/locale-provider";
import { DestinationField } from "@/components/savings/destination-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Allocation } from "@/lib/funds/allocation";
import {
  holdingKey,
  parseHoldingKey,
  withdrawableAt,
} from "@/lib/funds/holdings";
import { impliedSavingsType, SAVINGS_FLOWS } from "@/lib/funds/kinds";
import { fromCents, toCents } from "@/lib/funds/ledger";
import { withoutEntry } from "@/lib/funds/split-state";
import { formatCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { SavingsFlow, SavingsType } from "@/types/prisma";

export type SavingsDefaults = {
  entryId: string;
  flow: SavingsFlow;
  title: string;
  amount: string;
  date: string;
  note: string;
  account: string;
  type: SavingsType;
  allocations: Allocation[];
};

export type SavingsPreset = {
  flow?: SavingsFlow;
  account?: string;
  type?: SavingsType;
};

const flowIcons = {
  DEPOSIT: ArrowDownToLine,
  WITHDRAWAL: ArrowUpFromLine,
  OPENING: History,
};

export function SavingsForm({
  action,
  defaults,
  preset,
  onSuccess,
}: {
  action: (prev: EntryActionState, data: FormData) => Promise<EntryActionState>;
  defaults?: SavingsDefaults;
  preset?: SavingsPreset;
  onSuccess?: () => void;
}) {
  const { t, locale } = useLocale();
  const funds = useFunds()!;
  const uid = useId();
  const byId = new Map(funds.sources.map((s) => [s.id, s]));
  const name = (id: string) =>
    sourceLabel(byId.get(id), t("fundSources.unassigned"));
  const money = (c: number) =>
    formatCurrency(fromCents(c), funds.currency, locale);

  const [flow, setFlow] = useState<SavingsFlow>(
    defaults?.flow ?? preset?.flow ?? "DEPOSIT",
  );
  const [title, setTitle] = useState(defaults?.title ?? "");
  const [amount, setAmount] = useState(defaults?.amount ?? "");
  const [date, setDate] = useState(defaults?.date ?? funds.today);
  const [note, setNote] = useState(defaults?.note ?? "");
  const [target, setTarget] = useState<{
    account: string;
    type: SavingsType;
  } | null>(() => {
    if (defaults) return { account: defaults.account, type: defaults.type };
    if (preset?.flow === "WITHDRAWAL" && preset.type) {
      return { account: preset.account ?? "", type: preset.type };
    }
    const chosen = preset?.account ? byId.get(preset.account) : undefined;
    if (chosen && !chosen.isArchived) {
      return {
        account: chosen.id,
        type: preset?.type ?? impliedSavingsType(chosen.kind) ?? "REGULAR",
      };
    }
    return null;
  });
  const [sources, setSources] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [moveTo, setMoveTo] = useState<string | null>(
    defaults?.flow === "WITHDRAWAL"
      ? (defaults.allocations[0]?.source ?? "")
      : null,
  );
  const [round, setRound] = useState(0);
  const [dismissed, setDismissed] = useState<EntryActionState | null>(null);

  const [state, formAction, pending] = useActionState(
    async (prev: EntryActionState, data: FormData) => {
      const res = await action(prev, data);
      if (res.success) {
        if (!defaults) {
          setTitle("");
          setAmount("");
          setNote("");
          setDate(funds.today);
          setTarget(null);
          setMoveTo(null);
          setBlocked(false);
          setRound((r) => r + 1);
        }
        onSuccess?.();
      }
      return res;
    },
    {},
  );

  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : funds.today;
  const cents = toCents(Math.max(0, Number(amount) || 0));
  const from = flow === "DEPOSIT" ? sources.split(",") : [];
  const sameAs = from.length === 1 && from[0] ? from[0] : undefined;
  const usable = (id?: string) => {
    const s = id ? byId.get(id) : undefined;
    return s && !s.isArchived ? s.id : "";
  };

  const holdings = useMemo(() => {
    if (!funds.holdings) return {};
    const own = defaults ? funds.holdings.byRef[defaults.entryId] : undefined;
    return withdrawableAt(
      withoutEntry(funds.holdings.movements, own),
      day,
      funds.today,
    );
  }, [funds, day, defaults]);
  const holdingKeys = Object.keys(holdings).sort(
    (a, b) => holdings[b] - holdings[a],
  );

  const everyday = funds.sources.filter(
    (s) =>
      (!s.isArchived && !s.savingsOnly) ||
      (defaults?.flow === "WITHDRAWAL" &&
        s.id === defaults.allocations[0]?.source),
  );

  let dest = target ?? {
    account: flow === "DEPOSIT" ? usable(sameAs) : "",
    type: "REGULAR" as SavingsType,
  };
  let held = 0;
  let to = "";
  if (flow === "WITHDRAWAL") {
    const wanted = target ? holdingKey(target.account, target.type) : "";
    const key =
      wanted in holdings
        ? wanted
        : (holdingKeys.find(
            (k) => target && parseHoldingKey(k).account === target.account,
          ) ?? holdingKeys[0]);
    if (key) {
      dest = parseHoldingKey(key);
      held = holdings[key];
    }
    to =
      moveTo ??
      everyday.find((s) => s.id === dest.account)?.id ??
      everyday[0]?.id ??
      "";
  }

  const holdingLabel = (account: string, type: SavingsType) =>
    `${name(account)} · ${t(`savingsTypes.${type}`)}`;
  const invalid =
    flow === "DEPOSIT"
      ? blocked
      : flow === "WITHDRAWAL"
        ? holdingKeys.length === 0 || cents > held
        : false;

  let preview = "";
  if (cents > 0 && !invalid) {
    const where = holdingLabel(dest.account, dest.type);
    const amt = money(cents);
    if (flow === "OPENING") {
      preview = t("savingsFlow.previewOpening", { amount: amt, to: where });
    } else if (flow === "WITHDRAWAL") {
      preview = t("savingsFlow.preview", {
        amount: amt,
        from: where,
        to: name(to),
      });
    } else if (sameAs && sameAs === dest.account) {
      preview = t("savingsFlow.previewSame", { amount: amt, to: where });
    } else if (dest.account || funds.sources.length === 0) {
      preview = t("savingsFlow.preview", {
        amount: amt,
        from: from.map(name).join(" + "),
        to: where,
      });
    }
  }

  const form = (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (invalid) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <input type="hidden" name="flow" value={flow} />
      {!defaults ? (
        <div className="space-y-2">
          <div
            role="group"
            className="grid grid-cols-3 gap-1 rounded-xl bg-hearth-ink/5 p-1"
          >
            {SAVINGS_FLOWS.map((f) => {
              const Icon = flowIcons[f];
              return (
                <button
                  key={f}
                  type="button"
                  aria-pressed={flow === f}
                  disabled={pending}
                  onClick={() => {
                    setFlow(f);
                    setDismissed(state);
                    setTarget(null);
                    setBlocked(false);
                    setRound((r) => r + 1);
                    if (f !== "DEPOSIT" && date > funds.today)
                      setDate(funds.today);
                  }}
                  className={cn(
                    "flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-medium transition-colors sm:flex-row sm:gap-1.5 sm:text-sm",
                    flow === f
                      ? "bg-white text-hearth-ink shadow-sm"
                      : "text-hearth-ink/60 hover:text-hearth-ink",
                  )}
                >
                  <Icon aria-hidden className="size-4" />
                  {t(`savingsFlow.${f}`)}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-hearth-ink/60">
            {t(`savingsFlow.hint${flow}`)}
          </p>
        </div>
      ) : (
        <p className="text-xs text-hearth-ink/60">
          {t(`savingsFlow.hint${flow}`)}
        </p>
      )}

      {state.error && dismissed !== state ? (
        <FormBanner tone="error">{state.error}</FormBanner>
      ) : null}
      {state.success && dismissed !== state ? (
        <FormBanner tone="success">{state.success}</FormBanner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${uid}-title`}>{t("money.title")}</Label>
          <Input
            id={`${uid}-title`}
            name="title"
            required
            maxLength={120}
            placeholder={t(`savingsFlow.titlePlaceholder${flow}`)}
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
            required
            max={flow === "DEPOSIT" ? undefined : funds.today}
            disabled={pending}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      {flow === "DEPOSIT" ? (
        <SplitField
          key={round}
          amount={Number(amount) || 0}
          date={date}
          mode="save"
          entryId={defaults?.entryId}
          initial={defaults?.allocations}
          disabled={pending}
          onBlockedChange={setBlocked}
          onAmountChange={(v) => setAmount(String(v))}
          onSourcesChange={setSources}
        />
      ) : null}

      {flow === "WITHDRAWAL" ? (
        holdingKeys.length === 0 ? (
          <FormBanner tone="error">{t("savingsFlow.nothing")}</FormBanner>
        ) : (
          <div className="space-y-3 rounded-xl border border-border/70 bg-white/40 p-3 sm:p-4">
            <input type="hidden" name="savedInId" value={dest.account} />
            <input type="hidden" name="savingsType" value={dest.type} />
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-holding`}>
                {t("savingsFlow.withdrawFrom")}
              </Label>
              <select
                id={`${uid}-holding`}
                className={selectClass}
                value={holdingKey(dest.account, dest.type)}
                disabled={pending}
                onChange={(e) => {
                  setTarget(parseHoldingKey(e.target.value));
                  if (!defaults) setMoveTo(null);
                }}
              >
                {holdingKeys.map((k) => {
                  const h = parseHoldingKey(k);
                  return (
                    <option key={k} value={k}>
                      {holdingLabel(h.account, h.type)} — {money(holdings[k])}
                    </option>
                  );
                })}
              </select>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-hearth-ink/60 tabular-money">
                <span>
                  {t("savingsFlow.canWithdraw", { amount: money(held) })}
                </span>
                <button
                  type="button"
                  className="font-medium text-hearth-moss hover:underline"
                  disabled={pending}
                  onClick={() => setAmount(String(fromCents(held)))}
                >
                  {t("split.useMax")}
                </button>
              </div>
            </div>
            {cents > held ? (
              <div role="alert">
                <FormBanner tone="error">
                  {t("savingsFlow.overWithdraw", {
                    available: money(held),
                    source: holdingLabel(dest.account, dest.type),
                    missing: money(cents - held),
                  })}
                </FormBanner>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-to`}>{t("savingsFlow.moveTo")}</Label>
              <select
                id={`${uid}-to`}
                name="moveToId"
                className={selectClass}
                value={to}
                disabled={pending}
                onChange={(e) => setMoveTo(e.target.value)}
              >
                {everyday.length === 0 || to === "" ? (
                  <option value="">{t("fundSources.unassigned")}</option>
                ) : null}
                {everyday.map((s) => (
                  <option key={s.id} value={s.id}>
                    {sourceLabel(s, "")}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )
      ) : (
        <DestinationField
          account={dest.account}
          type={dest.type}
          sameAs={sameAs}
          allowNone={defaults?.account === ""}
          disabled={pending}
          onChange={setTarget}
        />
      )}

      {preview ? (
        <p
          aria-live="polite"
          className="rounded-lg bg-hearth-moss/10 px-3 py-2 text-sm font-medium break-words text-hearth-moss tabular-money"
        >
          {preview}
        </p>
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
        disabled={pending || invalid}
      >
        {pending
          ? t("common.loading")
          : t(
              defaults
                ? "entryActions.saveChanges"
                : `savingsFlow.submit${flow}`,
            )}
      </Button>
    </form>
  );

  if (defaults) return form;
  return (
    <div id="savings-form" className="scroll-mt-24">
      <Surface tone="quiet" className="p-4 sm:p-5">
        {form}
      </Surface>
    </div>
  );
}
