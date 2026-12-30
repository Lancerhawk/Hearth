"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/lib/budget/access";
import { ensureMonthlyBudget } from "@/lib/budget/period";
import { revalidateMoneyPaths } from "@/lib/budget/revalidate-money";
import { getDictionary, t } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { setBillAmount, setBillStatus } from "@/lib/funds/pay-bill";
import { billAlertSourceKeys } from "@/lib/notifications/source-key";
import { prisma } from "@/lib/prisma";
import { recurringBillSchema } from "@/lib/validators/entries";

export type BillActionState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[]>;
};

export async function createRecurringBillAction(
  workspaceSlug: string,
  _prev: BillActionState,
  formData: FormData,
): Promise<BillActionState> {
  const { workspace } = await requireMembership(workspaceSlug, "ADMIN");
  const parsed = recurringBillSchema.safeParse({
    name: formData.get("name"),
    amount: formData.get("amount"),
    dayOfMonth: formData.get("dayOfMonth"),
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      error: "Please fix the highlighted fields.",
    };
  }

  await prisma.recurringBill.create({
    data: {
      workspaceId: workspace.id,
      name: parsed.data.name,
      amount: parsed.data.amount,
      dayOfMonth: parsed.data.dayOfMonth,
    },
  });

  const now = new Date();
  await ensureMonthlyBudget(
    workspace.id,
    now.getFullYear(),
    now.getMonth() + 1,
  );

  revalidateMoneyPaths(workspaceSlug, "bill");
  const dict = await getDictionary(await getLocale());
  return { success: t(dict, "system.billUpdated") };
}

export async function setBillStatusAction(
  workspaceSlug: string,
  instanceId: string,
  status: "PENDING" | "PAID" | "SKIPPED",
  allocations?: string,
): Promise<BillActionState> {
  const { workspace } = await requireMembership(workspaceSlug);
  if (!["PENDING", "PAID", "SKIPPED"].includes(status)) {
    return { error: "Invalid status." };
  }
  const res = await setBillStatus(
    workspace,
    instanceId,
    status,
    allocations ?? null,
  );
  if (!res.ok) return { error: res.error };

  if (status === "PAID" || status === "SKIPPED") {
    await prisma.notification.updateMany({
      where: {
        workspaceId: workspace.id,
        readAt: null,
        OR: [
          { sourceKey: { in: [...billAlertSourceKeys(instanceId)] } },
          {
            type: { in: ["BILL_DUE_SOON", "BILL_OVERDUE"] },
            title: { contains: res.value },
          },
        ],
      },
      data: { readAt: new Date() },
    });
  }

  revalidateMoneyPaths(workspaceSlug, "bill");
  revalidatePath(`/app/${workspaceSlug}`, "layout");
  return {};
}

export async function toggleRecurringBillAction(
  workspaceSlug: string,
  billId: string,
  isActive: boolean,
) {
  const { workspace } = await requireMembership(workspaceSlug, "ADMIN");
  await prisma.recurringBill.updateMany({
    where: { id: billId, workspaceId: workspace.id },
    data: { isActive },
  });
  revalidateMoneyPaths(workspaceSlug, "bill");
}

export async function updateRecurringBillAction(
  workspaceSlug: string,
  billId: string,
  _prev: BillActionState,
  formData: FormData,
): Promise<BillActionState> {
  const { workspace } = await requireMembership(workspaceSlug, "ADMIN");
  const parsed = recurringBillSchema.safeParse({
    name: formData.get("name"),
    amount: formData.get("amount"),
    dayOfMonth: formData.get("dayOfMonth"),
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      error: "Please fix the highlighted fields.",
    };
  }

  const existing = await prisma.recurringBill.findFirst({
    where: { id: billId, workspaceId: workspace.id },
  });
  if (!existing) return { error: "Bill not found." };

  await prisma.recurringBill.update({
    where: { id: billId },
    data: {
      name: parsed.data.name,
      amount: parsed.data.amount,
      dayOfMonth: parsed.data.dayOfMonth,
    },
  });

  revalidateMoneyPaths(workspaceSlug, "bill");
  const dict = await getDictionary(await getLocale());
  return { success: t(dict, "system.billUpdated") };
}

export async function updateBillInstanceAction(
  workspaceSlug: string,
  instanceId: string,
  _prev: BillActionState,
  formData: FormData,
): Promise<BillActionState> {
  const { workspace } = await requireMembership(workspaceSlug);
  const amount = Math.round(Number(formData.get("amount")) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9_999_999_999) {
    return { error: "Enter a valid amount." };
  }

  const res = await setBillAmount(
    workspace,
    instanceId,
    amount,
    formData.get("allocations"),
  );
  if (!res.ok) return { error: res.error };

  revalidateMoneyPaths(workspaceSlug, "bill");
  const dict = await getDictionary(await getLocale());
  return { success: t(dict, "system.billUpdated") };
}
