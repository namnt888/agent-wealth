import { z } from "zod";

export const AliasTargetTypeSchema = z.enum(["account", "person"]);

export const ResolveAliasInputSchema = z.object({
  query: z.string().min(1),
  targetType: AliasTargetTypeSchema.default("account"),
});

export const SetAliasInputSchema = z.object({
  alias: z.string().min(1),
  targetName: z.string().min(1),
  targetType: AliasTargetTypeSchema.default("account"),
  notes: z.string().optional(),
});

export type AliasTargetType = z.infer<typeof AliasTargetTypeSchema>;
export type ResolveAliasInput = z.input<typeof ResolveAliasInputSchema>;
export type SetAliasInput = z.input<typeof SetAliasInputSchema>;
