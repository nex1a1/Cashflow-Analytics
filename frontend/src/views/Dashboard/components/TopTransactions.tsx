// src/views/Dashboard/components/TopTransactions.tsx
import React, { useMemo, memo, useState } from 'react';
import { AlertCircle, Calendar, ChevronDown, Repeat, TrendingDown } from 'lucide-react';
import { formatMoney, formatBaht, THAI_MONTHS_SHORT } from '@/utils/formatters';
import { isDateInFilter, parseDateStrToObj } from '@/utils/dateHelpers';
import useToday from '@/hooks/useToday';
import { isCyclePeriod, isSingleUnitPeriod } from '@/utils/payCycle';
import { recurringKey, repeatingKeysInPeriod } from '@/utils/recurring';
import { withAlpha } from './MainChart/futureZone';
import { useDashboardContext } from '../context/DashboardContext';
import { TransactionDisplay, Category } from '@/types';
import CategoryGlyph from '@/components/shared/CategoryGlyph';

import { tc, readable } from '@/constants/theme';
import { PanelTitle } from '@/components/shared/panelParts';
import { ChartFilterBadge } from './ChartFilterBadge';

// --- Helpers ---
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

interface TransactionItemProps {
  tx: TransactionDisplay;
  index: number;
  catDef?: Category;
  maxAmount: number;
  /** dated after today: entered ahead, not spent yet */
  isPlan?: boolean;
  todayIso: string;
}

const getRankStyle = (rank: number) => {
  // Gold / silver / bronze from theme roles, so the medal reads the same in light and dark.
  if (rank === 0) return 'bg-gold text-on-gold border-gold';
  if (rank === 1) return 'bg-line-strong text-ink-display border-line-strong';
  if (rank === 2) return 'bg-orange-700 text-ink-display border-orange-700'; // bronze (not the expense red)
  return 'bg-surface-elevated text-ink-muted border-line';
};

const getCardBorderClass = (rank: number) => {
  if (rank === 0) return 'border-amber-500/25 hover:border-amber-500/50 bg-amber-950/15 hover:bg-amber-950/25';
  if (rank === 1) return 'border-slate-400/25 hover:border-slate-400/50 bg-slate-500/5 hover:bg-slate-500/12';
  if (rank === 2) return 'border-orange-500/25 hover:border-orange-500/50 bg-orange-950/15 hover:bg-orange-950/25';
  return 'border-line/60 hover:border-line-strong bg-canvas/40 hover:bg-canvas/80';
};

const TransactionItem = memo(({ tx, index, catDef, maxAmount, isPlan = false, todayIso }: TransactionItemProps) => {
  // Use scale-adjusted ratio with a minimum baseline width of 4% for visual balance
  const amountNum = typeof tx.amount === 'string' ? Number.parseFloat(tx.amount) : tx.amount;
  const rawRatio = maxAmount > 0 ? Math.abs(amountNum) / maxAmount : 0;
  const relativeWidth = rawRatio > 0 ? 4 + rawRatio * 96 : 0;

  return (
    <div
      className={`relative flex items-start gap-3.5 p-3.5 rounded-none border overflow-hidden group shadow-xs ${getCardBorderClass(index)} ${isPlan ? 'border-dashed' : ''}`}
    >
      {/* Visual Progress Bar Backdrop (High-contrast Rosso Corsa with sharp tip) */}
      <div className="absolute inset-y-0 left-0 right-0 overflow-hidden pointer-events-none z-0">
        <div
          className={`h-full ${isPlan ? '' : 'bg-linear-to-r from-white/3 to-white/9 group-hover:from-white/5 group-hover:to-white/12'}`}
          style={{
            width: `${relativeWidth}%`,
            ...(isPlan && { backgroundImage: 'repeating-linear-gradient(135deg, rgb(255 255 255 / 0.07) 0 2px, transparent 2px 6px)' }),
          }}
        />
        {/* Flat solid tip for the progress bar */}
        <div 
          className="absolute top-0 bottom-0 w-[2px] bg-line-strong group-hover:bg-ink-muted"
          style={{ left: `${relativeWidth}%` }}
        />
      </div>

      {/* Rank Badge */}
      <div className={`relative z-10 flex items-center justify-center w-6 h-6 rounded-none text-[11px] font-black border shrink-0 mt-0.5 ${getRankStyle(index)}`}>
        {index + 1}
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col gap-2">
        <p className="text-xs font-bold leading-snug line-clamp-2 break-all text-slate-200" title={tx.description}>
          {tx.description}
        </p>
        
        {/* Tags Row */}
        <div className="flex items-center gap-2 flex-wrap overflow-hidden">
          {/* Category Tag */}
          <span 
            className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-none truncate" 
            style={{ 
              color: readable(catDef?.color || tc('ink-muted')), 
              backgroundColor: `${catDef?.color || tc('ink-muted')}28`, 
              borderColor: `${catDef?.color || tc('ink-muted')}40`,
              borderWidth: '1px'
            }}
            title={catDef?.name || tx.category}
          >
            <CategoryGlyph icon={catDef?.icon} color={catDef?.color} size={14} className="shrink-0" />
            <span className="truncate">{catDef?.name || tx.category}</span>
          </span>
          
          {/* Date Tag */}
          {tx.date && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded-pill border shrink-0 bg-canvas border-line text-slate-400 group-hover:border-line-strong">
              <Calendar className="w-2.5 h-2.5" /> {getSmartDate(tx.date, todayIso)}
            </span>
          )}
          {isPlan && (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded-pill border shrink-0 text-ink-body border-line"
              style={{ backgroundImage: `repeating-linear-gradient(135deg, ${withAlpha(tc('ink-muted'), 0.35)} 0 1px, transparent 1px 4px)` }}
              title="ลงล่วงหน้า ยังไม่ถึงวันที่"
            >
              แผน
            </span>
          )}
        </div>
      </div>

      {/* Price Block */}
      <div className="relative z-10 shrink-0 flex flex-col items-end justify-start min-w-[95px] pt-0.5">
        <span className={`text-sm font-black tabular-nums whitespace-nowrap ${isPlan ? 'text-ink-body' : 'text-expense'}`}>
          {formatMoney(Math.abs(amountNum))}
        </span>
      </div>
    </div>
  );
});

