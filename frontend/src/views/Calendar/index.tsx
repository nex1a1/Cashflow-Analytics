// frontend/src/views/Calendar/index.tsx
import React, { useMemo, useState, useCallback } from 'react';
import DayDetailModal from '../../components/modals/DayDetailModal/index';
import CalendarSkeleton from './components/CalendarSkeleton';
import CalendarBlock from './components/CalendarBlock';
import LegendAllocationBlock from './components/LegendAllocationBlock';
import MultiPeriodGrid from './components/MultiPeriodGrid';
import PeriodSummaryBlock from './components/PeriodSummaryBlock';
import { averageSpendByDayType } from './utils/dayTypeSpend';
import { periodUnitKeys, summarizeUnit } from './utils/periodUnits';
import { THAI_MONTHS } from '@/utils/thaiMonths';
import { heaviestDays } from './utils/stripInsights';
import { dayTypeOfDate } from '@/utils/dayTypes';
import { aggregateUnits, categoryAllocations, expenseByDate, makeCategoryFinder, sumPlannedAhead } from './utils/calendarAggregates';
import { buildAllocationTotals, buildLegendGroups, countHiddenRows, type LegendSortMode } from './utils/calendarLegend';
import { periodUnitDates, parseDateStrToObj } from '../../utils/dateHelpers';
import { isCyclePeriod, isSingleUnitPeriod, stripCycle, toCycleKey, CYCLE_PREFIX, cycleLabel, cycleRangeLabel } from '../../utils/payCycle';
import useToday from '@/hooks/useToday';
import {
  CashflowGroup,
  Category,
  DayNote,
  DayType,
  TransactionDisplay,
  FrequentItem,
  TransactionPayload
} from '../../types';
import { STORAGE_KEYS } from '../../constants';

/** rows in the strip's list of the most expensive days */
const HEAVY_DAYS = 6;

export interface CalendarViewProps {
  transactions: TransactionDisplay[];
  filterPeriod: string;
  setFilterPeriod: (period: string) => void;
  handleOpenAddModal?: (dateStr?: string, type?: string) => void;
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  dayTypes: Record<string, string>;
  handleDayTypeChange: (dateStr: string, val: string) => void;
  /** โน้ตประจำวัน: ไม่ส่งมา = ดูอย่างเดียว (ไม่มีปุ่มเพิ่มโน้ต) */
  dayNotes?: Record<string, DayNote>;
  handleDayNoteChange?: (dateStr: string, text: string, icon: string) => Promise<boolean>;
  dayTypeConfig: DayType[];
  handleDeleteTransaction?: (id: string) => void;
  onSaveTransaction?: (tx: TransactionPayload) => void | Promise<void>;
  isLoading: boolean;
  /** the period's rows haven't arrived yet (stepping forward): cells show skeletons, not empty days */
  rowsPending?: boolean;
  /** the date window `transactions` holds: while rows are pending, days inside it keep showing their rows */
  loadedRange?: { start: string | null; end: string | null } | null;
  frequentItems?: FrequentItem[];
}

