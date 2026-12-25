import { z } from "zod";
import { MoneyVndSchema } from "./money";

export const TxnTypeSchema = z.enum(["expense", "income", "transfer"]);

export const SubmitTxnInputSchema = z.object({
  amount: z.union([z.number(), z.string()]),
  type: TxnTypeSchema,
  account: z.string().min(1),
  category: z.string().min(1).optional(),
  person: z.string().min(1).optional(),
  occurredAt: z.string().min(1).optional(),
  notes: z.string().optional(),
  rawInput: z.string().optional(),
  shopSource: z.string().optional(),
  subtype: z.string().optional(),
  recon: z.string().optional(),
  persistedCycleTag: z.string().optional(),
  debtCycleTag: z.string().optional(),
  cashbackSharePercent: z.number().min(0).max(100).optional(),
  cashbackShareFixed: MoneyVndSchema.min(0).optional(),
  cancelledAt: z.string().nullable().optional(),
  idempotencyKey: z.string().min(1).optional(),
  allowDuplicate: z.boolean().optional(),
});

export const UpdateTxnInputSchema = z.object({
  txnId: z.string().min(1),
  amount: z.union([z.number(), z.string()]).optional(),
  type: TxnTypeSchema.optional(),
  notes: z.string().nullable().optional(),
  category: z.string().min(1).optional(),
  shopSource: z.string().nullable().optional(),
  subtype: z.string().nullable().optional(),
  recon: z.string().nullable().optional(),
  cashbackSharePercent: z.number().min(0).max(100).optional(),
  cashbackShareFixed: MoneyVndSchema.min(0).optional(),
  cancelledAt: z.string().nullable().optional(),
  overrideLock: z.boolean().optional(),
});

export const DeleteTxnInputSchema = z.object({
  txnId: z.string().min(1),
  overrideLock: z.boolean().optional(),
});

export const ConfirmRefundInputSchema = z.object({
  originalTxnId: z.string().min(1),
  refundAmount: z.union([z.number(), z.string()]).optional(),
  occurredAt: z.string().min(1).optional(),
  notes: z.string().optional(),
  idempotencyKey: z.string().min(1).optional(),
});

export type SubmitTxnInput = z.infer<typeof SubmitTxnInputSchema>;
export type UpdateTxnInput = z.infer<typeof UpdateTxnInputSchema>;
export type DeleteTxnInput = z.infer<typeof DeleteTxnInputSchema>;
export type ConfirmRefundInput = z.infer<typeof ConfirmRefundInputSchema>;
