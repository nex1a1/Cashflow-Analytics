// src/views/Dashboard/components/CashflowTable/index.tsx
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useDashboardContext } from '../../context/DashboardContext';
import { CashflowGroup, Category } from '@/types';
import { FilterToolbar } from './FilterToolbar';
import { CashflowTableHeader } from './CashflowTableHeader';
import { CashflowTableRow } from './CashflowTableRow';
import { CashflowTableFooter } from './CashflowTableFooter';
import { GroupTooltip } from './GroupTooltip';
import { useFilteredMaps } from './useFilteredMaps';
import { CommonTableProps, HoveredGroupState, MonthRow } from './types';
import { isDateInFilter } from '@/utils/dateHelpers';
import { isCyclePeriod, toCycleKey, cycleRange } from '@/utils/payCycle';
import useToday from '@/hooks/useToday';

const EMPTY_SET: Set<string> = new Set();

/** Marks the hovered column's cells for CSS (`data-colhover`). Kept out of React state on purpose:
 *  as state, every mouse move across the table re-rendered every row. The row half is `tr:hover`. */
function highlightColumn(table: HTMLTableElement, col: string | undefined) {
  if (table.dataset.hoverCol === col) return;
  if (col) table.dataset.hoverCol = col; else delete table.dataset.hoverCol;
  table.querySelectorAll<HTMLElement>('[data-col]').forEach((cell) => {
    cell.toggleAttribute('data-colhover', cell.dataset.col === col);
  });
}

