import { prisma } from "@/lib/prisma";

/** Validate the source chosen for incoming money. */
export async function resolveIncomeSource(
  workspaceId: string,
  raw: FormDataEntryValue | null,
  current?: string | null,
): Promise<{ id: string | null } | { error: string }> {
  const id = typeof raw === "string" ? raw : "";
  if (!id) {
    // Editing a legacy entry may keep it unassigned.
    if (current === null) return { id: null };
    const active = await prisma.fundSource.count({
      where: { workspaceId, isArchived: false, savingsOnly: false },
    });
    return active > 0 ? { error: "fundSources.required" } : { id: null };
  }
  const source = await prisma.fundSource.findFirst({
    where: { id, workspaceId },
    select: { id: true, isArchived: true, savingsOnly: true },
  });
  if (
    !source ||
    ((source.isArchived || source.savingsOnly) && source.id !== current)
  ) {
    return { error: "fundSources.notFound" };
  }
  return { id: source.id };
}
