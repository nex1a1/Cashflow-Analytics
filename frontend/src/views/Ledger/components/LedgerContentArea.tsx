import React from 'react';
import { Inbox } from 'lucide-react';
import { Category, CashflowGroup, TransactionDisplay, DayType } from '../../../types';
import { HeatmapEngineOptions } from '../hooks/useHeatmapEngine';
import HorizontalLedgerView from './HorizontalView/HorizontalLedgerView';
import LedgerTable from './ListView/LedgerTable';

export interface LedgerContentAreaProps {
  showSkeleton: boolean;
  displayTransactions: TransactionDisplay[];
  monthTransactions: TransactionDisplay[];
  horizontalFilters: HeatmapEngineOptions;
  clearHorizontalFilters?: () => void;
  isHorizontalFilterActive?: boolean;
  showFixedCosts?: () => void;
  /** rows the search also found outside the period */
  searchElsewhere?: number;
  showAllPeriods?: () => void;
  isFilterActive: boolean;
  clearFilters: () => void;
  viewMode: 'list' | 'horizontal';
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  formatMoney: (val: number | string) => string;
  dayTypes: Record<string, string>;
  dayTypeConfig: DayType[];
  allDatesInPeriod: string[];
  /** the selected period string (`cycle:…` in pay-cycle mode) */
  period?: string;
  currentData: TransactionDisplay[];
  sortedTransactions: TransactionDisplay[];
  sortConfig: { key: string; direction: 'asc' | 'desc' };
  handleSort: (key: string) => void;
  isDateSorted: boolean;
  handleUpdateTransaction: (id: string, field: string, value: any) => Promise<boolean> | void;
  handleDeleteTransaction: (id: string) => void;
  handleMoveTransactions?: (moves: { id: string; date: string }[]) => Promise<boolean> | void;
  handleOpenAddModal: (date: string, type: string) => void;
  pageInc: number;
  pageExp: number;
  currentPage: number;
  totalPages: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
}

export const LedgerContentArea: React.FC<LedgerContentAreaProps> = ({
  showSkeleton,
  displayTransactions,
  monthTransactions,
  horizontalFilters,
  clearHorizontalFilters,
  isHorizontalFilterActive,
  showFixedCosts,
  searchElsewhere = 0,
  showAllPeriods,
  isFilterActive,
  clearFilters,
  viewMode,
  categories,
  cashflowGroups,
  formatMoney,
  dayTypes,
  dayTypeConfig,
  allDatesInPeriod,
  period,
  currentData,
  sortedTransactions,
  sortConfig,
  handleSort,
  isDateSorted,
  handleUpdateTransaction,
  handleDeleteTransaction,
  handleMoveTransactions,
  handleOpenAddModal,
  pageInc,
  pageExp,
  currentPage,
  totalPages,
  setCurrentPage
}) => {
  const renderLedgerView = () => {
    if (viewMode === 'horizontal') {
      return (
        <HorizontalLedgerView
          displayTransactions={monthTransactions}
          categories={categories}
          formatMoney={formatMoney}
          dayTypes={dayTypes}
          dayTypeConfig={dayTypeConfig}
          allDates={allDatesInPeriod}
          period={period}
          filterOptions={horizontalFilters}
          clearFilters={clearHorizontalFilters}
          showFixedCosts={showFixedCosts}
          isFilterActive={isHorizontalFilterActive}
        />
      );
    }
    return (
      <LedgerTable
        currentData={currentData}
        sortedTransactions={sortedTransactions}
        categories={categories}
        cashflowGroups={cashflowGroups}
        sortConfig={sortConfig}
        handleSort={handleSort}
        isDateSorted={isDateSorted}
        handleUpdateTransaction={handleUpdateTransaction}
        handleDeleteTransaction={handleDeleteTransaction}
        handleMoveTransactions={handleMoveTransactions}
        handleOpenAddModal={handleOpenAddModal}
        pageInc={pageInc}
        pageExp={pageExp}
        formatMoney={formatMoney}
        currentPage={currentPage}
        totalPages={totalPages}
        setCurrentPage={setCurrentPage}
      />
    );
  };

  const isEmptyList = viewMode === 'list' && displayTransactions.length === 0;
  const elsewhere = viewMode === 'list' && searchElsewhere > 0 && (
    <button type="button" onClick={showAllPeriods} className="text-xs font-bold text-accent-ink hover:underline underline-offset-2 cursor-pointer">
      {isEmptyList ? 'พบ' : 'พบอีก'} {searchElsewhere.toLocaleString('en-US')} รายการในช่วงอื่น · ดูทุกช่วง
    </button>
  );

  return (
    // clip, not hidden: hidden would be a scroll box and stop the header rows sticking to the page
    <div className="flex flex-col border rounded-none overflow-x-clip min-h-[400px] relative z-0 bg-canvas border-line">
      {showSkeleton && (
        <div className="flex flex-col items-center justify-center py-24 px-4 w-full h-full absolute inset-0 z-50 bg-surface/80">
          <div className="relative w-14 h-14 mb-4 flex items-center justify-center border border-line bg-canvas">
            <div className="w-8 h-8 border-2 border-transparent border-t-accent-ink border-r-accent/30 rounded-full animate-spin" />
          </div>
          <p className="text-[11px] font-black uppercase tracking-widest text-ink-body font-sans">
            กำลังโหลดรายการ...
          </p>
        </div>
      )}
      
      {elsewhere && !isEmptyList && <div className="px-3.5 py-1.5 border-b border-line/60 bg-surface">{elsewhere}</div>}
      {isEmptyList && !showSkeleton ? (
        <div className="flex flex-col items-center justify-center py-24 px-4">
          <Inbox className="w-14 h-14 mb-4 text-ink-muted" />
          <p className="text-base font-bold text-ink-body">ไม่พบรายการ</p>
          <p className="text-xs mt-1 mb-4 text-ink-muted">ลองเปลี่ยนตัวกรองหรือเพิ่มรายการใหม่</p>
          {elsewhere && <div className="mb-3">{elsewhere}</div>}
          {isFilterActive && (
            <button onClick={clearFilters} className="px-4 py-1.5 rounded-none text-xs font-bold border bg-surface-elevated/60 border-line-strong text-ink-soft hover:bg-surface-elevated">
              ล้างตัวกรอง
            </button>
          )}
        </div>
      ) : (
        renderLedgerView()
      )}
    </div>
  );
};

export default LedgerContentArea;
