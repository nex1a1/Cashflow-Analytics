import React, { useState, useMemo, useCallback } from 'react';
import { formatMoney } from '../../utils/formatters';
import { isDateInFilter } from '../../utils/dateHelpers';

// Shared Components
import FilterBar from './components/common/FilterBar';
import HorizontalFilterBar from './components/HorizontalView/HorizontalFilterBar';

// Extracted Sub-Components
import LedgerHeaderActions from './components/LedgerHeaderActions';
import LedgerCommandPanel, { LedgerGroupBreakdownSection } from './components/LedgerCommandPanel';
import LedgerContentArea from './components/LedgerContentArea';

// Custom Hooks
import { useLedgerData } from './hooks/useLedgerData';
import { useLedgerStats } from './hooks/useLedgerStats';
import { Category, CashflowGroup, TransactionDisplay, DayType } from '../../types';
import { HeatmapEngineOptions } from './hooks/useHeatmapEngine';
import { buildCatTypeMap, sumIncomeExpense } from './ledgerMath';
import { STORAGE_KEYS } from '../../constants/storageKeys';
import { isCyclePeriod, CYCLE_PREFIX } from '../../utils/payCycle';
import useToday from '../../hooks/useToday';


export interface LedgerViewProps {
  displayTransactions: TransactionDisplay[];
  isReadOnlyView?: boolean;
  /** rows the search also found outside the period */
  searchElsewhere?: number;
  getFilterLabel: (period: string) => string;
  filterPeriod: string;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  handleOpenAddModal: (date: string, type: string) => void;
  handleUpdateTransaction: (id: string, field: string, value: unknown) => Promise<boolean> | void;
  handleDeleteTransaction: (id: string) => void;
  handleMoveTransactions?: (moves: { id: string; date: string }[]) => Promise<boolean> | void;
  categories: Category[];
  advancedFilterCategory: string | string[];
  setAdvancedFilterCategory: (cats: string | string[]) => void;
  advancedFilterGroup: string;
  setAdvancedFilterGroup: (g: string) => void;
  advancedFilterDate: string;
  setAdvancedFilterDate: (d: string) => void;
  typeFilter: string;
  setTypeFilter: (t: string) => void;
  allocationFilter: string;
  setAllocationFilter: (a: string) => void;
  minAmount: string;
  setMinAmount: (m: string) => void;
  maxAmount: string;
  setMaxAmount: (m: string) => void;
  dayTypeFilter: string;
  setDayTypeFilter: (d: string) => void;
  availableDatesInPeriod: string[];
  allDatesInPeriod: string[];
  setFilterPeriod: (p: string) => void;
  rawAvailableMonths?: string[];
  cashflowGroups?: CashflowGroup[];
  activeCashflowGroupIds?: Set<string>;
  activeCategoryNames?: Set<string>;
  dayTypes?: Record<string, string>;
  dayTypeConfig?: DayType[];
  isFilterActive: boolean;
  clearFilters: () => void;
  isLoading: boolean;
  transactions?: TransactionDisplay[];
}

