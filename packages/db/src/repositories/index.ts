import type { Client } from "@libsql/client";
import { AccountsRepo } from "./accounts";
import { AgentAliasesRepo } from "./agentAliases";
import { AgentMemoriesRepo } from "./agentMemories";
import { AutomationRepo } from "./automation";
import { CardAutopayCyclesRepo } from "./cardAutopayCycles";
import { CashbackCyclesRepo } from "./cashbackCycles";
import { CategoriesRepo } from "./categories";
import { PeopleRepo } from "./people";
import { TransactionsRepo } from "./transactions";

export interface Repositories {
  accounts: AccountsRepo;
  transactions: TransactionsRepo;
  people: PeopleRepo;
  categories: CategoriesRepo;
  cashbackCycles: CashbackCyclesRepo;
  agentAliases: AgentAliasesRepo;
  cardAutopayCycles: CardAutopayCyclesRepo;
  agentMemories: AgentMemoriesRepo;
  automation: AutomationRepo;
}

export function createRepositories(client: Client): Repositories {
  return {
    accounts: new AccountsRepo(client),
    transactions: new TransactionsRepo(client),
    people: new PeopleRepo(client),
    categories: new CategoriesRepo(client),
    cashbackCycles: new CashbackCyclesRepo(client),
    agentAliases: new AgentAliasesRepo(client),
    cardAutopayCycles: new CardAutopayCyclesRepo(client),
    agentMemories: new AgentMemoriesRepo(client),
    automation: new AutomationRepo(client),
  };
}

export * from "./accounts";
export * from "./agentAliases";
export * from "./agentMemories";
export * from "./automation";
export * from "./cardAutopayCycles";
export * from "./cashbackCycles";
export * from "./categories";
export * from "./people";
export * from "./transactions";
