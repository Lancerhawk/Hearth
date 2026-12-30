import { toDateKey } from "@/lib/budget/calculations";
import { checkReceivingAccount } from "@/lib/funds/accounts-check";
import { FundsError, tryGuardedWrite } from "@/lib/funds/guard";
import { holdingKey, withdrawableAt } from "@/lib/funds/holdings";
import { fromCents, sourceKey, toCents } from "@/lib/funds/ledger";
import {
  resolveAllocations,
  toAllocationData,
  type AllocationData,
} from "@/lib/funds/resolve-allocations";
import { savingsTargetSchema } from "@/lib/validators/funds";
import type { SavingsFlow } from "@/types/prisma";

type Workspace = { id: string; currency: string };

export function readSavingsTarget(formData: FormData) {
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" && v ? v : undefined;
  };
  return savingsTargetSchema.safeParse({
    flow: get("flow"),
    savedInId: get("savedInId"),
    savingsType: get("savingsType"),
  });
}

/** Create or update a savings deposit, withdrawal, or opening balance. */
export async function saveSavings(input: {
  workspace: Workspace;
  budgetId: string;
  date: Date;
  data: { title: string; amount: number; note?: string };
  formData: FormData;
  target: { createdById: string } | { id: string; flow: SavingsFlow };
}): Promise<string | null> {
  const { workspace, data, target, formData } = input;
  const parsed = readSavingsTarget(formData);
  const flow = "id" in target ? target.flow : parsed.data?.flow;
  const day = toDateKey(input.date);

  const res = await tryGuardedWrite(
    workspace,
    flow === "WITHDRAWAL" ? "withdraw" : "save",
    async (ctx) => {
      if (!parsed.success || !flow) throw new FundsError("savingsFlow.invalid");
      if (flow !== "DEPOSIT" && day > ctx.today) {
        throw new FundsError("transfers.future");
      }
      const { savedInId, savingsType } = parsed.data;

      const existing =
        "id" in target
          ? await ctx.db.savingsEntry.findUniqueOrThrow({
              where: { id: target.id },
              select: {
                id: true,
                amount: true,
                savedInId: true,
                allocations: { select: { amount: true, fundSourceId: true } },
              },
            })
          : undefined;

      let account: string | null;
      let allocations: AllocationData[] = [];

      if (flow === "WITHDRAWAL") {
        if (savedInId) {
          const found = await ctx.db.fundSource.count({
            where: { id: savedInId, workspaceId: workspace.id },
          });
          if (!found) throw new FundsError("fundSources.notFound");
        }
        account = savedInId || null;
        const key = holdingKey(account, savingsType);
        const others = ctx.holdings.filter((m) => m.ref !== existing?.id);
        const have = withdrawableAt(others, day, ctx.today)[key] ?? 0;
        const want = toCents(data.amount);
        if (want > have) {
          throw new FundsError("holding", {
            source: key,
            date: day,
            missing: want - have,
            available: have,
          });
        }
        const raw = formData.get("moveToId");
        const to = await checkReceivingAccount(
          ctx.db,
          workspace.id,
          typeof raw === "string" ? raw : "",
          {
            everyday: true,
            current: existing
              ? (existing.allocations[0]?.fundSourceId ?? null)
              : undefined,
          },
        );
        allocations = toAllocationData([
          { source: sourceKey(to), amount: fromCents(want) },
        ]);
      } else {
        account = await checkReceivingAccount(ctx.db, workspace.id, savedInId, {
          current: existing ? existing.savedInId : undefined,
          requiredKey: "savingsFlow.required",
        });
        if (flow === "DEPOSIT") {
          allocations = await resolveAllocations(ctx, {
            workspaceId: workspace.id,
            amount: data.amount,
            date: day,
            raw: formData.get("allocations"),
            existing,
          });
        }
      }

      const fields = {
        title: data.title,
        amount: data.amount,
        note: data.note || null,
        savedOn: input.date,
        budgetId: input.budgetId,
        savedInId: account,
        savingsType,
        flow,
      };
      if ("id" in target) {
        await ctx.db.savingsEntry.update({
          where: { id: target.id },
          data: {
            ...fields,
            allocations: { deleteMany: {}, create: allocations },
          },
        });
      } else {
        await ctx.db.savingsEntry.create({
          data: {
            ...fields,
            createdById: target.createdById,
            allocations: { create: allocations },
          },
        });
      }
    },
  );
  return res.ok ? null : res.error;
}

export async function deleteSavings(
  workspace: Workspace,
  id: string,
  flow: SavingsFlow,
) {
  const mode = flow === "WITHDRAWAL" ? "withdraw" : "save";
  const row = await tryGuardedWrite(workspace, mode, ({ db }) =>
    db.savingsEntry.delete({ where: { id } }),
  );
  return row.ok ? null : row.error;
}
