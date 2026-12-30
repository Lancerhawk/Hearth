import { z } from "zod";
import { ACCOUNT_KINDS, SAVINGS_FLOWS, SAVINGS_TYPES } from "@/lib/funds/kinds";

export const FUND_SOURCE_KINDS = ACCOUNT_KINDS;

export const fundSourceSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(FUND_SOURCE_KINDS),
  holder: z.string().trim().max(60).optional().default(""),
  savingsOnly: z.boolean().optional().default(false),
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

export const savingsTargetSchema = z.object({
  flow: z.enum(SAVINGS_FLOWS).default("DEPOSIT"),
  savedInId: z.string().max(64).default(""),
  savingsType: z.enum(SAVINGS_TYPES).default("REGULAR"),
});

export const transferSchema = z
  .object({
    from: z.string().max(64),
    to: z.string().max(64),
    amount: z.coerce
      .number()
      .min(0.01)
      .max(9_999_999_999)
      .transform((v) => Math.round((v + Number.EPSILON) * 100) / 100),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: z.string().trim().max(200).default(""),
  })
  .refine((v) => v.from !== v.to);
