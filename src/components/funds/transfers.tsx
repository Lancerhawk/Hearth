"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { ArrowLeftRight, ArrowRight, ArrowUpDown, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createTransferAction,
  deleteTransferAction,
} from "@/actions/transfers";
import { FormBanner } from "@/components/design/form-banner";
import { useFunds } from "@/components/funds/funds-provider";
import { selectClass, sourceLabel } from "@/components/funds/source-ui";
import { useLocale } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { availableAt, fromCents, toCents } from "@/lib/funds/ledger";
import { defaultSource } from "@/lib/funds/split-state";
import { formatCurrency } from "@/lib/money";

export function TransferButton() {
  const { t } = useLocale();
  const funds = useFunds();
  const [open, setOpen] = useState(false);
  if (!funds) return null;
  const targets = funds.sources.filter((s) => !s.isArchived && !s.savingsOnly);
  const hasUnassigned = funds.movements.some((m) => m.source === "");
  if (targets.length + (hasUnassigned ? 1 : 0) < 2 || targets.length === 0) {
    return null;
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" />}>
        <ArrowLeftRight />
        {t("transfers.action")}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("transfers.title")}</DialogTitle>
          <DialogDescription>{t("transfers.description")}</DialogDescription>
        </DialogHeader>
        {open ? <TransferForm onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function TransferForm({ onDone }: { onDone: () => void }) {
  const { t, locale } = useLocale();
  const funds = useFunds()!;
  const uid = useId();
  const [date, setDate] = useState(funds.today);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : funds.today;
  const available = useMemo(
    () => availableAt(funds.movements, day, funds.today),
    [funds, day],
  );
  const byId = new Map(funds.sources.map((s) => [s.id, s]));
  const name = (id: string) =>
    sourceLabel(byId.get(id), t("fundSources.unassigned"));
  const money = (c: number) =>
    formatCurrency(fromCents(c), funds.currency, locale);
  const targets = funds.sources
    .filter((s) => !s.isArchived && !s.savingsOnly)
    .map((s) => s.id);
  const origins = [
    ...funds.sources
      .filter((s) => targets.includes(s.id) || (available[s.id] ?? 0) > 0)
      .map((s) => s.id),
    ...((available[""] ?? 0) > 0 ? [""] : []),
  ];

  const [from, setFrom] = useState(() => defaultSource(available, origins));
  const [to, setTo] = useState(() => targets.find((x) => x !== from) ?? "");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const have = available[from] ?? 0;
  const want = toCents(Number(amount) || 0);
  const over = want > have;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (over) return;
        start(async () => {
          const res = await createTransferAction(funds.workspaceSlug, {
            from,
            to,
            amount,
            date,
            note,
          });
          if (res.error) return setError(res.error);
          toast.success(res.success);
          onDone();
        });
      }}
    >
      {error ? <FormBanner tone="error">{error}</FormBanner> : null}
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-from`}>{t("transfers.from")}</Label>
          <select
            id={`${uid}-from`}
            className={selectClass}
            value={from}
            onChange={(e) => {
              const next = e.target.value;
              setFrom(next);
              if (next === to) setTo(targets.find((x) => x !== next) ?? "");
            }}
          >
            {origins.map((o) => (
              <option key={o} value={o}>
                {name(o)} —{" "}
                {t("split.available", { amount: money(available[o] ?? 0) })}
              </option>
            ))}
          </select>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="row-span-2 mt-5"
          aria-label={t("transfers.swap")}
          disabled={!targets.includes(from)}
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
        >
          <ArrowUpDown />
        </Button>
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-to`}>{t("transfers.to")}</Label>
          <select
            id={`${uid}-to`}
            className={selectClass}
            value={to}
            required
            onChange={(e) => setTo(e.target.value)}
          >
            {targets
              .filter((o) => o !== from)
              .map((o) => (
                <option key={o} value={o}>
                  {name(o)}
                </option>
              ))}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-amount`}>{t("money.amount")}</Label>
          <Input
            id={`${uid}-amount`}
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            value={amount}
            aria-invalid={over || undefined}
            onChange={(e) => setAmount(e.target.value)}
          />
          {have > 0 ? (
            <button
              type="button"
              className="text-xs font-medium text-hearth-moss hover:underline"
              onClick={() => setAmount(String(fromCents(have)))}
            >
              {t("split.useMax")} ({money(have)})
            </button>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-date`}>{t("money.date")}</Label>
          <Input
            id={`${uid}-date`}
            type="date"
            required
            max={funds.today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>
      {over ? (
        <FormBanner tone="error">
          {t("split.short", {
            source: name(from),
            available: money(have),
            missing: money(want - have),
          })}
        </FormBanner>
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-note`}>{t("money.note")}</Label>
        <Input
          id={`${uid}-note`}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={pending || over || !to}
      >
        {pending ? t("common.loading") : t("transfers.submit")}
      </Button>
    </form>
  );
}

export type TransferItem = {
  id: string;
  from: string;
  to: string;
  amount: number;
  date: string;
  note: string | null;
};

export function TransferList({
  workspaceSlug,
  items,
  currency,
}: {
  workspaceSlug: string;
  items: TransferItem[];
  currency: string;
}) {
  const { t, locale } = useLocale();
  const [pending, start] = useTransition();
  if (items.length === 0) {
    return <p className="text-sm text-hearth-ink/55">{t("transfers.none")}</p>;
  }
  const none = t("fundSources.unassigned");
  return (
    <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/70 bg-[color-mix(in_srgb,var(--hearth-paper)_32%,white)]">
      {items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-hearth-ink">
              {i.from || none}
              <ArrowRight
                aria-label="→"
                className="size-3.5 text-hearth-ink/45"
              />
              {i.to || none}
            </p>
            <p className="text-xs break-words text-hearth-ink/55">
              {i.date}
              {i.note ? ` · ${i.note}` : ""}
            </p>
          </div>
          <span className="font-heading tabular-money text-hearth-ink">
            {formatCurrency(i.amount, currency, locale)}
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={pending}
            aria-label={`${t("common.delete")} ${i.from || none} → ${i.to || none}`}
            onClick={() =>
              start(async () => {
                const res = await deleteTransferAction(workspaceSlug, i.id);
                if (res.error) toast.error(res.error);
                else toast.success(res.success);
              })
            }
          >
            <Trash2 />
          </Button>
        </li>
      ))}
    </ul>
  );
}