TransactionItem.displayName = 'TransactionItem';

// --- Main Component ---
export default function TopTransactions() {
  const { 
    transactions, 
    filterPeriod, 
    dashboardCategory, 
    hideFixedExpenses, 
    hideWantExpenses, 
    categories, 
    topXLimit, 
    setTopXLimit,
    showSkeleton
  } = useDashboardContext();
  
  const todayIso = useToday();
  // Over several months the monthly bills (rent ×12) would fill the list; they are hidden until asked for.
  const multiUnit = Boolean(filterPeriod) && !isSingleUnitPeriod(filterPeriod);
  const [showBills, setShowBills] = useState(false);
  const cardStyles = 'rounded-none border shadow-xs h-full flex flex-col bg-canvas border-line';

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

    // Calculate total expenses for current filtered set (Financial Intelligence / Pareto)
    const allFilteredExpenseSum = filtered.reduce((acc, tx) => acc + Math.abs(Number(tx.amount)), 0);

    // Monthly bills: counted in the sum above, left out of the ranking unless asked for
    let billCount = 0;
    if (multiUnit) {
      const bills = repeatingKeysInPeriod(filtered as Parameters<typeof repeatingKeysInPeriod>[0], isCyclePeriod(filterPeriod));
      const isBill = (tx: TransactionDisplay) => Boolean(tx.category_id) && bills.has(recurringKey(tx.category_id!, tx.description));
      billCount = filtered.filter(isBill).length;
      if (!showBills) filtered = filtered.filter(tx => !isBill(tx));
    }

    // Sort by descending absolute amount
    filtered.sort((a, b) => Math.abs(Number(b.amount)) - Math.abs(Number(a.amount)));
    
    // Slice according to selected limit and attach pre-computed catDef
    const sliced = filtered.slice(0, topXLimit || 7);
    const results = sliced.map(tx => ({
      tx,
      catDef: getCat(tx)
    }));

    const max = results.length > 0 ? Math.abs(Number(results[0].tx.amount)) : 0;
    const sum = results.reduce((acc, item) => acc + Math.abs(Number(item.tx.amount)), 0);
    const topPct = allFilteredExpenseSum > 0 ? Math.round((sum / allFilteredExpenseSum) * 100) : 0;

    return { 
      displayTransactions: results, 
      maxAmount: max, 
      topSum: sum,
      allFilteredExpenseSum,
      topPctOfTotal: topPct,
      billCount,
    };
  }, [transactions, categories, hideFixedExpenses, hideWantExpenses, dashboardCategory, topXLimit, filterPeriod, multiUnit, showBills]);

  return (
    <div className={cardStyles}>
      {/* ─── HEADER (Editorial Style) ─── */}
      <div className="px-4 py-2 border-b flex items-center justify-between flex-wrap bg-surface/80 border-line w-full gap-x-2 gap-y-1.5">
        <div className="flex items-center gap-2">
          <PanelTitle icon={TrendingDown} title="รายจ่ายสูงสุด" iconClassName="shrink-0" titleClassName="whitespace-nowrap" />
          <div className="relative group shrink-0">
            <select
              value={topXLimit} 
              aria-label="จำนวนรายการสูงสุดที่แสดง"
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setTopXLimit(Number(e.target.value))}
              disabled={showSkeleton}
              className="pl-2 pr-6 py-0.5 text-xs font-black rounded-none border outline-hidden cursor-pointer appearance-none transition-colors bg-canvas border-line text-white hover:border-accent-ink focus:border-accent-ink"
            >
              {[5, 7, 10, 15, 20].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <ChevronDown className="w-3 h-3 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-50 text-white" />
          </div>
          {multiUnit && billCount > 0 && !showSkeleton && (
            <button
              type="button"
              aria-pressed={showBills}
              onClick={() => setShowBills(v => !v)}
              title={showBills ? 'ซ่อนรายการที่จ่ายทุกเดือน (ค่าหอ ค่าไฟ บริการรายเดือน)' : `แสดงรายการที่จ่ายทุกเดือนด้วย (${billCount} รายการ)`}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-pill border text-[11px] font-bold whitespace-nowrap transition-colors ${
                showBills ? 'border-line bg-accent/10 text-accent-ink' : 'border-line text-ink-muted hover:text-ink-soft'
              }`}
            >
              <Repeat className="w-3 h-3" />
              {showBills ? 'รวมรายการประจำ' : `ซ่อนรายการประจำ ${billCount}`}
            </button>
          )}
          <ChartFilterBadge />
        </div>

        {/* Real-time sum & Pareto indicator pill */}
        {!showSkeleton && displayTransactions.length > 0 && (
          <div 
            className="px-2 py-0.5 rounded-pill border text-[11px] font-black flex items-center gap-1.5 min-w-0 max-w-full bg-surface-elevated border-line text-neutral-300"
            title={`คิดเป็น ${topPctOfTotal}% ของรายจ่ายทั้งหมดตามเงื่อนไข (${formatBaht(allFilteredExpenseSum)})`}
          >
            <span className="text-neutral-400 whitespace-nowrap">รวม {displayTransactions.length} รายการ</span>
            <span className="text-expense font-bold tabular-nums whitespace-nowrap">{formatBaht(topSum)}</span>
            {allFilteredExpenseSum > 0 && (
              <span className="text-[11px] font-bold text-neutral-400 border-l border-neutral-700 pl-1.5 tabular-nums whitespace-nowrap">
                {topPctOfTotal}%
              </span>
            )}
          </div>
        )}
      </div>
      
      <div className="p-4 flex-1 flex flex-col min-h-0">
        {/* Scrollable list */}
        <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar min-h-[300px]">
          {showSkeleton ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: topXLimit || 7 }).map((_, idx) => (
                <div key={`top-skel-${idx}`} className="h-16 w-full rounded-none border animate-pulse bg-surface-elevated/40 border-line/50" />
              ))}
            </div>
          ) : (
            displayTransactions.length > 0 ? (
              <div className="flex flex-col gap-2">
                {displayTransactions.map(({ tx, catDef }, idx) => (
                  <TransactionItem 
                    key={tx.id} 
                    tx={tx} 
                    index={idx} 
                    catDef={catDef} 
                    maxAmount={maxAmount}
                    isPlan={Boolean(tx.date) && tx.date > todayIso}
                    todayIso={todayIso}
                  />
                ))}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <div className="p-4 rounded-none border border-line/60 mb-3 bg-canvas/60">
                  <AlertCircle className="w-8 h-8 opacity-25 text-neutral-400" />
                </div>
                <p className="text-sm font-bold text-neutral-400">
                  ไม่มีรายการรายจ่ายที่ตรงตามเงื่อนไข
                </p>
                <p className="text-[11px] mt-1 text-neutral-400">ลองปรับตัวกรองหรือเลือกช่วงเวลาอื่น</p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
