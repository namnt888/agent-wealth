export type TransactionStatusKey =
  "lent" | "waiting_refund" | "pending_batch" | "locked" | "posted";

export type TabKey =
  "all" | "expense" | "lent" | "refund" | "batch" | "cashback";

export type TransactionIconKey =
  | "arrow-down-left"
  | "shopping-bag"
  | "refrigerator"
  | "headphones"
  | "keyboard"
  | "utensils"
  | "shirt"
  | "plane"
  | "book-open";

export interface TimelineStep {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  tone: "success" | "info" | "batch" | "warning" | "locked";
  icon: "check" | "user-check" | "clock" | "rotate-ccw" | "lock";
}

export interface TransferTargetInfo {
  label: string;
  source: string;
  dest: string;
  ref: string;
  amount: number;
}

export interface TransactionItem {
  id: string;
  title: string;
  category: string;
  shop: string;
  debtor: string;
  cycle: string;
  backRate: string;
  /** Signed amount: negative for spend, positive for repayment/credit */
  amount: number;
  originalAmount: number;
  cashbackAmount: number;
  estCardBack?: number;
  uncappedEstBack?: number;
  realEstCardBack?: number;
  isExcludedFromCashback?: boolean;
  isReconLocked?: boolean;
  cardRuleRateLabel?: string;
  realCashbackEarned?: number;
  profitAmount: number;
  finalPrice: number;
  dateShort: string;
  dateFull: string;
  statusKey: TransactionStatusKey;
  statusLabel: string;
  icon: TransactionIconKey;
  tabGroup: Exclude<TabKey, "all" | "cashback">;
  note: string;
  mcc?: string;
  shopImageUrl?: string | null;
  categoryImageUrl?: string | null;
  accountImageUrl?: string | null;
  fromAccountImageUrl?: string | null;
  targetAccountImageUrl?: string | null;
  personImageUrl?: string | null;
  fromAccountName?: string | null;
  targetAccountName?: string | null;
  accountName?: string | null;
  isTransfer?: boolean;
  transferTarget?: TransferTargetInfo;
  timeline: TimelineStep[];
}

export interface LinkedCardItem {
  id: string;
  name: string;
  last4: string;
  available: number;
  debt: number;
  limit: number;
  tag: string;
  imageUrl?: string | null;
}

export interface PersonDebtSummary {
  key: string;
  name: string;
  initials: string;
  role: string;
  totalLent: number;
  cashbackShared: number;
  netReceivable: number;
}

export interface CashbackCategoryTier {
  id: string;
  name: string;
  mcc: string;
  rateLabel: string;
  earned: number;
  cap: number;
  percent: number;
  tone: "batch" | "warning" | "info" | "success";
  icon: "shopping-bag" | "refrigerator" | "plane" | "layers";
}

export interface CashbackTierComparisonRow {
  tierName: string;
  minSpendLabel: string;
  onlineRate: string;
  supermarketRate: string;
  travelRate: string;
  otherRate: string;
  monthlyCap: number;
  isCurrent: boolean;
}

export interface CashbackMccRule {
  id: string;
  title: string;
  description: string;
  mccCodes: string[];
  badge: string;
  tone: "success" | "warning" | "locked";
  icon: "user-check" | "rotate-ccw" | "lock";
}

export interface CashbackOverview {
  cycle: string;
  cycleRange: string;
  tierLabel: string;
  earned: number;
  cap: number;
  remaining: number;
  percent: number;
  currentSpend: number;
  eliteThreshold: number;
  categories: CashbackCategoryTier[];
  tiersTable: CashbackTierComparisonRow[];
  mccRules: CashbackMccRule[];
  sharedCashback?: number;
  uncappedEarned?: number;
  profitEarned?: number;
}

export type EntityKind = "card" | "bank" | "person";

export interface EntitySelection {
  kind: EntityKind;
  id: string;
  name: string;
}

export interface EntityNavItem {
  id: string;
  entityId?: string;
  name: string;
  kind: EntityKind;
  subtitle: string;
  amount: number;
  isYieldPocket?: boolean;
  isPaid?: boolean;
  imageUrl?: string | null;
  sheetUrl?: string | null;
}

export interface NavCatalog {
  cards: EntityNavItem[];
  banks: EntityNavItem[];
  people: EntityNavItem[];
}

export interface ServiceItem {
  id: string;
  name: string;
  code: string;
  pricePerCycle: number;
  totalSlots: number;
  isActive: boolean;
  accountId?: string | null;
  accountName?: string | null;
  accountImageUrl?: string | null;
}

