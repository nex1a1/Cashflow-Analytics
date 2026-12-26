// src/hooks/useFilters.ts
import { useState, useEffect, useMemo } from 'react';
import { isDateInFilter, parseDateStrToObj, generateDatesForPeriod } from '../utils/dateHelpers';
import { transactionService } from '../services/api';
import { Category, GroupedOptions, GroupedPeriodOption, TransactionDisplay } from '../types';
import { isSingleUnitPeriod, isCyclePeriod, toCycleKey, localTodayIso, CYCLE_PREFIX } from '../utils/payCycle';
import { STORAGE_KEYS } from '../constants/storageKeys';

export interface UseFiltersProps {
  transactions: TransactionDisplay[];
  categories: Category[];
  masterPeriods?: string[];
}

export default function useFilters({
  transactions,
  categories,
  masterPeriods = []
}: UseFiltersProps) {
  // ── Period ───────────────────────────────────────────────────
  const [filterPeriod, setFilterPeriod] = useState<string>(() => {
    let cycle = false;
    try { cycle = localStorage.getItem(STORAGE_KEYS.PERIOD_MODE) === 'cycle'; } catch { /* private mode */ }
    const today = localTodayIso();
    return cycle ? CYCLE_PREFIX + toCycleKey(today) : today.slice(0, 7);
  });

  // remember ปฏิทิน / รอบเงินเดือน across reloads
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.PERIOD_MODE, isCyclePeriod(filterPeriod) ? 'cycle' : 'calendar'); } catch { /* ignore */ }
  }, [filterPeriod]);

  // ── Advanced filters (LedgerView) ───────────────────────────
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [advancedFilterCategory, setAdvancedFilterCategory] = useState<string | string[]>('ALL');
  const [advancedFilterGroup, setAdvancedFilterGroup] = useState<string>('ALL');
  const [advancedFilterDate, setAdvancedFilterDate] = useState<string>('ALL');

  // NEW filters
  const [typeFilter, setTypeFilter] = useState<string>('ALL'); // ALL, INCOME, EXPENSE
  const [minAmount, setMinAmount] = useState<string>('');
  const [maxAmount, setMaxAmount] = useState<string>('');
  const [dayTypeFilter, setDayTypeFilter] = useState<string>('ALL'); // ALL, WEEKDAY, WEEKEND
  const [allocationFilter, setAllocationFilter] = useState<string>('ALL'); // ALL, need, want, savings

  // Debounce search query
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // FTS5 search results from the database, tagged with the query they answer. Used only while that query is
  // the current one; otherwise (still running, or rows = null because the server search failed) the list falls
  // back to the rows already loaded — never the previous query's results, never an empty "ไม่พบรายการ" flash.
  const [searchResults, setSearchResults] = useState<{ q: string; rows: TransactionDisplay[] | null }>({ q: '', rows: null });

  // Fetch FTS5 search results from backend when debouncedSearch is active
  useEffect(() => {
    const q = debouncedSearch.trim();
    if (!q) return;

    let active = true;
    transactionService
      .search(q)
      .then(results => {
        if (active) setSearchResults({ q, rows: results });
      })
      .catch(err => {
        console.error('Failed to search using FTS5:', err);
        if (active) setSearchResults({ q, rows: null });
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch]);

  // Sync searchResults when transactions state updates (e.g. inline edits)
  useEffect(() => {
    if (debouncedSearch.trim() && searchResults.rows?.length) {
      setSearchResults(prev => prev.rows ? {
        ...prev,
        rows: prev.rows.map(r => transactions.find(t => t.id === r.id) || r),
      } : prev);
    }
  }, [transactions, debouncedSearch, searchResults.rows?.length]);

  // reset filters when period changes
  useEffect(() => {
    setAdvancedFilterDate('ALL');
  }, [filterPeriod]);

  const clearFilters = () => {
    setSearchQuery('');
    setAdvancedFilterCategory('ALL');
    setAdvancedFilterGroup('ALL');
    setAdvancedFilterDate('ALL');
    setTypeFilter('ALL');
    setAllocationFilter('ALL');
    setMinAmount('');
    setMaxAmount('');
    setDayTypeFilter('ALL');
  };

  // ── Period picker options (Using Master List from DB) ────────
  const groupedOptions: GroupedOptions = useMemo(() => {
    const yearsMap: Record<string, GroupedPeriodOption> = {};
    masterPeriods.forEach(periodStr => {
      // periodStr is YYYY-MM
      const [y, mStr] = periodStr.split('-');
      const m = Number.parseInt(mStr, 10);

      if (!yearsMap[y]) yearsMap[y] = { months: new Set(), quarters: new Set(), halves: new Set() };
      yearsMap[y].months.add(periodStr);
      if (m >= 1 && m <= 3) yearsMap[y].quarters.add(`${y}-Q1`);
      if (m >= 4 && m <= 6) yearsMap[y].quarters.add(`${y}-Q2`);
      if (m >= 7 && m <= 9) yearsMap[y].quarters.add(`${y}-Q3`);
      if (m >= 10 && m <= 12) yearsMap[y].quarters.add(`${y}-Q4`);
      if (m >= 1 && m <= 6) yearsMap[y].halves.add(`${y}-H1`);
      if (m >= 7 && m <= 12) yearsMap[y].halves.add(`${y}-H2`);
    });
    return { yearsMap, sortedYears: Object.keys(yearsMap).sort((a, b) => b.localeCompare(a)) };
  }, [masterPeriods]);

  // ── เดือนที่มีข้อมูล (Master List) ──
  const rawAvailableMonths: string[] = useMemo(() => {
    return [...masterPeriods].sort((a, b) => b.localeCompare(a));
  }, [masterPeriods]);

  // ── Derived booleans ─────────────────────────────────────────
  const isReadOnlyView = !isSingleUnitPeriod(filterPeriod);

  // ── Dates ที่มีใน period ปัจจุบัน (ใช้ใน LedgerView filter) ──
  const availableDatesInPeriod: string[] = useMemo(() => {
    const dates = new Set(
      transactions
        .filter(t => isDateInFilter(t.date, filterPeriod))
        .map(t => t.date)
    );
    return Array.from(dates).sort(
      (a, b) => (parseDateStrToObj(a)?.getTime() || 0) - (parseDateStrToObj(b)?.getTime() || 0)
    );
  }, [transactions, filterPeriod]);

  // ── All Dates ใน period (ใช้ใน Horizontal Ledger เพื่อโชว์วันที่ไม่มีรายการ) ──
  const allDatesInPeriod: string[] = useMemo(() => {
    return generateDatesForPeriod(filterPeriod, transactions);
  }, [transactions, filterPeriod]);

  // ── Cashflow group IDs ที่มีข้อมูลจริงใน period ปัจจุบัน ────
  const activeCashflowGroupIds: Set<string> = useMemo(() => {
    const ids = new Set<string>();
    transactions
      .filter(t => isDateInFilter(t.date, filterPeriod))
      .forEach(t => {
        const cat =
          categories.find(c => c.id === t.category_id) || categories.find(c => c.name === t.category);
        const gId = cat?.cashflowGroup || cat?.cashflow_group_id;
        if (gId) ids.add(gId);
      });
    return ids;
  }, [transactions, filterPeriod, categories]);

  // ── Category names ที่มีข้อมูลจริงใน period ปัจจุบัน ────
  const activeCategoryNames: Set<string> = useMemo(() => {
    const names = new Set<string>();
    transactions
      .filter(t => isDateInFilter(t.date, filterPeriod))
      .forEach(t => {
        const cat =
          categories.find(c => c.id === t.category_id) || categories.find(c => c.name === t.category);
        if (cat) {
          names.add(cat.name);
        } else if (t.category) {
          names.add(t.category);
        }
      });
    return names;
  }, [transactions, filterPeriod, categories]);

  // ── displayTransactions: filtered list สำหรับ LedgerView ────
  // searchElsewhere: how many rows outside the period the server search also found, under the same filters
  const { displayTransactions, searchElsewhere } = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const server = searchResults.q === debouncedSearch.trim() ? searchResults.rows : null;
    const baseTransactions = !q ? transactions
      : server ?? transactions.filter(t => `${t.description ?? ''} ${t.category ?? ''}`.toLowerCase().includes(q));
    // Only a server answer covers every period; the rows in memory are just the loaded range.
    let filtered = server && q ? baseTransactions : baseTransactions.filter(t => isDateInFilter(t.date, filterPeriod));

    const getCat = (t: TransactionDisplay) =>
      categories.find(c => c.id === t.category_id) || categories.find(c => c.name === t.category);

    // 1. Type Filter (Income/Expense/Savings)
    if (typeFilter !== 'ALL') {
      const type = typeFilter.toLowerCase(); // INCOME / EXPENSE / SAVINGS
      filtered = filtered.filter(t => getCat(t)?.type === type);
    }

    // 2. Date Filter
    if (advancedFilterDate !== 'ALL') {
      if (advancedFilterDate === 'WEEKDAY') {
        filtered = filtered.filter(t => {
          const day = parseDateStrToObj(t.date).getDay(); // local date: new Date("YYYY-MM-DD") is UTC and flips the weekday west of UTC
          return day !== 0 && day !== 6;
        });
      } else if (advancedFilterDate === 'WEEKEND') {
        filtered = filtered.filter(t => {
          const day = parseDateStrToObj(t.date).getDay();
          return day === 0 || day === 6;
        });
      } else if (advancedFilterDate.includes(',')) {
        const dateSet = new Set(advancedFilterDate.split(','));
        filtered = filtered.filter(t => dateSet.has(t.date));
      } else {
        filtered = filtered.filter(t => t.date === advancedFilterDate);
      }
    }

    // 3. Category Filter
    if (advancedFilterCategory !== 'ALL') {
      if (Array.isArray(advancedFilterCategory)) {
        if (advancedFilterCategory.length === 0) {
          filtered = [];
        } else {
          filtered = filtered.filter(t => {
            const cat = getCat(t);
            const catName = cat?.name || t.category;
            return advancedFilterCategory.includes(catName);
          });
        }
      } else {
        filtered = filtered.filter(t => {
          const cat = getCat(t);
          const catName = cat?.name || t.category;
          return catName === advancedFilterCategory;
        });
      }
    }

    // 4. Group Filter (Strictly Custom Group IDs)
    if (advancedFilterGroup !== 'ALL') {
      filtered = filtered.filter(t => {
        const cat = getCat(t);
        return (cat?.cashflowGroup || cat?.cashflow_group_id) === advancedFilterGroup;
      });
    }

    // 5. Amount Range Filter
    const min = Number.parseFloat(minAmount);
    const max = Number.parseFloat(maxAmount);
    if (!Number.isNaN(min)) filtered = filtered.filter(t => Math.abs(t.amount) >= min);
    if (!Number.isNaN(max)) filtered = filtered.filter(t => Math.abs(t.amount) <= max);

    // 6. Day Type (Weekend/Weekday) Filter
    if (dayTypeFilter !== 'ALL') {
      filtered = filtered.filter(t => {
        const day = parseDateStrToObj(t.date).getDay();
        const isWeekend = day === 0 || day === 6;
        return dayTypeFilter === 'WEEKEND' ? isWeekend : !isWeekend;
      });
    }

    // 6.5 Allocation Filter (Need/Want/Savings)
    if (allocationFilter !== 'ALL') {
      filtered = filtered.filter(t => {
        const cat = getCat(t);
        if (cat?.type === 'income') return false;
        const aType = t.allocation_type || cat?.allocation_type || 'want';
        return aType === allocationFilter;
      });
    }

    const inPeriod = filtered.filter(t => isDateInFilter(t.date, filterPeriod));
    return { displayTransactions: inPeriod, searchElsewhere: filtered.length - inPeriod.length };
  }, [
    transactions,
    searchResults,
    filterPeriod,
    debouncedSearch,
    advancedFilterCategory,
    advancedFilterGroup,
    advancedFilterDate,
    typeFilter,
    allocationFilter,
    minAmount,
    maxAmount,
    dayTypeFilter,
    categories
  ]);

  // Any list counts, an empty one too: it shows nothing (see the category filter above), so the
  // "clear filters" button must be there to undo it.
  const isCategoryActive = advancedFilterCategory !== 'ALL';

  const isFilterActive = Boolean(
    searchQuery ||
      advancedFilterDate !== 'ALL' ||
      advancedFilterGroup !== 'ALL' ||
      isCategoryActive ||
      typeFilter !== 'ALL' ||
      allocationFilter !== 'ALL' ||
      minAmount ||
      maxAmount ||
      dayTypeFilter !== 'ALL'
  );

  return {
    filterPeriod,
    setFilterPeriod,
    groupedOptions,
    rawAvailableMonths,
    isReadOnlyView,
    searchQuery,
    setSearchQuery,
    advancedFilterCategory,
    setAdvancedFilterCategory,
    advancedFilterGroup,
    setAdvancedFilterGroup,
    advancedFilterDate,
    setAdvancedFilterDate,
    typeFilter,
    setTypeFilter,
    allocationFilter,
    setAllocationFilter,
    minAmount,
    setMinAmount,
    maxAmount,
    setMaxAmount,
    dayTypeFilter,
    setDayTypeFilter,
    availableDatesInPeriod,
    allDatesInPeriod,
    displayTransactions,
    searchElsewhere,
    activeCashflowGroupIds,
    activeCategoryNames,
    isFilterActive,
    clearFilters
  };
}
