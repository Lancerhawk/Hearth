"use server";

import { requireMembership } from "@/lib/budget/access";
import { toDateKey } from "@/lib/budget/calculations";
import { ensureMonthlyBudget, periodFromDate } from "@/lib/budget/period";
import { revalidateMoneyPaths } from "@/lib/budget/revalidate-money";
import { checkReceivingAccount, parseDay } from "@/lib/funds/accounts-check";
import { FundsError, tryGuardedWrite } from "@/lib/funds/guard";
import { getServerT } from "@/lib/funds/server-i18n";
import { transferSchema } from "@/lib/validators/funds";

export type TransferState = { error?: string; success?: string };

export async function createTransferAction(
  workspaceSlug: string,
  input: {
    from: string;
    to: string;
    amount: string;
    date: string;
    note: string;
  },
): Promise<TransferState> {
  const { workspace, user } = await requireMembership(workspaceSlug);
  const { t } = await getServerT();
  const parsed = transferSchema.safeParse(input);
  const movedOn = parsed.success ? parseDay(parsed.data.date) : null;
  if (!parsed.success || !movedOn) return { error: t("transfers.invalid") };
  if (parsed.data.date > toDateKey(new Date())) {
    return { error: t("transfers.future") };
  }
  const { from, to, amount, note } = parsed.data;
  const { year, month } = periodFromDate(movedOn);
  const budget = await ensureMonthlyBudget(workspace.id, year, month);

  const res = await tryGuardedWrite(workspace, "transfer", async ({ db }) => {
    if (from) {
      const found = await db.fundSource.count({
        where: { id: from, workspaceId: workspace.id },
      });
      if (!found) throw new FundsError("fundSources.notFound");
    }
    if (!to) throw new FundsError("fundSources.required");
    const toId = await checkReceivingAccount(db, workspace.id, to, {
      everyday: true,
    });
    await db.accountTransfer.create({
      data: {
        amount,
        movedOn,
        note: note || null,
        fromId: from || null,
        toId,
        budgetId: budget.id,
        createdById: user.id,
      },
    });
  });
  if (!res.ok) return { error: res.error };
  revalidateMoneyPaths(workspaceSlug);
  return { success: t("transfers.done") };
}

export async function deleteTransferAction(
  workspaceSlug: string,
  id: string,
): Promise<TransferState> {
  const { workspace } = await requireMembership(workspaceSlug);
  const { t } = await getServerT();
  const res = await tryGuardedWrite(workspace, "income", ({ db }) =>
    db.accountTransfer.deleteMany({
      where: { id, budget: { workspaceId: workspace.id } },
    }),
  );
  if (!res.ok) return { error: res.error };
  revalidateMoneyPaths(workspaceSlug);
  return { success: t("transfers.deleted") };
}
