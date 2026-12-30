import { z } from "zod";

export const FUND_SOURCE_KINDS = ["BANK", "CASH", "WALLET", "OTHER"] as const;

export const fundSourceSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(FUND_SOURCE_KINDS),
  holder: z.string().trim().max(60).optional().default(""),
});

export type FundSourceInput = z.input<typeof fundSourceSchema>;

const allocationsSchema = z
  .array(
    z.object({
      source: z.string().max(64),
      amount: z.number().finite().nonnegative().max(9_999_999_999),
    }),
  )
  .max(50);

/** Parse the JSON `allocations` form field. undefined = not provided. */
export function parseAllocations(raw: FormDataEntryValue | null) {
  if (raw == null || raw === "") return undefined;
  try {
    const parsed = allocationsSchema.safeParse(JSON.parse(String(raw)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
