import type { AgentMemoryRow, Repositories } from "@agent-wealth/db";
import { z } from "zod";

export const GetMemoryInputSchema = z.object({
  scope: z.string().min(1).max(64).default("openclaw"),
  key: z.string().min(1).max(120).optional(),
});

export const SetMemoryInputSchema = z.object({
  scope: z.string().min(1).max(64).default("openclaw"),
  key: z.string().min(1).max(120),
  content: z.string().min(1).max(4000),
  confidence: z.number().min(0).max(1).optional(),
});

export type GetMemoryInput = z.infer<typeof GetMemoryInputSchema>;
export type SetMemoryInput = z.infer<typeof SetMemoryInputSchema>;

export async function getMemory(
  repos: Repositories,
  rawInput?: Partial<GetMemoryInput>,
): Promise<{ memories: AgentMemoryRow[]; count: number }> {
  const input = GetMemoryInputSchema.parse(rawInput ?? {});
  if (input.key) {
    const item = await repos.agentMemories.get(input.scope, input.key);
    return { memories: item ? [item] : [], count: item ? 1 : 0 };
  }
  const items = await repos.agentMemories.listByScope(input.scope);
  return { memories: items, count: items.length };
}

export async function setMemory(
  repos: Repositories,
  rawInput: SetMemoryInput,
): Promise<{ memory: AgentMemoryRow }> {
  const input = SetMemoryInputSchema.parse(rawInput);
  const memory = await repos.agentMemories.set({
    scope: input.scope,
    key: input.key,
    content: input.content,
    confidence: input.confidence,
  });
  return { memory };
}
