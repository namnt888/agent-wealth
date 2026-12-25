import type {
  AccountBalanceRow,
  CardAutopayCycleRow,
  CardCycleCashbackRow,
  PersonCycleDebtRow,
  Repositories,
  TransactionEnrichedRow,
} from "@agent-wealth/db";
import { isRefundOrCancelled } from "./helpers";

export interface BootstrapTransactionItem extends TransactionEnrichedRow {
  totalBack: number;
  profit: number;
}

export interface ViewsBootstrapPayload {
  generatedAt: string;
  dialect: "sqlite";
  accounts: AccountBalanceRow[];
  debts: PersonCycleDebtRow[];
  cashback: CardCycleCashbackRow[];
  pendingAutopay: CardAutopayCycleRow[];
  recentTransactions: BootstrapTransactionItem[];
}

export async function buildViewsBootstrap(
  repos: Repositories,
  options?: { recentLimit?: number },
): Promise<ViewsBootstrapPayload> {
  const [accounts, debts, cashback, pendingAutopay, enriched] =
    await Promise.all([
      repos.accounts.listBalances(),
      repos.people.listCycleDebts(),
      repos.cashbackCycles.listCardCycleCashback(),
      repos.cardAutopayCycles.listPending(),
      repos.transactions.listEnriched(options?.recentLimit ?? 200),
    ]);

  const recentTransactions: BootstrapTransactionItem[] = enriched.map((row) => {
    const zero = isRefundOrCancelled({
      status: row.status,
      subtype: row.subtype,
      recon: row.recon,
      cancelledAt: row.cancelledAt,
    });
    const back = zero ? 0 : row.computedSumBack;
    const totalBack = zero ? 0 : row.totalBack;
    return {
      ...row,
      computedSumBack: back,
      totalBack,
      profit: zero ? 0 : totalBack - back,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    dialect: "sqlite",
    accounts,
    debts,
    cashback,
    pendingAutopay,
    recentTransactions,
  };
}
