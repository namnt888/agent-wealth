import { z } from "zod";

export const LLM_PACKAGE_VERSION = "0.0.0";

export const IntentEnvelopeSchema = z.object({
  intent: z.string().min(1),
});

export type IntentEnvelope = z.infer<typeof IntentEnvelopeSchema>;

export const AccountTypeFilterSchema = z.enum([
  "bank",
  "credit_card",
  "savings",
  "investment",
]);

export const TxnTypeIntentSchema = z.enum(["expense", "income", "transfer"]);

export const ClarifyReasonSchema = z.enum([
  "ambiguous_scope",
  "missing_amount",
  "malformed_money",
  "missing_target",
  "ambiguous_match",
  "unsupported",
]);

export const MoneyInputSchema = z.union([z.number(), z.string()]);

export const GetBalancesIntentSchema = z.object({
  intent: z.literal("get_balances"),
  type: AccountTypeFilterSchema.optional(),
  search: z.string().min(1).optional(),
  limit: z.number().int().positive().max(200).optional(),
});

export const AuditBalancesIntentSchema = z.object({
  intent: z.literal("audit_balances"),
  claims: z
    .array(
      z.object({
        label: z.string().min(1),
        real: MoneyInputSchema,
      }),
    )
    .min(1),
  windowDays: z.number().int().positive().max(3650).optional(),
});

export const GetDebtsIntentSchema = z.object({
  intent: z.literal("get_debts"),
  person: z.string().min(1).optional(),
});

export const GetCashbackIntentSchema = z.object({
  intent: z.literal("get_cashback"),
  card: z.string().min(1).optional(),
});

export const SubmitTxnIntentSchema = z.object({
  intent: z.literal("submit_txn"),
  amount: MoneyInputSchema,
  type: TxnTypeIntentSchema,
  account: z.string().min(1),
  category: z.string().min(1).optional(),
  person: z.string().min(1).optional(),
  occurredAt: z.string().min(1).optional(),
  notes: z.string().optional(),
  shopSource: z.string().optional(),
  subtype: z.string().optional(),
  recon: z.string().optional(),
  cashbackSharePercent: z.number().min(0).max(100).optional(),
  cashbackShareFixed: z.number().int().nonnegative().optional(),
  allowDuplicate: z.boolean().optional(),
  idempotencyKey: z.string().min(1).optional(),
});

export const UpdateTxnIntentSchema = z.object({
  intent: z.literal("update_txn"),
  txnId: z.string().min(1),
  amount: MoneyInputSchema.optional(),
  type: TxnTypeIntentSchema.optional(),
  notes: z.string().optional(),
  category: z.string().min(1).optional(),
  shopSource: z.string().optional(),
  subtype: z.string().optional(),
  recon: z.string().optional(),
  cashbackSharePercent: z.number().min(0).max(100).optional(),
  cashbackShareFixed: z.number().int().nonnegative().optional(),
  overrideLock: z.boolean().optional(),
});

export const DeleteTxnIntentSchema = z.object({
  intent: z.literal("delete_txn"),
  txnId: z.string().min(1),
  overrideLock: z.boolean().optional(),
});

export const ConfirmRefundIntentSchema = z.object({
  intent: z.literal("confirm_refund"),
  originalTxnId: z.string().min(1),
  refundAmount: MoneyInputSchema.optional(),
  occurredAt: z.string().min(1).optional(),
  notes: z.string().optional(),
  idempotencyKey: z.string().min(1).optional(),
});

export const ResolveAliasIntentSchema = z.object({
  intent: z.literal("resolve_alias"),
  query: z.string().min(1),
  targetType: z.enum(["account", "person"]).optional(),
});

export const SetAliasIntentSchema = z.object({
  intent: z.literal("set_alias"),
  alias: z.string().min(1),
  targetName: z.string().min(1),
  targetType: z.enum(["account", "person"]).optional(),
  notes: z.string().optional(),
});

export const ClarifyIntentSchema = z.object({
  intent: z.literal("clarify"),
  question: z.string().min(1),
  reason: ClarifyReasonSchema,
  candidates: z.array(z.string()).optional(),
});

export const FinanceIntentSchema = z.discriminatedUnion("intent", [
  GetBalancesIntentSchema,
  AuditBalancesIntentSchema,
  GetDebtsIntentSchema,
  GetCashbackIntentSchema,
  SubmitTxnIntentSchema,
  UpdateTxnIntentSchema,
  DeleteTxnIntentSchema,
  ConfirmRefundIntentSchema,
  ResolveAliasIntentSchema,
  SetAliasIntentSchema,
  ClarifyIntentSchema,
]);

export type FinanceIntent = z.infer<typeof FinanceIntentSchema>;
export type ClarifyIntent = z.infer<typeof ClarifyIntentSchema>;
export type ClarifyReason = z.infer<typeof ClarifyReasonSchema>;

export const WRITE_INTENTS = new Set<FinanceIntent["intent"]>([
  "submit_txn",
  "update_txn",
  "delete_txn",
  "confirm_refund",
  "set_alias",
]);

export function isWriteIntent(intent: FinanceIntent): boolean {
  return WRITE_INTENTS.has(intent.intent);
}
