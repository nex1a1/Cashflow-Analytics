// frontend/src/views/Calendar/index.tsx
import React, { useMemo, useState, useCallback } from 'react';
import DayDetailModal from '../../components/modals/DayDetailModal/index';
import CalendarSkeleton from './components/CalendarSkeleton';
import CalendarBlock from './components/CalendarBlock';
import LegendAllocationBlock, { LegendGroupItem, AllocationTotals, AllocCatItem } from './components/LegendAllocationBlock';
import MultiPeriodGrid from './components/MultiPeriodGrid';
import PeriodSummaryBlock from './components/PeriodSummaryBlock';
import { averageSpendByDayType } from './utils/dayTypeSpend';
import { periodUnitKeys, summarizeUnit } from './utils/periodUnits';
import { dayTypeOfDate, THAI_MONTHS } from './utils/calendarPeriodHelpers';
import { processCalendarTransaction, hiddenKey, CalendarDayData, CalendarTotals, CategoryAllocationAmount } from './utils/calendarAggregates';
import { periodUnitDates, parseDateStrToObj } from '../../utils/dateHelpers';
import { isCyclePeriod, isSingleUnitPeriod, stripCycle, toCycleKey, monthKeyOf, CYCLE_PREFIX, cycleLabel, cycleRangeLabel } from '../../utils/payCycle';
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

