import { z } from "zod";

export const BalanceAuditClaimSchema = z.object({
  label: z.string().min(1).optional(),
  accountId: z.string().min(1).optional(),
  account: z.string().min(1).optional(),
  family: z.string().min(1).optional(),
  real: z.union([z.number(), z.string()]),
});

export const AuditBalancesInputSchema = z.object({
  claims: z.array(BalanceAuditClaimSchema).min(1),
  windowDays: z.number().int().positive().max(3650).default(180),
});

export type BalanceAuditClaim = z.input<typeof BalanceAuditClaimSchema>;
export type AuditBalancesInput = z.input<typeof AuditBalancesInputSchema>;