function CalendarView({
  transactions, filterPeriod, setFilterPeriod,
  handleOpenAddModal, categories, cashflowGroups, dayTypes,
  handleDayTypeChange, dayNotes, handleDayNoteChange, dayTypeConfig,
  handleDeleteTransaction, onSaveTransaction,
  isLoading, rowsPending = false, loadedRange = null, frequentItems = []
}: CalendarViewProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [excludedCategoryIds, setExcludedCategoryIds] = useState<Set<string>>(new Set());
  const [legendSortMode, setLegendSortMode] = useState<LegendSortMode>(() => {
    try { return localStorage.getItem(STORAGE_KEYS.CALENDAR_LEGEND_SORT) === 'amount' ? 'amount' : 'structure'; } catch { return 'structure'; }
  });

  const handleSetSortMode = useCallback((mode: LegendSortMode) => {
    setLegendSortMode(mode);
    try { localStorage.setItem(STORAGE_KEYS.CALENDAR_LEGEND_SORT, mode); } catch { /* not saved: fine */ }
  }, []);

  /** Hides (or shows) a whole set at once: a NEED / WANT / SAVE / income section of the legend. */
  const setCategoriesHidden = useCallback((catIds: string[], hidden: boolean) => {
    setExcludedCategoryIds(prev => {
      const next = new Set(prev);
      for (const id of catIds) {
        if (hidden) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);

  const toggleCategory = useCallback((catId: string) => {
    if (catId === 'CLEAR_ALL') {
      setExcludedCategoryIds(new Set());
      return;
    }
    setExcludedCategoryIds(prev => {
      const next = new Set(prev);
      if (next.has(catId)) {
        next.delete(catId);
      } else {
        next.add(catId);
      }
      return next;
    });
  }, []);
  
  // ── Logic: Smooth Loading Transition (Only on initial cold start without data) ──
  const showSkeleton = isLoading && (!transactions || transactions.length === 0) && (!dayTypes || Object.keys(dayTypes).length === 0);

  // วันในตาราง: เดือนปฏิทิน (1 → สิ้นเดือน) หรือรอบเงินเดือน (25 → 24 ข้ามสองเดือน).
  // เลขวันไม่ซ้ำกันภายในรอบเดียว (25..สิ้นเดือน, 1..24) จึงใช้เลขวันเป็น key ของ dayData ได้เหมือนเดิม
  const isCycle = isCyclePeriod(filterPeriod);
  const today = useToday();
  // หลายเดือน/รอบ: แต่ละหน่วยมีตารางของตัวเอง (dayData แยกต่อหน่วย เลขวันจึงไม่ชนกัน)
  const unitKeys = useMemo(() => {
    if (isSingleUnitPeriod(filterPeriod)) return [stripCycle(filterPeriod)];
    const keys = periodUnitKeys(filterPeriod, transactions);
    return keys.length ? keys : [isCycle ? toCycleKey(today) : today.slice(0, 7)];
  }, [filterPeriod, transactions, isCycle, today]);
  // ALL / a year / a range is trimmed to the months that have rows. While its rows are still loading, the rows held
  // belong to the last period: the view would draw those months, then jump to the real ones. Wait for them instead.
  const unitsLoading = rowsPending && !isSingleUnitPeriod(filterPeriod) && !filterPeriod.includes(',');
  const isMulti = unitsLoading || unitKeys.length > 1;
  const units = useMemo(() => unitKeys.map(key => ({ key, dates: periodUnitDates(key, isCycle) })), [unitKeys, isCycle]);
  const periodDates = useMemo(() => units.flatMap(u => u.dates), [units]);
  const periodDateSet = useMemo(() => new Set(periodDates), [periodDates]);

  const daysInMonth = periodDates.length;
  const firstDayOfMonth = parseDateStrToObj(periodDates[0]).getDay();
  const calendarTitle = isCycle
    ? `${cycleLabel(toCycleKey(periodDates[0]))} · ${cycleRangeLabel(toCycleKey(periodDates[0]))}`
    : `${THAI_MONTHS[Number(periodDates[0].slice(5, 7)) - 1]} ${periodDates[0].slice(0, 4)}`;

  const suffixDaysCount = useMemo(() => {
    const totalCells = firstDayOfMonth + daysInMonth;
    const remainder = totalCells % 7;
    return remainder === 0 ? 0 : 7 - remainder;
  }, [firstDayOfMonth, daysInMonth]);

  // Pre-filter transactions for the current month once for performance
  const currentMonthTransactions = useMemo(
    () => transactions.filter(t => t.date && periodDateSet.has(t.date)),
    [transactions, periodDateSet],
  );

  // O(1) category lookup shared by every aggregation pass below, instead of each
  // transaction doing its own O(n) categories.find(...) scan.
  const findCategory = useMemo(() => makeCategoryFinder(categories), [categories]);

  // Derive calendar grid data and base aggregates
  const { unitDays, unitTotals, unitCats, monthInc, monthExp, monthNeed, monthWant, monthSav, maxDailyExpense } = useMemo(
    () => aggregateUnits(currentMonthTransactions, units, filterPeriod, findCategory, cashflowGroups, excludedCategoryIds),
    [currentMonthTransactions, units, filterPeriod, findCategory, cashflowGroups, excludedCategoryIds],
  );
  const calendarData = unitDays[0];

  // expense per ISO date across every unit (the multi grid's cells and the day-type averages)
  const expOn = useMemo(() => expenseByDate(units, unitDays), [units, unitDays]);

  // entered ahead: counted in the totals, but not spent or earned yet
  const planned = useMemo(() => sumPlannedAhead(units, unitDays, today), [units, unitDays, today]);

  // day type of every date: marked, or the weekday / weekend default
  const typeOn = useMemo(() => {
    const map: Record<string, string> = {};
    for (const iso of periodDates) map[iso] = dayTypeOfDate(iso, dayTypes, dayTypeConfig) || '';
    return map;
  }, [periodDates, dayTypes, dayTypeConfig]);

  const unitViews = useMemo(() => {
    if (!isMulti) return [];
    const catById = new Map(categories.map(c => [c.id, c]));
    return units.map((u, i) => summarizeUnit(u, unitTotals[i], unitCats[i], expOn, typeOn, today, dayTypeConfig, catById));
  }, [isMulti, units, unitTotals, unitCats, expOn, typeOn, today, dayTypeConfig, categories]);

  const heavyDays = useMemo(
    () => (isMulti ? heaviestDays(units, unitDays, today, categories, cashflowGroups, HEAVY_DAYS) : []),
    [isMulti, units, unitDays, today, categories, cashflowGroups],
  );

  const dayTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const type of Object.values(typeOn)) if (type) counts[type] = (counts[type] || 0) + 1;
    return counts;
  }, [typeOn]);

  // Grouped active categories with totals for the current month
  const groupedLegendData = useMemo(
    () => buildLegendGroups(currentMonthTransactions, findCategory, cashflowGroups, legendSortMode),
    [currentMonthTransactions, findCategory, cashflowGroups, legendSortMode],
  );

  // Each category's split over NEED / WANT / SAVE with nothing hidden: a hidden category keeps its row (dimmed) in the
  // legend so it can be shown again, while the totals below count only what is shown.
  const fullCatAllocAmounts = useMemo(
    () => categoryAllocations(currentMonthTransactions, periodDates, findCategory, cashflowGroups),
    [currentMonthTransactions, periodDates, findCategory, cashflowGroups],
  );

  // Derived Allocation details
  const allocationTotals = useMemo(
    () => buildAllocationTotals({
      sortedGroups: groupedLegendData.sortedGroups, fullCatAllocAmounts,
      monthInc, monthExp, monthNeed, monthWant, excludedCategoryIds, legendSortMode,
    }),
    [groupedLegendData, fullCatAllocAmounts, monthInc, monthExp, monthNeed, monthWant, excludedCategoryIds, legendSortMode],
  );

  // hidden rows stay hidden across periods; the badge counts only the ones this period has
  const hiddenCount = useMemo(
    () => countHiddenRows(allocationTotals, groupedLegendData.sortedGroups, excludedCategoryIds),
    [allocationTotals, groupedLegendData, excludedCategoryIds],
  );

  const openUnit = useCallback((key: string) => setFilterPeriod((isCycle ? CYCLE_PREFIX : '') + key), [setFilterPeriod, isCycle]);

  const monthNet = monthInc - monthExp;
  const daySpend = useMemo(
    () => averageSpendByDayType(periodDates, today, expOn, typeOn, dayTypeConfig),
    [periodDates, today, expOn, typeOn, dayTypeConfig],
  );

  let content: React.ReactNode = null;

  if (showSkeleton) {
    content = <CalendarSkeleton />;
  } else {
    content = (
      // Month on the left, categories + allocation as a column on the right: the eye stays inside a narrower week row
      <div className="grid grid-cols-[minmax(0,1fr)_290px] gap-3.5 w-full">
        {/* 1. Calendar Block (Header, Grid), or one card per month / cycle */}
        {isMulti ? (
          <MultiPeriodGrid
            units={unitViews}
            heavyDays={heavyDays}
            cycle={isCycle}
            dayTypeConfig={dayTypeConfig}
            onSelectDate={setSelectedDate}
            onOpenUnit={openUnit}
            hiddenCount={hiddenCount}
            showAllCategories={() => toggleCategory('CLEAR_ALL')}
            rowsPending={rowsPending}
            loading={unitsLoading}
          />
        ) : (
        <CalendarBlock
          dates={periodDates}
          title={calendarTitle}
          firstDayOfMonth={firstDayOfMonth}
          suffixDaysCount={suffixDaysCount}
          calendarData={calendarData}
          dayTypes={dayTypes}
          dayNotes={dayNotes}
          dayTypeConfig={dayTypeConfig}
          dayTypeCounts={dayTypeCounts}
          handleDayTypeChange={handleDayTypeChange}
          onSelectDate={setSelectedDate}
          handleOpenAddModal={handleOpenAddModal}
          hiddenCount={hiddenCount}
          toggleCategory={toggleCategory}
          maxDailyExpense={maxDailyExpense}
          rowsPending={rowsPending}
          loadedRange={loadedRange}
        />
        )}

        {/* 2. Right column: categories by allocation, then the period summary. It takes the calendar's height and
            never sets it (absolute inside the stretched grid cell): the summary ends level with the calendar and
            a long category list scrolls inside its own box instead of running past the calendar. */}
        <div className="relative min-w-0">
        <div className="absolute inset-0 flex flex-col gap-3.5">
          <LegendAllocationBlock
            sortedGroups={groupedLegendData.sortedGroups}
            catAmounts={groupedLegendData.catAmounts}
            excludedCategoryIds={excludedCategoryIds}
            toggleCategory={toggleCategory}
            legendSortMode={legendSortMode}
            setCategoriesHidden={setCategoriesHidden}
            handleSetSortMode={handleSetSortMode}
            allocationTotals={allocationTotals}
          />
          <PeriodSummaryBlock
            monthExp={monthExp}
            monthNet={monthNet}
            monthSav={monthSav}
            planned={planned}
            hiddenCount={hiddenCount}
            spendByDayType={daySpend.byType}
            overallSpend={daySpend.overall}
            rowsPending={rowsPending}
          />
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full pb-6 w-full min-h-[600px]">
      {content}

      {selectedDate && (
        <DayDetailModal
          dateStr={selectedDate}
          transactions={transactions}
          categories={categories}
          cashflowGroups={cashflowGroups}
          onClose={() => setSelectedDate(null)}
          onSave={async (item) => { if (onSaveTransaction) await onSaveTransaction(item); }}
          onDelete={(id) => handleDeleteTransaction?.(id)}
          dayTypes={dayTypes}
          dayTypeConfig={dayTypeConfig}
          frequentItems={frequentItems}
          onDateChange={setSelectedDate}
          handleDayTypeChange={handleDayTypeChange}
          dayNotes={dayNotes}
          handleDayNoteChange={handleDayNoteChange}
        />
      )}
    </div>
  );
}

export default React.memo(CalendarView);
