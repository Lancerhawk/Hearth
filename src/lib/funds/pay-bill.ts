import type { GuardContext } from "@/lib/funds/guard";
import { FundsError, tryGuardedWrite } from "@/lib/funds/guard";
import { billDate } from "@/lib/funds/ledger";
import { filedDate } from "@/lib/funds/load-ledger";
import { resolveAllocations } from "@/lib/funds/resolve-allocations";
import { toNumber } from "@/lib/money";

type Workspace = { id: string; currency: string };

async function loadBill(ctx: GuardContext, workspaceId: string, id: string) {
  const bill = await ctx.db.billInstance.findFirst({
    where: { id, budget: { workspaceId } },
    include: {
      recurringBill: { select: { name: true } },
      budget: { select: { year: true, month: true } },
      allocations: { select: { amount: true, fundSourceId: true } },
    },
  });
  if (!bill) throw new FundsError("billPay.notFound");
  const date = billDate(
    filedDate(bill.dueDate, bill.budget.year, bill.budget.month),
    ctx.today,
  );
  return { bill, date };
}

/** Change a bill's status, drawing from funds when it is paid. */
export function setBillStatus(
  workspace: Workspace,
  id: string,
  status: "PENDING" | "PAID" | "SKIPPED",
  raw: string | null,
) {
  return tryGuardedWrite(workspace, "spend", async (ctx) => {
    const { bill, date } = await loadBill(ctx, workspace.id, id);
    const create =
      status === "PAID"
        ? await resolveAllocations(ctx, {
            workspaceId: workspace.id,
            amount: toNumber(bill.amount),
            date,
            raw,
            existing: bill.status === "PAID" ? bill : undefined,
          })
        : [];
    await ctx.db.billInstance.update({
      where: { id },
      data: {
        status,
        paidAt: status === "PAID" ? (bill.paidAt ?? new Date()) : null,
        allocations: { deleteMany: {}, create },
      },
    });
    return bill.recurringBill.name;
  });
}

export function setBillAmount(
  workspace: Workspace,
  id: string,
  amount: number,
  raw: FormDataEntryValue | null,
) {
  return tryGuardedWrite(workspace, "spend", async (ctx) => {
    const { bill, date } = await loadBill(ctx, workspace.id, id);
    if (bill.status !== "PAID") {
      await ctx.db.billInstance.update({ where: { id }, data: { amount } });
      return;
    }
    const create = await resolveAllocations(ctx, {
      workspaceId: workspace.id,
      amount,
      date,
      raw,
      existing: bill,
    });
    await ctx.db.billInstance.update({
      where: { id },
      data: { amount, allocations: { deleteMany: {}, create } },
    });
  });
}
