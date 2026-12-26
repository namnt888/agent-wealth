import type { CardAutopayCycleRow, Repositories } from "@agent-wealth/db";
import { z } from "zod";
import { normalizeVi } from "../resolvers/normalize";

export const GetAutopayCyclesInputSchema = z.object({
  cycleMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  clusterName: z.string().min(1).optional(),
});

export type GetAutopayCyclesInput = z.infer<typeof GetAutopayCyclesInputSchema>;

export async function getAutopayCycles(
  repos: Repositories,
  rawInput?: GetAutopayCyclesInput,
): Promise<{ cycles: CardAutopayCycleRow[]; count: number }> {
  const input = GetAutopayCyclesInputSchema.parse(rawInput ?? {});
  const cycles = await repos.cardAutopayCycles.listPending(input.cycleMonth);
  const clusterFilter = input.clusterName ? normalizeVi(input.clusterName) : "";

  const filtered = clusterFilter
    ? cycles.filter(
        (c) =>
          normalizeVi(c.clusterName).includes(clusterFilter) ||
          normalizeVi(c.clusterKey).includes(clusterFilter),
      )
    : cycles;

  return { cycles: filtered, count: filtered.length };
}
