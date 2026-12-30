import {
  Banknote,
  CalendarClock,
  ChartPie,
  CircleDashed,
  Coins,
  Landmark,
  Lock,
  Package,
  PiggyBank,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { FundSourceKind, SavingsType } from "@/types/prisma";

export const selectClass =
  "h-10 w-full min-w-0 rounded-xl border border-input bg-[color-mix(in_srgb,var(--hearth-paper)_30%,white)] px-2.5 text-base text-hearth-ink outline-none focus-visible:border-hearth-moss/55 focus-visible:ring-3 focus-visible:ring-hearth-moss/25 disabled:opacity-50 md:text-sm";

const icons = {
  CASH: Banknote,
  BANK: Landmark,
  WALLET: Wallet,
  OTHER: Package,
  REGULAR: PiggyBank,
  FIXED_DEPOSIT: Lock,
  RECURRING_DEPOSIT: CalendarClock,
  STOCKS: TrendingUp,
  MUTUAL_FUND: ChartPie,
  PROVIDENT_FUND: ShieldCheck,
  GOLD: Coins,
} as const;

export function SourceIcon({
  kind,
  className,
}: {
  kind: FundSourceKind | SavingsType | null;
  className?: string;
}) {
  const Icon = kind ? icons[kind] : CircleDashed;
  return <Icon aria-hidden className={cn("size-4 shrink-0", className)} />;
}

export function sourceLabel(
  source: { name: string; holder?: string | null } | undefined | null,
  unassigned: string,
) {
  if (!source?.name) return unassigned;
  return source.holder ? `${source.name} · ${source.holder}` : source.name;
}
