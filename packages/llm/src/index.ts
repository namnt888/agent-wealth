import { z } from "zod";

export const LLM_PACKAGE_VERSION = "0.0.0";

export const IntentEnvelopeSchema = z.object({
  intent: z.string().min(1),
});

export type IntentEnvelope = z.infer<typeof IntentEnvelopeSchema>;