export default function CashflowTable() {
  const { analytics, transactions = [], cashflowGroups = [], categories = [], showSkeleton, filterPeriod } =
    useDashboardContext();
  const isCycleMode = isCyclePeriod(filterPeriod);
  const today = useToday();
  const currentKey = isCycleMode ? toCycleKey(today) : today.slice(0, 7);

  // แถวที่ไม่เต็ม: โหมดรอบ = เริ่มก่อนข้อมูลวันแรกของช่วง หรือยังไม่เริ่ม (มีแค่รายการลงล่วงหน้า)
  // โหมดเดือน = เดือนอนาคตที่ยังไม่ถึง
  const partialKeys = useMemo(() => {
    if (!analytics?.sortedCashflow) return EMPTY_SET;
    const rows = (analytics.sortedCashflow as MonthRow[]).map((r) => r.monthStr);
    if (!isCycleMode) return new Set<string>(rows.filter((key) => `${key}-01` > today));
    let firstDate = '';
    transactions.forEach((t) => {
      const iso = t.date;
      if (iso && isDateInFilter(iso, filterPeriod) && (!firstDate || iso < firstDate)) firstDate = iso;
    });
    return new Set<string>(
      rows.filter((key) => {
        const { start } = cycleRange(key);
        return start < firstDate || start > today;
      }),
    );
  }, [isCycleMode, analytics?.sortedCashflow, transactions, filterPeriod, today]);

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [hoveredGroup, setHoveredGroup] = useState<HoveredGroupState | null>(null);

  const [excludedMonths, setExcludedMonths] = useState<Set<string>>(new Set());
  const [excludedGroups, setExcludedGroups] = useState<Set<string>>(new Set());
  const [excludedCategories, setExcludedCategories] = useState<Set<string>>(new Set());
  const [excludedAllocations, setExcludedAllocations] = useState<Set<string>>(new Set());
  const [isFilterBarOpen, setIsFilterBarOpen] = useState(false);

  // ─── Transaction-level allocation aggregation engine ───────────────────────
  const { filteredCatMap, filteredGroupMap } = useFilteredMaps({
    transactions, categories, cashflowGroups, excludedAllocations, analytics,
    keyFn: isCycleMode ? toCycleKey : undefined,
  });

  // รอบไม่เต็มถูกตัดออกจาก footer รวม/เฉลี่ย และ MoM เสมอ — แยกจาก excludedMonths ที่ผู้ใช้คลิกเอง
  const effectiveExcludedMonths = useMemo(
    () => (partialKeys.size ? new Set([...excludedMonths, ...partialKeys]) : excludedMonths),
    [excludedMonths, partialKeys],
  );

  // key YYYY-MM หมายถึงคนละช่วงในสองโหมด — ล้างเดือนที่คลิกตัดไว้เมื่อสลับโหมด
  useEffect(() => { setExcludedMonths(new Set()); }, [isCycleMode]);

  // ─── Callbacks ─────────────────────────────────────────────────────────────
  const toggleMonth = useCallback((monthStr: string) => {
    setExcludedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(monthStr)) next.delete(monthStr); else next.add(monthStr);
      return next;
    });
  }, []);

  const toggleGroupExclusion = useCallback((groupId: string) => {
    setExcludedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
      return next;
    });
  }, []);

  const toggleCategoryExclusion = useCallback((catId: string) => {
    setExcludedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId); else next.add(catId);
      return next;
    });
  }, []);

  const toggleAllocationFilter = useCallback((allocType: string) => {
    setExcludedAllocations((prev) => {
      const next = new Set(prev);
      if (next.has(allocType)) next.delete(allocType); else next.add(allocType);
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setExcludedGroups(new Set());
    setExcludedCategories(new Set());
    setExcludedMonths(new Set());
    setExcludedAllocations(new Set());
  }, []);

  const toggleGroup = useCallback((groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
      return next;
    });
  }, []);

  // Fix #6: precompute once per (categories, analytics) change instead of re-scanning
  // every category × month for every (row, group) pair the table renders.
  const activeCatsByGroup = useMemo(() => {
    const map = new Map<string, Category[]>();
    categories.forEach((c) => {
      const groupId = c.cashflowGroup ?? c.cashflow_group_id;
      if (!groupId) return;
      const hasData = analytics?.sortedCashflow?.some(
        (row: MonthRow) => (analytics.monthlyCatMap?.[c.id]?.[row.monthStr] || 0) > 0,
      );
      if (!hasData) return;
      if (!map.has(groupId)) map.set(groupId, []);
      map.get(groupId)!.push(c);
    });
    return map;
  }, [categories, analytics]);

  const getActiveCatsForGroup = useCallback(
    (groupId: string): Category[] => activeCatsByGroup.get(groupId) || [],
    [activeCatsByGroup],
  );

  // Fix #8: ลบ allCats (unused), Fix #12: viewport boundary detection
  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLElement>, group: CashflowGroup) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const activeCats = getActiveCatsForGroup(group.id);

      // Clamp tooltip X so it doesn't overflow viewport
      const tooltipHalfWidth = 110;
      const rawX = rect.left + rect.width / 2;
      const clampedX = Math.min(
        Math.max(rawX, tooltipHalfWidth + 8),
        window.innerWidth - tooltipHalfWidth - 8,
      );

      setHoveredGroup({
        active: true,
        x: clampedX,
        y: rect.top,
        type: 'group',
        group,
        activeCats,
      });
    },
    [getActiveCatsForGroup],
  );

  const handleCategoryMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLElement>, group: CashflowGroup, category: Category) => {
      const rect = e.currentTarget.getBoundingClientRect();

      const tooltipHalfWidth = 90;
      const rawX = rect.left + rect.width / 2;
      const clampedX = Math.min(
        Math.max(rawX, tooltipHalfWidth + 8),
        window.innerWidth - tooltipHalfWidth - 8,
      );

      setHoveredGroup({
        active: true,
        x: clampedX,
        y: rect.top,
        type: 'category',
        group,
        category,
        activeCats: [],
      });
    },
    [],
  );

  const handleMouseLeave = useCallback(() => { setHoveredGroup(null); }, []);

  const activeIncomeGroups = useMemo(
    () =>
      (cashflowGroups || [])
        .filter((g) => g.type === 'income')
        .sort((a, b) => a.order_index - b.order_index)
        .filter(
          (g) =>
            analytics?.sortedCashflow?.some((row: MonthRow) => (row.groups[g.id] || 0) > 0) || showSkeleton,
        ),
    [cashflowGroups, analytics?.sortedCashflow, showSkeleton],
  );

  const activeExpenseGroups = useMemo(
    () =>
      (cashflowGroups || [])
        .filter((g) => g.type === 'expense')
        .sort((a, b) => a.order_index - b.order_index)
        .filter(
          (g) =>
            analytics?.sortedCashflow?.some((row: MonthRow) => (row.groups[g.id] || 0) > 0) || showSkeleton,
        ),
    [cashflowGroups, analytics?.sortedCashflow, showSkeleton],
  );

  if (!showSkeleton && (!analytics || analytics.numMonths === 0 || !cashflowGroups || cashflowGroups.length === 0))
    return null;

  const thinBorder = 'border-line/60';
  const boxBorder = 'border-line-strong';
  const boundaryBorder = 'border-r-2 border-r-line!';
  const card = 'rounded-none border shadow-xs transition-colors bg-canvas border-line';

  const totalExcludedCount =
    excludedGroups.size + excludedCategories.size + excludedMonths.size + excludedAllocations.size;

  const segmentProps: CommonTableProps = {
    activeIncomeGroups, activeExpenseGroups, expandedGroups, toggleGroup,
    getActiveCatsForGroup, analytics, thinBorder, boundaryBorder, boxBorder,
    handleMouseEnter, handleCategoryMouseEnter, handleMouseLeave,
    excludedMonths: effectiveExcludedMonths, toggleMonth,
    excludedGroups, toggleGroupExclusion,
    excludedCategories, toggleCategoryExclusion,
    categories,
    filteredCatMap, filteredGroupMap,
    isCycleMode,
  };

  return (
    <div className={`${card} overflow-hidden`}>
      <FilterToolbar
        isFilterBarOpen={isFilterBarOpen}
        setIsFilterBarOpen={setIsFilterBarOpen}
        excludedAllocations={excludedAllocations}
        toggleAllocationFilter={toggleAllocationFilter}
        resetFilters={resetFilters}
        totalExcludedCount={totalExcludedCount}
      />

      <div
        className="overflow-x-auto overflow-y-hidden custom-scrollbar"
        style={{ scrollbarWidth: 'thin', scrollbarGutter: 'auto' }}
      >
        {showSkeleton ? (
          <div className="p-8">
            <div className="h-40 w-full rounded-none animate-pulse bg-surface-elevated/40" />
          </div>
        ) : (
          <table
            onMouseOver={(e) => highlightColumn(e.currentTarget, (e.target as Element).closest<HTMLElement>('[data-col]')?.dataset.col)}
            onMouseLeave={(e) => highlightColumn(e.currentTarget, undefined)}
            className="w-full min-w-full text-right text-[13px] whitespace-nowrap border-separate border-spacing-0"
          >
            <CashflowTableHeader {...segmentProps} />
            <tbody className="divide-y divide-line/40">
              {(analytics.sortedCashflow as MonthRow[]).map((row: MonthRow) => (
                <CashflowTableRow
                  key={row.monthStr}
                  row={row}
                  isExcluded={excludedMonths.has(row.monthStr)}
                  isPartial={partialKeys.has(row.monthStr)}
                  isCurrent={row.monthStr === currentKey}
                  {...segmentProps}
                />
              ))}
            </tbody>
            <CashflowTableFooter {...segmentProps} />
          </table>
        )}
      </div>
      <GroupTooltip hoveredGroup={hoveredGroup} />
    </div>
  );
}