export interface SubscriptionItem {
  id: string;
  serviceId: string;
  serviceName: string;
  serviceCode?: string | null;
  servicePrice: number;
  totalSlots: number;
  slotNumber: number;
  personId?: string | null;
  personName?: string | null;
  personLabel?: string | null;
  accountId?: string | null;
  accountName?: string | null;
  isActive: boolean;
  isSynced: boolean;
  nextDue?: string | null;
  prepaidUntil?: string | null;
  lastSyncedAt?: string | null;
  memberImageUrl?: string | null;
  memberPersonId?: string | null;
}

export interface BatchItem {
  batchItemId: string;
  batchId: string;
  batchName: string;
  monthYear: string;
  phaseName?: string | null;
  sourceAccountName?: string | null;
  amount: number;
  itemStatus: string;
  targetCardName?: string | null;
  clearedLinkedBankName?: string | null;
  note?: string | null;
  createdAt?: string | null;
}

export interface AutopayCycleItem {
  cycleId: string;
  cycleMonth: string;
  clusterKey: string;
  clusterName: string;
  sourceBankId?: string | null;
  sourceAccountName?: string | null;
  paymentDueDay?: number | null;
  dueDate?: string | null;
  status: string;
  totalAmount: number;
  fundedConfirmedAt?: string | null;
  completedAt?: string | null;
  lastNotifiedStage?: string | null;
  notes?: string | null;
  itemId?: string | null;
  cardAccountId?: string | null;
  cardAccountName?: string | null;
  statementAmount: number;
  itemStatus?: string | null;
  sheetSyncStatus?: "synced" | "removed" | "not_synced" | string | null;
  sheetSyncedAt?: string | null;
  sheetSyncBank?: string | null;
  bankOutTxnId?: string | null;
  cardInTxnId?: string | null;
  exportBank?: string | null;
  settledAmount?: number | null;
}

export interface CardSummary {
  entityKind?: EntityKind;
  entityId?: string;
  imageUrl?: string | null;
  sheetUrl?: string | null;
  cardName: string;
  tierBadge: string;
  statementDay: number;
  dueDay: number;
  cycle: string;
  cycleRange: string;
  availableBalance: number;
  ownBalance?: number;
  yieldBalance?: number;
  isYieldPocket?: boolean;
  currentDebt: number;
  creditLimit: number;
  cashbackEarned: number;
  cashbackCap: number;
  cashbackShared?: number;
  cashbackProfit?: number;
  pendingBatchAmount?: number;
  pendingBatchCount?: number;
  reconciliation?: {
    checkpointAt: string;
    verifiedBalance: number;
    liveDiff: number;
    reconciledBy?: string;
    isLocked?: boolean;
  } | null;
  lentTotal: number;
  collectedTotal: number;
  totalTransactionCount: number;
  personStats?: {
    totalOriginal: number;
    totalCashback: number;
    totalFinalPrice: number;
    totalRepaid: number;
    netDebt: number;
  };
}

export interface CardDashboardData {
  source: "mock" | "live";
  lastSyncedAt: string;
  summary: CardSummary;
  availableCycles: Array<{ id: string; label: string; range: string }>;
  linkedCards: LinkedCardItem[];
  transactions: TransactionItem[];
  people: Record<string, PersonDebtSummary>;
  cashback: CashbackOverview;
  navCatalog?: NavCatalog;
  services?: ServiceItem[];
  subscriptions?: SubscriptionItem[];
  batches?: BatchItem[];
  autopayCycles?: AutopayCycleItem[];
  allTransactions?: TransactionItem[];
  allDebts?: Array<{
    personId: string;
    personName: string;
    personImageUrl?: string | null;
    cycle: string;
    totalOriginal: number;
    totalCashback: number;
    totalFinalPrice: number;
    totalRepaid: number;
    netDebt: number;
    isPaid: boolean;
  }>;
}

export interface YearlyCashbackSummary {
  year: string;
  estTotal: number;
  realTotal: number;
  sharedTotal: number;
  profitTotal: number;
}

export interface GlobalSearchAccountHit {
  id: string;
  name: string;
  kind: "card" | "bank";
  subtitle: string;
  amount: number;
  imageUrl?: string | null;
}

export interface GlobalSearchPersonHit {
  id: string;
  name: string;
  subtitle: string;
  amount: number;
  imageUrl?: string | null;
}

export interface GlobalSearchTxnHit {
  id: string;
  title: string;
  dateShort: string;
  dateFull: string;
  amount: number;
  accountId?: string;
  accountName: string;
  accountKind: "card" | "bank";
  accountImageUrl?: string | null;
  shopImageUrl?: string | null;
  personName?: string | null;
  cycle?: string | null;
}

export interface GlobalSearchResult {
  accounts: GlobalSearchAccountHit[];
  people: GlobalSearchPersonHit[];
  transactions: GlobalSearchTxnHit[];
}

export interface BridgeConfig {
  bridgeUrl: string;
  token: string;
}
