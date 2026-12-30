"use server";

import { requireMembership } from "@/lib/budget/access";
import { CARRYOVER_NOTE_PREFIX } from "@/lib/budget/carryover-key";
import { revalidateMoneyPaths } from "@/lib/budget/revalidate-money";
import { getServerT } from "@/lib/funds/server-i18n";
import { toDateKey } from "@/lib/budget/calculations";
import { checkpoints, fromCents } from "@/lib/funds/ledger";
import { loadLedger } from "@/lib/funds/load-ledger";
import { formatCurrency } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { fundSourceSchema, type FundSourceInput } from "@/lib/validators/funds";

export type FundSourceActionState = {
  error?: string;
  success?: string;
  id?: string;
};

async function nameTaken(workspaceId: string, name: string, except?: string) {
  const hit = await prisma.fundSource.findFirst({
    where: {
      workspaceId,
      name: { equals: name, mode: "insensitive" },
      ...(except ? { id: { not: except } } : {}),
    },
    select: { id: true },
  });
  return Boolean(hit);
}

export async function createFundSourceAction(
  workspaceSlug: string,
  input: FundSourceInput,
): Promise<FundSourceActionState> {
  const { workspace } = await requireMembership(workspaceSlug);
  const { t } = await getServerT();
  const parsed = fundSourceSchema.safeParse(input);
  if (!parsed.success) return { error: t("fundSources.invalid") };
  const { name, kind, holder, savingsOnly } = parsed.data;
  if (await nameTaken(workspace.id, name)) {
    return { error: t("fundSources.duplicate") };
  }
  try {
    const row = await prisma.fundSource.create({
      data: {
        workspaceId: workspace.id,
        name,
        kind,
        holder: holder || null,
        savingsOnly,
      },
      select: { id: true },
    });
    revalidateMoneyPaths(workspaceSlug);
    return { success: t("fundSources.created"), id: row.id };
  } catch {
    return { error: t("fundSources.duplicate") };
  }
}

export async function updateFundSourceAction(
  workspaceSlug: string,
  id: string,
  input: FundSourceInput,
): Promise<FundSourceActionState> {
  const { workspace } = await requireMembership(workspaceSlug);
  const { t, locale } = await getServerT();
  const parsed = fundSourceSchema.safeParse(input);
  if (!parsed.success) return { error: t("fundSources.invalid") };
  const { name, kind, holder, savingsOnly } = parsed.data;
  if (await nameTaken(workspace.id, name, id)) {
    return { error: t("fundSources.duplicate") };
  }
  if (savingsOnly) {
    const today = toDateKey(new Date());
    const points = checkpoints(await loadLedger(workspace.id), today, today);
    const held = Math.max(0, ...points.map((p) => p.balances[id] ?? 0));
    if (held > 0) {
      return {
        error: t("accounts.cannotSavingsOnly", {
          amount: formatCurrency(fromCents(held), workspace.currency, locale),
        }),
      };
    }
  }
  const res = await prisma.fundSource.updateMany({
    where: { id, workspaceId: workspace.id },
    data: { name, kind, holder: holder || null, savingsOnly },
  });
  if (res.count === 0) return { error: t("fundSources.notFound") };
  revalidateMoneyPaths(workspaceSlug);
  return { success: t("fundSources.updated"), id };
}

/** Delete an unused source; archive one that already has history. */
export async function removeFundSourceAction(
  workspaceSlug: string,
  id: string,
): Promise<FundSourceActionState> {
  const { workspace } = await requireMembership(workspaceSlug);
  const { t } = await getServerT();
  const source = await prisma.fundSource.findFirst({
    where: { id, workspaceId: workspace.id },
    select: {
      _count: {
        select: {
          allocations: true,
          savings: true,
          transfersIn: true,
          transfersOut: true,
          incomes: {
            where: {
              OR: [
                { note: null },
                { NOT: { note: { startsWith: CARRYOVER_NOTE_PREFIX } } },
              ],
            },
          },
        },
      },
    },
  });
  if (!source) return { error: t("fundSources.notFound") };

  if (Object.values(source._count).some((n) => n > 0)) {
    await prisma.fundSource.update({
      where: { id },
      data: { isArchived: true },
    });
    revalidateMoneyPaths(workspaceSlug);
    return { success: t("fundSources.archivedMsg") };
  }
  await prisma.incomeEntry.deleteMany({ where: { fundSourceId: id } });
  await prisma.fundSource.delete({ where: { id } });
  revalidateMoneyPaths(workspaceSlug);
  return { success: t("fundSources.removed") };
}

export async function restoreFundSourceAction(
  workspaceSlug: string,
  id: string,
): Promise<FundSourceActionState> {
  const { workspace } = await requireMembership(workspaceSlug);
  const { t } = await getServerT();
  const res = await prisma.fundSource.updateMany({
    where: { id, workspaceId: workspace.id },
    data: { isArchived: false },
  });
  if (res.count === 0) return { error: t("fundSources.notFound") };
  revalidateMoneyPaths(workspaceSlug);
  return { success: t("fundSources.updated") };
}
