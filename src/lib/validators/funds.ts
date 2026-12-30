import { z } from "zod";

export const FUND_SOURCE_KINDS = ["BANK", "CASH", "WALLET", "OTHER"] as const;

export const fundSourceSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(FUND_SOURCE_KINDS),
  holder: z.string().trim().max(60).optional().default(""),
});

export type FundSourceInput = z.input<typeof fundSourceSchema>;
