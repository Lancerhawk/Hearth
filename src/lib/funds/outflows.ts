import type { Db } from "@/lib/funds/load-ledger";
import type { AllocationData } from "@/lib/funds/resolve-allocations";

export type OutflowKind = "expense" | "savings" | "charge";

type Fields = {
  title: string;
  amount: number;
  date: Date;
  note: string | null;
  categoryId: string | null;
  budgetId: string;
};

const alloc = { select: { amount: true, fundSourceId: true } } as const;

export function findOutflow(db: Db, kind: OutflowKind, id: string) {
  const args = {
    where: { id },
    select: { id: true, amount: true, allocations: alloc },
  };
  if (kind === "expense") return db.expenseEntry.findUniqueOrThrow(args);
  if (kind === "savings") return db.savingsEntry.findUniqueOrThrow(args);
  return db.chargeEntry.findUniqueOrThrow(args);
}

export async function createOutflow(
  db: Db,
  kind: OutflowKind,
  { date, categoryId, ...base }: Fields,
  createdById: string,
  allocations: AllocationData[],
) {
  const data = { ...base, createdById, allocations: { create: allocations } };
  if (kind === "expense") {
    await db.expenseEntry.create({
      data: { ...data, spentOn: date, categoryId },
    });
  } else if (kind === "savings") {
    await db.savingsEntry.create({ data: { ...data, savedOn: date } });
  } else {
    await db.chargeEntry.create({
      data: { ...data, chargedOn: date, categoryId },
    });
  }
}

export async function updateOutflow(
  db: Db,
  kind: OutflowKind,
  id: string,
  { date, categoryId, ...base }: Fields,
  allocations: AllocationData[],
) {
  const data = {
    ...base,
    allocations: { deleteMany: {}, create: allocations },
  };
  if (kind === "expense") {
    await db.expenseEntry.update({
      where: { id },
      data: { ...data, spentOn: date, categoryId },
    });
  } else if (kind === "savings") {
    await db.savingsEntry.update({
      where: { id },
      data: { ...data, savedOn: date },
    });
  } else {
    await db.chargeEntry.update({
      where: { id },
      data: { ...data, chargedOn: date, categoryId },
    });
  }
}
