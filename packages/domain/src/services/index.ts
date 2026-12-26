import type { Repositories } from "@agent-wealth/db";
import { listAliases, resolveAlias, setAlias } from "./aliases";
import { auditBalances } from "./auditBalances";
import { buildViewsBootstrap } from "./buildViewsBootstrap";
import { confirmRefund } from "./confirmRefund";
import { deleteTxn } from "./deleteTxn";
import { getAutopayCycles } from "./getAutopayCycles";
import { getBalances } from "./getBalances";
import { getCashback } from "./getCashback";
import { getDebts } from "./getDebts";
import { listTxns } from "./listTxns";
import { getMemory, setMemory } from "./memory";
import { submitTxn } from "./submitTxn";
import { updateTxn } from "./updateTxn";

export function createFinanceServices(repos: Repositories) {
  return {
    getBalances: (input?: Parameters<typeof getBalances>[1]) =>
      getBalances(repos, input),
    auditBalances: (input: Parameters<typeof auditBalances>[1]) =>
      auditBalances(repos, input),
    getDebts: (input?: Parameters<typeof getDebts>[1]) =>
      getDebts(repos, input),
    getCashback: (input?: Parameters<typeof getCashback>[1]) =>
      getCashback(repos, input),
    listTxns: (input?: Parameters<typeof listTxns>[1]) =>
      listTxns(repos, input),
    getAutopayCycles: (input?: Parameters<typeof getAutopayCycles>[1]) =>
      getAutopayCycles(repos, input),
    getMemory: (input?: Parameters<typeof getMemory>[1]) =>
      getMemory(repos, input),
    setMemory: (input: Parameters<typeof setMemory>[1]) =>
      setMemory(repos, input),
    submitTxn: (input: Parameters<typeof submitTxn>[1]) =>
      submitTxn(repos, input),
    updateTxn: (input: Parameters<typeof updateTxn>[1]) =>
      updateTxn(repos, input),
    deleteTxn: (input: Parameters<typeof deleteTxn>[1]) =>
      deleteTxn(repos, input),
    confirmRefund: (input: Parameters<typeof confirmRefund>[1]) =>
      confirmRefund(repos, input),
    resolveAlias: (input: Parameters<typeof resolveAlias>[1]) =>
      resolveAlias(repos, input),
    setAlias: (input: Parameters<typeof setAlias>[1]) => setAlias(repos, input),
    listAliases: () => listAliases(repos),
    buildViewsBootstrap: (input?: Parameters<typeof buildViewsBootstrap>[1]) =>
      buildViewsBootstrap(repos, input),
  };
}

export * from "./aliases";
export * from "./auditBalances";
export * from "./buildViewsBootstrap";
export * from "./confirmRefund";
export * from "./deleteTxn";
export * from "./getAutopayCycles";
export * from "./getBalances";
export * from "./getCashback";
export * from "./getDebts";
export * from "./helpers";
export * from "./listTxns";
export * from "./memory";
export * from "./submitTxn";
export * from "./updateTxn";
