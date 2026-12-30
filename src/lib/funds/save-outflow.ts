import { toDateKey } from "@/lib/budget/calculations";
import { FundsError, tryGuardedWrite } from "@/lib/funds/guard";
import {
  createOutflow,
  findOutflow,
  updateOutflow,
  type OutflowKind,
} from "@/lib/funds/outflows";
import { resolveAllocations } from "@/lib/funds/resolve-allocations";

/** Create or update an outflow only if its sources can cover it. */
export async function saveOutflow(input: {
  workspace: { id: string; currency: string };
  kind: OutflowKind;
  budgetId: string;
  date: Date;
  data: { title: string; amount: number; note?: string; categoryId?: string };
  formData: FormData;
  target: { createdById: string } | { id: string };
}): Promise<string | null> {
  const { workspace, kind, data, target } = input;
  const fields = {
    title: data.title,
    amount: data.amount,
    date: input.date,
    note: data.note || null,
    categoryId: kind === "savings" ? null : data.categoryId || null,
    budgetId: input.budgetId,
  };
  const res = await tryGuardedWrite(
    workspace,
    kind === "savings" ? "save" : "spend",
    async (ctx) => {
      if (fields.categoryId) {
        const found = await ctx.db.category.count({
          where: { id: fields.categoryId, workspaceId: workspace.id },
        });
        if (!found) throw new FundsError("spendLimits.invalidCategory");
      }
      const existing =
        "id" in target ? await findOutflow(ctx.db, kind, target.id) : undefined;
      const allocations = await resolveAllocations(ctx, {
        workspaceId: workspace.id,
        amount: data.amount,
        date: toDateKey(input.date),
        raw: input.formData.get("allocations"),
        existing,
      });
      if ("id" in target) {
        await updateOutflow(ctx.db, kind, target.id, fields, allocations);
      } else {
        await createOutflow(
          ctx.db,
          kind,
          fields,
          target.createdById,
          allocations,
        );
      }
    },
  );
  return res.ok ? null : res.error;
}