function LedgerView({
  displayTransactions, searchElsewhere = 0, getFilterLabel, filterPeriod,
  searchQuery, setSearchQuery, handleOpenAddModal,
  handleUpdateTransaction, handleDeleteTransaction, handleMoveTransactions,
  categories, advancedFilterCategory, setAdvancedFilterCategory,
  advancedFilterGroup, setAdvancedFilterGroup,
  advancedFilterDate, setAdvancedFilterDate,
  typeFilter, setTypeFilter,
  allocationFilter, setAllocationFilter,
  minAmount, setMinAmount,
  maxAmount, setMaxAmount,
  dayTypeFilter, setDayTypeFilter,
  availableDatesInPeriod,
  allDatesInPeriod,
  setFilterPeriod,
  cashflowGroups = [],
  activeCashflowGroupIds = new Set(),
  activeCategoryNames = new Set(),
  dayTypes = {},
  dayTypeConfig = [],
  isFilterActive,
  clearFilters,
  isLoading,
  transactions = []
}: LedgerViewProps) {
  const [viewMode, setViewModeState] = useState<'list' | 'horizontal'>(() => {
    try { return localStorage.getItem(STORAGE_KEYS.LEDGER_VIEW) === 'horizontal' ? 'horizontal' : 'list'; } catch { return 'list'; }
  });
  const setViewMode = (mode: 'list' | 'horizontal') => {
    setViewModeState(mode);
    try { localStorage.setItem(STORAGE_KEYS.LEDGER_VIEW, mode); } catch { /* not saved: fine */ }
  };
  const today = useToday();
  const [showGroupBreakdown, setShowGroupBreakdown] = useState(false);

  // ── Logic: Dedicated Horizontal Ledger Filters (Approach A) ──
  const [horizontalFilters, setHorizontalFilters] = useState<HeatmapEngineOptions>({
    selectedCategories: 'ALL',
    includeFixedCosts: false,
    allocationFilter: 'ALL',
    dayTypeFilter: 'ALL',
    hideZeroDays: false,
  });

  const clearHorizontalFilters = useCallback(() => {
    // showing the bills adds rows rather than narrowing them, so it isn't a filter to clear
    setHorizontalFilters(prev => ({
      ...prev,
      selectedCategories: 'ALL',
      allocationFilter: 'ALL',
      dayTypeFilter: 'ALL',
      hideZeroDays: false,
    }));
  }, []);
  const showFixedCosts = useCallback(() => setHorizontalFilters(prev => ({ ...prev, includeFixedCosts: true })), []);

  const isHorizontalFilterActive = useMemo<boolean>(() => {
    return Boolean(
      horizontalFilters.selectedCategories !== 'ALL' ||
      horizontalFilters.allocationFilter !== 'ALL' ||
      horizontalFilters.dayTypeFilter !== 'ALL' ||
      horizontalFilters.hideZeroDays
    );
  }, [horizontalFilters]);

  // Base month transactions for Horizontal View (Independent from List search/filters)
  const monthTransactions = useMemo(() => {
    return (transactions || []).filter(t => isDateInFilter(t.date, filterPeriod));
  }, [transactions, filterPeriod]);

  // ── Logic: Smooth Loading Transition (Only on initial cold start without data) ──
  const showSkeleton = isLoading && (!displayTransactions || displayTransactions.length === 0) && (!transactions || transactions.length === 0);

  // ─── Logic: Data Orchestration ───
  const {
    sortedTransactions,
    pages,
    currentPage,
    setCurrentPage,
    sortConfig,
    handleSort,
    isDateSorted
  } = useLedgerData(displayTransactions, filterPeriod, searchQuery, {
    advancedFilterCategory, advancedFilterGroup, advancedFilterDate,
    typeFilter, allocationFilter, minAmount, maxAmount, dayTypeFilter,
    categories, cashflowGroups // Pass these in for order_index lookup
  });

  // ─── Logic: Aggregation & Stats ───
  // The table has its own filters, so there the summary is always the whole period.
  const isList = viewMode === 'list';
  const summaryRows = isList ? displayTransactions : monthTransactions;
  const { inc: plannedInc, exp: plannedExp } = useMemo(
    () => sumIncomeExpense(summaryRows.filter(t => t.date > today), buildCatTypeMap(categories)),
    [summaryRows, today, categories],
  );
  const {
    sumInc,
    sumExp,
    sumSav,
    net,
    savingsRate,
    activeIncomeCards,
    activeSavingsCards,
    activeExpenseCards,
    getSubValue,
    catTypeMap
  } = useLedgerStats({
    displayTransactions: summaryRows,
    categories,
    cashflowGroups,
    formatMoney,
    // a group picked from the table view opens in the list, where that filter lives
    advancedFilterGroup: isList ? advancedFilterGroup : 'ALL',
    setAdvancedFilterGroup: isList ? setAdvancedFilterGroup : (g: string) => { setAdvancedFilterGroup(g); setViewMode('list'); },
    allDatesInPeriod,
    today,
    filterPeriod
  });

  const totalPages = pages.length || 1;
  const currentData = pages[currentPage - 1] || [];

  // Page-specific summaries
  const { pageInc, pageExp } = useMemo(() => {
    const { inc, exp } = sumIncomeExpense(currentData, catTypeMap);
    return { pageInc: inc, pageExp: exp };
  }, [currentData, catTypeMap]);

  return (
    <div className="flex flex-col gap-0 w-full pb-8">
      <div className="flex flex-col gap-2.5 mb-2.5 relative z-20">
        {/* Top Header Actions */}
        <div className="flex flex-row items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-6 bg-accent rounded-none shrink-0" />
              <h2 className="text-2xl font-black uppercase tracking-wider leading-none text-ink-display font-sans">
                บัญชีแยกประเภท
              </h2>
            </div>
            <p className="text-[11px] font-black tracking-widest mt-1.5 font-sans text-ink-body uppercase flex items-center gap-2">
              <span>{getFilterLabel(filterPeriod)}</span>
              <span className="text-ink-muted font-bold" aria-hidden="true">•</span>
              <span className="text-accent-ink font-extrabold">
                {viewMode === 'list' ? displayTransactions.length : monthTransactions.length}
              </span>
              <span>รายการ</span>
            </p>
          </div>
          <LedgerHeaderActions
            viewMode={viewMode}
            setViewMode={setViewMode}
            handleOpenAddModal={handleOpenAddModal}
          />
        </div>

        <LedgerCommandPanel
          sumInc={sumInc}
          sumExp={sumExp}
          sumSav={sumSav}
          net={net}
          savingsRate={savingsRate}
          getSubValue={getSubValue}
          showGroupBreakdown={showGroupBreakdown}
          setShowGroupBreakdown={setShowGroupBreakdown}
          filtered={isList && isFilterActive}
          plannedInc={plannedInc}
          plannedExp={plannedExp}
          totalActiveGroupCards={activeIncomeCards.length + activeSavingsCards.length + activeExpenseCards.length}
        />

        {showGroupBreakdown && (activeIncomeCards.length > 0 || activeSavingsCards.length > 0 || activeExpenseCards.length > 0) && (
          <LedgerGroupBreakdownSection
            activeIncomeCards={activeIncomeCards}
            activeSavingsCards={activeSavingsCards}
            activeExpenseCards={activeExpenseCards}
          />
        )}

        {viewMode === 'list' && (
          <FilterBar
            searchQuery={searchQuery} setSearchQuery={setSearchQuery}
            advancedFilterDate={advancedFilterDate} setAdvancedFilterDate={setAdvancedFilterDate}
            advancedFilterGroup={advancedFilterGroup} setAdvancedFilterGroup={setAdvancedFilterGroup}
            advancedFilterCategory={advancedFilterCategory} setAdvancedFilterCategory={setAdvancedFilterCategory}
            typeFilter={typeFilter} setTypeFilter={setTypeFilter}
            allocationFilter={allocationFilter} setAllocationFilter={setAllocationFilter}
            minAmount={minAmount} setMinAmount={setMinAmount}
            maxAmount={maxAmount} setMaxAmount={setMaxAmount}
            dayTypeFilter={dayTypeFilter} setDayTypeFilter={setDayTypeFilter}
            availableDatesInPeriod={availableDatesInPeriod} cashflowGroups={cashflowGroups}
            activeCashflowGroupIds={activeCashflowGroupIds} activeCategoryNames={activeCategoryNames}
            categories={categories} clearFilters={clearFilters} isFilterActive={isFilterActive}
            filterPeriod={filterPeriod}
            dayTypes={dayTypes} dayTypeConfig={dayTypeConfig}
          />
        )}

        {viewMode === 'horizontal' && (
          <HorizontalFilterBar
            categories={categories}
            cashflowGroups={cashflowGroups}
            monthTransactions={monthTransactions}
            filters={horizontalFilters}
            setFilters={setHorizontalFilters}
            clearFilters={clearHorizontalFilters}
            isFilterActive={isHorizontalFilterActive}
          />
        )}
      </div>

      <LedgerContentArea
        showSkeleton={showSkeleton}
        displayTransactions={displayTransactions}
        monthTransactions={monthTransactions}
        horizontalFilters={horizontalFilters}
        clearHorizontalFilters={clearHorizontalFilters}
        showFixedCosts={showFixedCosts}
        searchElsewhere={searchElsewhere}
        showAllPeriods={() => setFilterPeriod(isCyclePeriod(filterPeriod) ? `${CYCLE_PREFIX}ALL` : 'ALL')}
        isHorizontalFilterActive={isHorizontalFilterActive}
        isFilterActive={isFilterActive}
        clearFilters={clearFilters}
        viewMode={viewMode}
        categories={categories}
        cashflowGroups={cashflowGroups}
        formatMoney={formatMoney}
        dayTypes={dayTypes}
        dayTypeConfig={dayTypeConfig}
        allDatesInPeriod={allDatesInPeriod}
        period={filterPeriod}
        currentData={currentData}
        sortedTransactions={sortedTransactions}
        sortConfig={sortConfig as { key: string; direction: 'asc' | 'desc' }}
        handleSort={handleSort}
        isDateSorted={isDateSorted}
        handleUpdateTransaction={handleUpdateTransaction}
        handleDeleteTransaction={handleDeleteTransaction}
        handleMoveTransactions={handleMoveTransactions}
        handleOpenAddModal={handleOpenAddModal}
        pageInc={pageInc}
        pageExp={pageExp}
        currentPage={currentPage}
        totalPages={totalPages}
        setCurrentPage={setCurrentPage}
      />
    </div>
  );
}

export default React.memo(LedgerView);
