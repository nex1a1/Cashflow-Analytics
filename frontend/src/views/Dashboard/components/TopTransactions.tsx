// src/views/Dashboard/components/TopTransactions.tsx
import { useCallback, useMemo, memo, useState } from 'react';
import { AlertCircle, Repeat, TrendingDown, X } from 'lucide-react';
import { formatMoney, formatBaht, THAI_MONTHS_SHORT } from '@/utils/formatters';
import { isDateInFilter, parseDateStrToObj } from '@/utils/dateHelpers';
import useToday from '@/hooks/useToday';
import { isCyclePeriod, isSingleUnitPeriod } from '@/utils/payCycle';
import { recurringKey, repeatingKeysInPeriod } from '@/utils/recurring';
import { planHatch, Shimmer } from './SummaryCards/helpers';
import { useDashboardContext } from '../context/DashboardContext';
import { TransactionDisplay, Category } from '@/types';
import CategoryGlyph from '@/components/shared/CategoryGlyph';

import { tc, readable } from '@/constants/theme';
import { PanelTitle } from '@/components/shared/panelParts';

// --- Helpers ---
/** Same as a row of the category list beside it. */
const ROW_HEIGHT = 46;

/** How many rows fill the list's box: a taller panel shows more, with no gap below and no scrolling. */
function useRowsThatFit() {
  const [rows, setRows] = useState(7);
  // a callback ref, because the box only mounts once there are rows to show
  const boxRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const measure = () => {
      if (el.clientHeight > 0) setRows(Math.max(1, Math.floor(el.clientHeight / ROW_HEIGHT)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [boxRef, rows] as const;
}

const getSmartDate = (dateStr: string | undefined, todayIso: string) => {
  if (!dateStr) return '';
  const today = parseDateStrToObj(todayIso);
  today.setHours(0, 0, 0, 0);

  const target = parseDateStrToObj(dateStr);
  target.setHours(0, 0, 0, 0);

  const diffTime = today.getTime() - target.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'วันนี้';
  if (diffDays === 1) return 'เมื่อวาน';
  if (diffDays === -1) return 'พรุ่งนี้';
  // Same style as the Ledger date column: "5 ม.ค. 26"
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${Number(d)} ${THAI_MONTHS_SHORT[Number(m) - 1]} ${y.slice(2)}`;
};

/** One row of the ranking: a transaction, or every payment of one monthly bill added up. */
interface RankedRow {
  tx: TransactionDisplay;
  amount: number;
  /** payments added up in this row */
  count: number;
  /** how many of them are dated after today */
  planCount: number;
}

interface TransactionItemProps extends RankedRow {
  index: number;
  catDef?: Category;
  maxAmount: number;
  todayIso: string;
}

const TransactionItem = memo(({ tx, amount, count, planCount, index, catDef, maxAmount, todayIso }: TransactionItemProps) => {
  // all of it entered ahead, nothing spent yet
  const isPlan = planCount === count;
  const color = catDef?.color || tc('ink-muted');
  return (
    <li className="relative flex-1 flex items-center gap-3 px-4 min-h-[40px] max-h-[56px] hover:bg-surface-hover">
      <span data-rank className="w-5 shrink-0 text-center text-xs font-black tabular-nums text-ink-muted">{index + 1}</span>
      <CategoryGlyph icon={catDef?.icon} color={color} size={14} className="shrink-0" />
      <p className="flex-1 min-w-0 text-[13px] font-semibold text-ink-soft truncate" title={`${tx.description} · ${catDef?.name || tx.category}`}>{tx.description}</p>
      <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
        {count > 1 ? <span className="text-ink-body" title={`รวม ${count} ครั้งในช่วงนี้`}>×{count}</span> : tx.date && getSmartDate(tx.date, todayIso)}
        {planCount > 0 && <span className="text-ink-body" title="ลงล่วงหน้า ยังไม่ถึงวันที่"> · แผน{count > 1 && ` ${planCount}`}</span>}
      </span>
      <span className={`shrink-0 text-sm font-bold tabular-nums ${isPlan ? 'text-ink-body' : 'text-ink-display'}`}>{formatMoney(amount)}</span>
      <span aria-hidden="true" className="absolute left-0 bottom-0 h-0.5" style={{ width: `${maxAmount > 0 ? (amount / maxAmount) * 100 : 0}%`, ...(isPlan ? planHatch(readable(color)) : { backgroundColor: color }) }} />
    </li>
  );
});

TransactionItem.displayName = 'TransactionItem';

interface TopTransactionsProps {
  /** Only this category (picked in the list beside it); all of them when left out. */
  category?: { id: string; name: string };
  onClearCategory?: () => void;
}

// --- Main Component ---
export default function TopTransactions({ category, onClearCategory }: TopTransactionsProps) {
  const { 
    transactions, 
    filterPeriod, 
    dashboardCategory, 
    hideFixedExpenses, 
    hideWantExpenses, 
    categories, 
    showSkeleton
  } = useDashboardContext();
  
  const todayIso = useToday();
  // Over several months the monthly bills (rent ×12) would fill the list; they are hidden until asked for.
  const multiUnit = Boolean(filterPeriod) && !isSingleUnitPeriod(filterPeriod);
  const [showBills, setShowBills] = useState(false);
  const onlyId = category?.id;
  const [boxRef, rowsThatFit] = useRowsThatFit();

  // Optimized useMemo with O(1) Map Lookups for Categories to maintain high performance
  const { displayTransactions, maxAmount, topSum, allFilteredExpenseSum, topPctOfTotal, billCount } = useMemo(() => {
    if (!transactions || transactions.length === 0) {
      return { 
        displayTransactions: [], 
        maxAmount: 0, 
        topSum: 0, 
        allFilteredExpenseSum: 0, 
        topPctOfTotal: 0,
        billCount: 0,
      };
    }

    // Pre-build O(1) lookup map for maximum efficiency
    const catMapById = new Map<string, Category>();
    const catMapByName = new Map<string, Category>();
    for (const c of categories) {
      catMapById.set(c.id, c);
      catMapByName.set(c.name, c);
    }

    const getCat = (tx: TransactionDisplay) => 
      (tx.category_id ? catMapById.get(tx.category_id) : undefined) || 
      (tx.category ? catMapByName.get(tx.category) : undefined);

    let filtered = [...transactions];
    
    // Date filter
    if (filterPeriod) {
      filtered = filtered.filter(tx => isDateInFilter(tx.date, filterPeriod));
    }
    
    // Type Filter: Only show Expenses
    filtered = filtered.filter(tx => {
      if (tx.group_type) return tx.group_type === 'expense';
      const catDef = getCat(tx);
      return catDef?.type === 'expense' || Number(tx.amount) < 0;
    });

    // Need/Fixed Expenses Filter
    if (hideFixedExpenses) {
      filtered = filtered.filter(tx => {
        const catDef = getCat(tx);
        const aType = tx.allocation_type || catDef?.allocation_type || 'want';
        return aType !== 'need';
      });
    }

    // Want/Lifestyle Expenses Filter
    if (hideWantExpenses) {
      filtered = filtered.filter(tx => {
        const catDef = getCat(tx);
        const aType = tx.allocation_type || catDef?.allocation_type || 'want';
        return aType !== 'want';
      });
    }

    // Category Filter
    if (dashboardCategory) {
      const activeCats = Array.isArray(dashboardCategory) ? dashboardCategory : [dashboardCategory];
      if (!activeCats.includes('ALL')) {
        filtered = filtered.filter(tx => {
          const catDef = getCat(tx);
          return (Boolean(tx.category_id) && activeCats.includes(tx.category_id!)) || 
                 activeCats.includes(tx.category) || 
                 Boolean(catDef && (activeCats.includes(catDef.id) || activeCats.includes(catDef.name)));
        });
      }
    }

    if (onlyId) filtered = filtered.filter(tx => (getCat(tx)?.id ?? tx.category_id) === onlyId);

    // Calculate total expenses for current filtered set (Financial Intelligence / Pareto)
    const allFilteredExpenseSum = filtered.reduce((acc, tx) => acc + Math.abs(Number(tx.amount)), 0);

    // Monthly bills: counted in the sum above, left out of the ranking unless asked for
    let billCount = 0;
    const toRow = (tx: TransactionDisplay): RankedRow => ({
      tx, amount: Math.abs(Number(tx.amount)), count: 1, planCount: tx.date && tx.date > todayIso ? 1 : 0,
    });
    let rows: RankedRow[];
    if (multiUnit) {
      const bills = repeatingKeysInPeriod(filtered as Parameters<typeof repeatingKeysInPeriod>[0], isCyclePeriod(filterPeriod));
      const isBill = (tx: TransactionDisplay) => Boolean(tx.category_id) && bills.has(recurringKey(tx.category_id!, tx.description));
      billCount = filtered.filter(isBill).length;
      rows = filtered.filter(tx => !isBill(tx)).map(toRow);
      if (showBills) {
        // one row per bill, or rent ×12 would take twelve places
        const perBill = new Map<string, RankedRow>();
        for (const tx of filtered.filter(isBill)) {
          const key = recurringKey(tx.category_id!, tx.description);
          const row = toRow(tx);
          const bill = perBill.get(key);
          if (!bill) { perBill.set(key, row); continue; }
          bill.amount += row.amount;
          bill.count += 1;
          bill.planCount += row.planCount;
        }
        rows.push(...perBill.values());
      }
    } else {
      rows = filtered.map(toRow);
    }

    // Sort by descending absolute amount
    rows.sort((a, b) => b.amount - a.amount);
    
    // Keep the rows that fit and attach pre-computed catDef
    const sliced = rows.slice(0, rowsThatFit);
    const results = sliced.map(row => ({
      ...row,
      catDef: getCat(row.tx)
    }));

    const max = results.length > 0 ? results[0].amount : 0;
    const sum = results.reduce((acc, item) => acc + item.amount, 0);
    const topPct = allFilteredExpenseSum > 0 ? Math.round((sum / allFilteredExpenseSum) * 100) : 0;

    return { 
      displayTransactions: results, 
      maxAmount: max, 
      topSum: sum,
      allFilteredExpenseSum,
      topPctOfTotal: topPct,
      billCount,
    };
  }, [transactions, categories, hideFixedExpenses, hideWantExpenses, dashboardCategory, rowsThatFit, filterPeriod, multiUnit, showBills, onlyId, todayIso]);

  return (
    <section aria-label="รายการใหญ่สุด" className="flex flex-col min-w-0 bg-canvas">
      <div className="px-4 py-1 min-h-[42px] border-b border-line bg-surface/80 flex items-center justify-between flex-wrap gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <PanelTitle icon={TrendingDown} title="รายการใหญ่สุด" iconClassName="shrink-0" titleClassName="whitespace-nowrap" />
          {category && (
            <button
              type="button" onClick={onClearCategory} title="กลับไปดูทุกหมวด"
              className="m-pop-in flex items-center gap-1 min-w-0 px-1.5 py-0.5 rounded-pill bg-accent/10 text-accent-ink text-[11px] font-bold hover:bg-accent/20"
            >
              <span className="truncate">{category.name}</span><X className="w-3 h-3 shrink-0" />
            </button>
          )}
          {multiUnit && billCount > 0 && !showSkeleton && (
            <button
              type="button"
              aria-pressed={showBills}
              onClick={() => setShowBills(v => !v)}
              title={showBills ? 'ซ่อนรายการที่จ่ายทุกเดือน (ค่าหอ ค่าไฟ บริการรายเดือน)' : `แสดงรายการที่จ่ายทุกเดือนด้วย รวมบิลเดียวกันเป็นแถวเดียว (${billCount} รายการ)`}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-pill border border-line text-[11px] font-bold whitespace-nowrap ${
                showBills ? 'bg-accent/10 text-accent-ink' : 'text-ink-muted hover:text-ink-soft'
              }`}
            >
              <Repeat className="w-3 h-3" />
              {showBills ? 'รวมรายการประจำ' : `ซ่อนรายการประจำ ${billCount}`}
            </button>
          )}
        </div>
        {!showSkeleton && displayTransactions.length > 0 && (
          <span
            data-sum className="text-[11px] text-ink-muted tabular-nums whitespace-nowrap"
            title={`คิดเป็น ${topPctOfTotal}% ของรายจ่ายทั้งหมดตามเงื่อนไข (${formatBaht(allFilteredExpenseSum)})`}
          >
            <span className="text-sm font-bold text-ink-display">{formatBaht(topSum)}</span> · {topPctOfTotal}%
          </span>
        )}
      </div>

      {showSkeleton ? <Shimmer className="flex-1 min-h-[200px] m-3" /> : displayTransactions.length > 0 ? (
        // sized by the category list beside it, and filled with as many rows as fit
        <div ref={boxRef} className="relative flex-1 min-h-[224px]">
          <ol key={onlyId ?? 'all'} className="absolute inset-0 overflow-y-auto custom-scrollbar flex flex-col m-fade-in">
            {displayTransactions.map((row, idx) => (
              <TransactionItem
                key={row.tx.id}
                {...row}
                index={idx}
                maxAmount={maxAmount}
                todayIso={todayIso}
              />
            ))}
          </ol>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 py-10 text-center text-ink-body">
          <AlertCircle className="w-8 h-8 text-ink-muted" />
          <p className="text-sm font-bold">ไม่มีรายการรายจ่ายที่ตรงตามเงื่อนไข</p>
          <p className="text-xs">ลองปรับตัวกรองหรือเลือกช่วงเวลาอื่น</p>
        </div>
      )}
    </section>
  );
}
