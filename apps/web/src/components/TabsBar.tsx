import { Filter, Sparkles } from "lucide-react";
import type {
  EntityKind,
  TabKey,
  TransactionStatusKey,
} from "../types/finance";
import { SelectDropdown } from "./ui/SelectDropdown";

interface TabsBarProps {
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  statusFilter: "all" | TransactionStatusKey;
  onChangeStatusFilter: (status: "all" | TransactionStatusKey) => void;
  entityKind?: EntityKind;
}

interface TabDef {
  key: TabKey;
  label: string;
  testId: string;
  isCashback?: boolean;
}

const CARD_TABS: TabDef[] = [
  { key: "all", label: "Tất cả", testId: "tab-all" },
  { key: "expense", label: "Chi tiêu", testId: "tab-expense" },
  { key: "lent", label: "Quẹt hộ", testId: "tab-lent" },
  { key: "refund", label: "Chờ hoàn", testId: "tab-refund" },
  { key: "batch", label: "Trả thẻ / Batch", testId: "tab-batch" },
  {
    key: "cashback",
    label: "Cashback & Quy tắc",
    testId: "tab-cashback",
    isCashback: true,
  },
];

const BANK_TABS: TabDef[] = [
  { key: "all", label: "Tất cả", testId: "tab-all" },
  { key: "expense", label: "Chi tiêu", testId: "tab-expense" },
  { key: "refund", label: "Thu vào", testId: "tab-income" },
  { key: "batch", label: "Chuyển khoản / Batch", testId: "tab-batch" },
];

const PERSON_TABS: TabDef[] = [
  { key: "all", label: "Tất cả", testId: "tab-all" },
  { key: "lent", label: "Quẹt hộ", testId: "tab-lent" },
  { key: "batch", label: "Đã trả", testId: "tab-repaid" },
  { key: "refund", label: "Chờ hoàn", testId: "tab-refund" },
];

function getTabsForEntity(entityKind?: EntityKind): TabDef[] {
  if (entityKind === "bank") return BANK_TABS;
  if (entityKind === "person") return PERSON_TABS;
  return CARD_TABS;
}

const STATUS_OPTIONS: Array<{
  value: "all" | TransactionStatusKey;
  label: string;
}> = [
  { value: "all", label: "Tất cả" },
  { value: "lent", label: "Quẹt hộ" },
  { value: "waiting_refund", label: "Chờ hoàn" },
  { value: "pending_batch", label: "Chờ trả Batch" },
  { value: "locked", label: "Đã đối soát" },
  { value: "posted", label: "Hoàn tất" },
];

export function TabsBar({
  activeTab,
  onChangeTab,
  statusFilter,
  onChangeStatusFilter,
  entityKind = "card",
}: TabsBarProps) {
  const tabs = getTabsForEntity(entityKind);

  return (
    <div className="bg-light-surface border-b border-light-outline-variant px-gutter-xl pt-gutter-md flex items-center justify-between gap-gutter-lg">
      <div
        role="tablist"
        aria-label="Phân loại giao dịch"
        className="flex items-center gap-gutter-xl"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.key;
          return (
            <div key={tab.key} className="flex items-center gap-gutter-xl">
              {tab.isCashback && (
                <span
                  className="h-4 w-px bg-light-outline-variant -ml-2"
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                role="tab"
                data-testid={tab.testId}
                aria-selected={isSelected}
                onClick={() => onChangeTab(tab.key)}
                className={`pb-gutter-md border-b-2 whitespace-nowrap flex items-center gap-gutter-xs transition-colors duration-state-change ease-state-change ${
                  isSelected
                    ? "border-light-primary text-light-on-surface"
                    : "border-transparent text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                {tab.isCashback && (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span className="font-label text-label-lg">{tab.label}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Unified Status Dropdown */}
      <div className="pb-gutter-sm flex items-center gap-gutter-sm">
        <span className="font-label text-label-md text-light-on-surface-variant">
          Trạng thái:
        </span>
        <SelectDropdown
          testId="txn-status-filter"
          value={statusFilter}
          options={STATUS_OPTIONS}
          onChange={(val) =>
            onChangeStatusFilter(val as "all" | TransactionStatusKey)
          }
          icon={
            <Filter
              className="w-3.5 h-3.5 text-light-on-surface-variant"
              aria-hidden="true"
            />
          }
          placeholder="Trạng thái"
        />
      </div>
    </div>
  );
}