import { tc } from '@/constants/theme';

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
  const [legendSortMode, setLegendSortMode] = useState<'structure' | 'amount'>(() => {
    try { return localStorage.getItem(STORAGE_KEYS.CALENDAR_LEGEND_SORT) === 'amount' ? 'amount' : 'structure'; } catch { return 'structure'; }
  });

  const handleSetSortMode = useCallback((mode: 'structure' | 'amount') => {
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
  const findCategory = useMemo(() => {
    const byId = new Map<string, Category>();
    const byName = new Map<string, Category>();
    categories.forEach(c => {
      byId.set(c.id, c);
      if (c.name) byName.set(c.name, c);
    });
    return (t: TransactionDisplay): Category | undefined =>
      (t.category_id && byId.get(t.category_id))
      || (t.category && byName.get(t.category))
      || undefined;
  }, [categories]);

  // Derive calendar grid data and base aggregates
  const { unitDays, unitTotals, unitCats, monthInc, monthExp, monthNeed, monthWant, monthSav, maxDailyExpense } = useMemo(() => {
    const unitTotals: CalendarTotals[] = units.map(() => ({ tInc: 0, tExp: 0, tNeed: 0, tWant: 0, tSav: 0 }));
    const unitCats: Record<string, CategoryAllocationAmount>[] = units.map(() => ({}));
    const unitDays = units.map(u => {
      const dayData: Record<number, CalendarDayData> = {};
      for (const iso of u.dates) dayData[Number(iso.slice(8, 10))] = { inc: 0, exp: 0, items: [], incItems: [] };
      return dayData;
    });
    const unitIndex = new Map(units.map((u, i) => [u.key, i]));

    currentMonthTransactions.forEach(t => {
      const i = unitIndex.get(monthKeyOf(t.date ?? '', filterPeriod));
      if (i === undefined) return;
      processCalendarTransaction(t, findCategory, cashflowGroups, excludedCategoryIds, unitDays[i], unitCats[i], unitTotals[i]);
    });

    let maxDailyExpense = 0;
    for (const dayData of unitDays) {
      for (const day of Object.values(dayData)) {
        day.items.sort((a, b) => b.amount - a.amount);
        day.incItems.sort((a, b) => b.amount - a.amount);
        if (day.exp > maxDailyExpense) maxDailyExpense = day.exp;
      }
    }

    const sum = (k: keyof CalendarTotals) => unitTotals.reduce((s, t) => s + t[k], 0);
    return { unitDays, unitTotals, unitCats, monthInc: sum('tInc'), monthExp: sum('tExp'), monthNeed: sum('tNeed'), monthWant: sum('tWant'), monthSav: sum('tSav'), maxDailyExpense };
  }, [currentMonthTransactions, units, filterPeriod, findCategory, cashflowGroups, excludedCategoryIds]);
  const calendarData = unitDays[0];

  // expense per ISO date across every unit (the multi grid's cells and the day-type averages)
  const expOn = useMemo(() => {
    const map: Record<string, number> = {};
    units.forEach((u, i) => { for (const iso of u.dates) map[iso] = unitDays[i][Number(iso.slice(8, 10))].exp; });
    return map;
  }, [units, unitDays]);

  // entered ahead: counted in the totals, but not spent or earned yet
  const planned = useMemo(() => {
    const sum = { exp: 0, inc: 0 };
    units.forEach((u, i) => {
      for (const iso of u.dates) {
        if (iso <= today) continue;
        const day = unitDays[i][Number(iso.slice(8, 10))];
        sum.exp += day.exp;
        sum.inc += day.inc;
      }
    });
    return sum;
  }, [units, unitDays, today]);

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

  const dayTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const type of Object.values(typeOn)) if (type) counts[type] = (counts[type] || 0) + 1;
    return counts;
  }, [typeOn]);

  // Grouped active categories with totals for the current month
  const groupedLegendData = useMemo(() => {
    const catsMap = new Map<string, Category>();
    const catAmounts: Record<string, number> = {};

    currentMonthTransactions.forEach(t => {
      const catObj = findCategory(t);
      const amt = typeof t.amount === 'number' ? t.amount : (Number.parseFloat(String(t.amount)) || 0);
      const catId = catObj ? catObj.id : (t.category_id || t.category || 'other');

      if (!catsMap.has(catId)) {
        if (catObj) {
          catsMap.set(catId, catObj);
        } else {
          catsMap.set(catId, {
            id: catId,
            name: t.category || 'อื่นๆ',
            color: tc('ink-body'),
            type: 'expense',
            cashflowGroup: null
          });
        }
      }
      catAmounts[catId] = (catAmounts[catId] || 0) + amt;
    });

    const activeCatsArray = Array.from(catsMap.values());
    const groupsMap: Record<string, LegendGroupItem> = {};
    const getGroupObj = (groupId: string | null | undefined, categoryType: string | undefined) => {
      const type = categoryType || 'expense';
      const fallbackId = `uncategorized_${type}`;
      if (groupId && groupId !== 'uncategorized') {
        const found = cashflowGroups.find(g => g.id === groupId);
        if (found) return found;
      }
      return {
        id: (groupId && groupId !== 'uncategorized') ? groupId : fallbackId,
        name: type === 'income' ? 'รายรับอื่นๆ' : (type === 'savings' ? 'เงินออมอื่นๆ' : 'หมวดหมู่อื่นๆ'),
        type: type,
        icon: type === 'income' ? 'coins' : (type === 'savings' ? 'piggy-bank' : 'tag'),
        color: tc('ink-muted'),
        order_index: 9999
      };
    };

    activeCatsArray.forEach(cat => {
      const effectiveType = cat.type || 'expense';
      const rawGroupId = cat.cashflowGroup || cat.cashflow_group_id;
      const groupId = (!rawGroupId || rawGroupId === 'uncategorized')
        ? `uncategorized_${effectiveType}`
        : rawGroupId;
      // key = กลุ่มเท่านั้น: หมวดที่ type ไม่ตรงกับกลุ่ม (กลุ่มชนะ) ต้องไม่แตกเป็นแถวซ้ำ · กลุ่มสำรองมี type อยู่ใน id แล้ว
      const groupKey = groupId;
      const amt = catAmounts[cat.id] || 0;

      if (!groupsMap[groupKey]) {
        groupsMap[groupKey] = {
          groupObj: getGroupObj(rawGroupId, effectiveType),
          categories: [],
          groupTotal: 0
        };
      }
      groupsMap[groupKey].categories.push(cat);
      groupsMap[groupKey].groupTotal += amt;
    });

    Object.values(groupsMap).forEach((gData: LegendGroupItem) => {
      gData.categories.sort((a, b) => {
        if (legendSortMode === 'amount') {
          const amtA = catAmounts[a.id] || 0;
          const amtB = catAmounts[b.id] || 0;
          if (amtB !== amtA) return amtB - amtA;
          return (a.name || '').localeCompare(b.name || '', 'th');
        } else {
          const catIdxA = a.order_index ?? 999;
          const catIdxB = b.order_index ?? 999;
          if (catIdxA !== catIdxB) return catIdxA - catIdxB;
          return (a.name || '').localeCompare(b.name || '', 'th');
        }
      });
    });

    const sortedGroups = Object.values(groupsMap).sort((a, b) => {
      const typeOrder: Record<string, number> = { income: 0, savings: 1, expense: 2 };
      const typeA = typeOrder[a.groupObj.type] ?? 9;
      const typeB = typeOrder[b.groupObj.type] ?? 9;
      if (typeA !== typeB) return typeA - typeB;

      const idxA = a.groupObj.order_index ?? 9999;
      const idxB = b.groupObj.order_index ?? 9999;
      if (idxA !== idxB) return idxA - idxB;

      return (a.groupObj.name || '').localeCompare(b.groupObj.name || '', 'th');
    });

    return { sortedGroups, catAmounts };
  }, [currentMonthTransactions, findCategory, cashflowGroups, legendSortMode]);

  // Each category's split over NEED / WANT / SAVE with nothing hidden: a hidden category keeps its row (dimmed) in the
  // legend so it can be shown again, while the totals below count only what is shown.
  const fullCatAllocAmounts = useMemo(() => {
    const dayData: Record<number, CalendarDayData> = {};
    for (const iso of periodDates) dayData[Number(iso.slice(8, 10))] = { inc: 0, exp: 0, items: [], incItems: [] };
    const all: Record<string, CategoryAllocationAmount> = {};
    const totals: CalendarTotals = { tInc: 0, tExp: 0, tNeed: 0, tWant: 0, tSav: 0 };
    const none = new Set<string>();
    currentMonthTransactions.forEach(t => processCalendarTransaction(t, findCategory, cashflowGroups, none, dayData, all, totals));
    return all;
  }, [currentMonthTransactions, periodDates, findCategory, cashflowGroups]);

  // Derived Allocation details
  const allocationTotals: AllocationTotals = useMemo(() => {
    const needCats: AllocCatItem[] = [];
    const wantCats: AllocCatItem[] = [];
    const savingsCats: AllocCatItem[] = [];

    // every category that has rows this period, the ones without a category (yet) included
    for (const { groupObj, categories: groupCats } of groupedLegendData.sortedGroups) {
      if (groupObj.type === 'income') continue;
      for (const cat of groupCats) {
        const allocs = fullCatAllocAmounts[cat.id];
        if (!allocs) continue;
        const base = {
          name: cat.name,
          groupName: groupObj.name,
          groupOrder: groupObj.order_index ?? 9999,
          catOrder: cat.order_index ?? 9999,
          color: cat.color || groupObj.color || tc('ink-body'),
        };
        // one row per category and section: hiding food under WANT leaves food under NEED shown
        const rowOf = (section: 'need' | 'want' | 'savings', amount: number): AllocCatItem => {
          const id = hiddenKey(cat.id, section);
          return { ...base, id, catId: cat.id, amount, excluded: excludedCategoryIds.has(id) };
        };
        if (allocs.need > 0) needCats.push(rowOf('need', allocs.need));
        if (allocs.want > 0) wantCats.push(rowOf('want', allocs.want));
        if (allocs.savings > 0) savingsCats.push(rowOf('savings', allocs.savings));
      }
    }

    // เงินเหลือ = รายรับ − รายจ่าย (เหมือน Dashboard) — เงินลงทุน/ออมอยู่ในนี้ จึงแสดงเป็นรายการย่อยของเงินเหลือ
    // ลงทุนเกินเงินเหลือ (เช่น เอาเงินเก่ามาลงทุน): รายการย่อยบวกกันเกินยอด จึงมีหมายเหตุบอกไว้
    const netCashflow = monthInc - monthExp;
    const netSavingsActual = Math.max(0, netCashflow);
    const totalAllocation = monthNeed + monthWant + netSavingsActual;

    const investedListed = savingsCats.reduce((sum, c) => sum + (c.excluded ? 0 : c.amount), 0);
    // investing more than this month left (old money): the rows stay, so each can still be hidden, with a note
    const savingsOverLeftover = investedListed > netSavingsActual;
    if (!savingsOverLeftover && netSavingsActual > investedListed) {
      savingsCats.push({
        name: 'เงินเก็บ',
        groupName: 'กระแสเงินสด',
        amount: netSavingsActual - investedListed,
        color: tc('income'),
        groupOrder: -1,
        catOrder: -1
      });
    }

    const sortFn = (a: AllocCatItem, b: AllocCatItem) => {
      if (legendSortMode === 'amount') {
        return b.amount - a.amount;
      }
      const gA = a.groupOrder ?? 9999;
      const gB = b.groupOrder ?? 9999;
      if (gA !== gB) return gA - gB;
      const cA = a.catOrder ?? 9999;
      const cB = b.catOrder ?? 9999;
      if (cA !== cB) return cA - cB;
      return a.name.localeCompare(b.name, 'th');
    };

    needCats.sort(sortFn);
    wantCats.sort(sortFn);
    savingsCats.sort(sortFn);

    return {
      need: monthNeed,
      want: monthWant,
      savings: netSavingsActual,
      totalExpense: totalAllocation,
      needPct: totalAllocation > 0 ? Math.round((monthNeed / totalAllocation) * 100) : 0,
      wantPct: totalAllocation > 0 ? Math.round((monthWant / totalAllocation) * 100) : 0,
      savingsPct: totalAllocation > 0 ? Math.round((netSavingsActual / totalAllocation) * 100) : 0,
      needCats,
      wantCats,
      savingsCats,
      savingsOverLeftover,
    };
  }, [groupedLegendData, fullCatAllocAmounts, monthInc, monthExp, monthNeed, monthWant, excludedCategoryIds, legendSortMode]);

  // hidden rows stay hidden across periods; the badge counts only the ones this period has
  const hiddenCount = useMemo(() => {
    const present = new Set<string>();
    for (const r of [...allocationTotals.needCats, ...allocationTotals.wantCats, ...allocationTotals.savingsCats]) if (r.id) present.add(r.id);
    for (const { groupObj, categories: cats } of groupedLegendData.sortedGroups) {
      if (groupObj.type === 'income') for (const c of cats) present.add(hiddenKey(c.id, 'income'));
    }
    let n = 0;
    for (const key of excludedCategoryIds) if (present.has(key)) n++;
    return n;
  }, [allocationTotals, groupedLegendData, excludedCategoryIds]);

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
