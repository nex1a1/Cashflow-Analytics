// src/views/Dashboard/components/ExpenseProportion/index.tsx
import { useCallback, useMemo, useState } from 'react';
import { Inbox, RotateCcw, ShoppingBasket } from 'lucide-react';
import { PanelTitle } from '@/components/shared/panelParts';
import { PlanKey } from '@/components/shared/PlanKey';
import useToday from '@/hooks/useToday';
import { readable } from '@/constants/theme';
import { formatBaht } from '@/utils/formatters';
import { isSingleUnitPeriod } from '@/utils/payCycle';
import { useDashboardContext } from '../../context/DashboardContext';
import { ChartFilterBadge } from '../ChartFilterBadge';
import { planHatch, Shimmer } from '../SummaryCards/helpers';
import TopTransactions from '../TopTransactions';
import { CategoryRow } from './CategoryRow';
import { planOf, stripOrder, usualByCategory, whatIfWithout } from './proportionHelpers';
import type { CategoryItemData } from './types';

/** The whole of the spending as one bar, groups side by side. The rows below carry the numbers, so it is hidden from screen readers. */
const Strip = ({ items, focusId, onHover, onSelect }: {
  items: CategoryItemData[]; focusId: string | null; onHover: (id: string | null) => void; onSelect: (id: string) => void;
}) => {
  const total = items.reduce((sum, c) => sum + c.amount, 0);
  if (total <= 0) return null;
  return (
    <div className="flex h-5 gap-px" aria-hidden="true" onMouseLeave={() => onHover(null)}>
      {stripOrder(items).map((cat) => {
        const plan = planOf(cat);
        return (
          <div
            key={cat.id || cat.name}
            onMouseEnter={() => onHover(cat.id)}
            onClick={() => onSelect(cat.id)}
            title={`${cat.name} · ${formatBaht(cat.amount)} (${cat.percentage}%)`}
            className={`h-full min-w-0 flex cursor-pointer transition-opacity duration-150 ${focusId && focusId !== cat.id ? 'opacity-30' : ''}`}
            style={{ width: `${(cat.amount / total) * 100}%` }}
          >
            <div className="h-full flex-1" style={{ backgroundColor: cat.color }} />
            {plan > 0 && <div className="h-full shrink-0" style={{ width: `${(plan / cat.amount) * 100}%`, ...planHatch(readable(cat.color)) }} />}
          </div>
        );
      })}
    </div>
  );
};

/** Where the spending went, by category, with the biggest rows of the picked category (or of all) beside it. */
export function ExpenseProportion() {
  const { analytics, transactions, showSkeleton, filterPeriod, hideFixedExpenses, hideWantExpenses } = useDashboardContext();
  const today = useToday();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);

  const { sortedCats, chartTotal = 0, totalIncome = 0, netCashflow = 0 } = analytics as Omit<typeof analytics, 'sortedCats'> & { sortedCats?: CategoryItemData[] };
  const items = useMemo(() => [...(sortedCats ?? [])].sort((a, b) => b.amount - a.amount), [sortedCats]);
  const planTotal = items.reduce((sum, i) => sum + planOf(i), 0);

  // Only one month / cycle has the 3 before it loaded; a NEED / WANT filter would compare a part with the whole.
  const comparable = isSingleUnitPeriod(filterPeriod) && !showSkeleton && !hideFixedExpenses && !hideWantExpenses;
  const usual = useMemo(
    () => (comparable ? usualByCategory(transactions ?? [], items.map((c) => c.id), filterPeriod, today) : new Map<string, number>()),
    [comparable, transactions, items, filterPeriod, today],
  );
  // A year brings ~30 categories: a third column keeps the panel about one screen tall.
  const columns = items.length > 16 ? 3 : 2;
  const listRows = Math.ceil(items.length / columns);
  const scale = Math.max(1, ...items.map((c) => Math.max(c.amount, usual.get(c.id) ?? 0)));

  const select = useCallback((id: string) => setSelectedId((prev) => (prev === id ? null : id)), []);
  const exclude = useCallback((id: string) => setExcludedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])), []);

  // A chart filter can take a picked category off the list.
  const selected = items.find((c) => c.id === selectedId);
  const excluded = excludedIds.filter((id) => items.some((c) => c.id === id));
  const whatIf = whatIfWithout(items, excluded, totalIncome, netCashflow);

  return (
    <section aria-label="จ่ายกับอะไรบ้าง" className="grid gap-px border border-line bg-line" style={{ gridTemplateColumns: `minmax(0, ${columns === 3 ? 2.2 : 1.65}fr) minmax(0, 1fr)` }}>
      <div className="flex flex-col min-w-0 bg-canvas">
        <div className="px-4 py-1 min-h-[42px] border-b border-line bg-surface/80 flex items-center justify-between flex-wrap gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-2"><PanelTitle icon={ShoppingBasket} title="จ่ายกับอะไรบ้าง" /><ChartFilterBadge /></div>
          {!showSkeleton && items.length > 0 && (
            <div className="flex items-center gap-3 text-[11px] text-ink-muted tabular-nums">
              <span>{items.length} หมวด</span>
              {planTotal > 0 && <PlanKey />}
              <span>รวม <span className="text-sm font-bold text-ink-display">{formatBaht(chartTotal)}</span></span>
            </div>
          )}
        </div>
        {showSkeleton ? <Shimmer className="flex-1 min-h-[240px] m-3" /> : items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-center text-ink-body">
            <Inbox className="w-10 h-10 text-ink-muted" />
            <p className="text-sm font-bold">ไม่มีข้อมูลรายจ่าย</p>
            <p className="text-xs">ลองเปลี่ยนเดือน หรือเพิ่มรายการรายจ่ายใหม่</p>
          </div>
        ) : (
          <>
            <div className="px-4 py-3"><Strip items={items.filter((c) => !excluded.includes(c.id))} focusId={hoveredId ?? selected?.id ?? null} onHover={setHoveredId} onSelect={select} /></div>
            <ul
              className="flex-1 grid grid-flow-col gap-x-px bg-line border-t border-line"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${listRows}, minmax(2.875rem, 1fr))` }}
            >
              {items.map((cat) => (
                <CategoryRow
                  key={cat.id || cat.name} cat={cat} scale={scale} usual={usual.get(cat.id)}
                  selected={selected?.id === cat.id} excluded={excluded.includes(cat.id)} dimmed={Boolean(selected && selected.id !== cat.id)}
                  onSelect={select} onExclude={exclude} onHover={setHoveredId}
                />
              ))}
              {Array.from({ length: listRows * columns - items.length }, (_, i) => <li key={`blank-${i}`} aria-hidden="true" className="bg-canvas" />)}
            </ul>
            <div className="px-4 py-1.5 min-h-9 flex items-center gap-3 border-t border-line text-xs text-ink-body tabular-nums" aria-live="polite">
              {excluded.length > 0 ? (
                <>
                  <span>
                    ถ้าตัด {excluded.length} หมวด ประหยัด <span className="font-bold text-ink-display">{formatBaht(whatIf.saved)}</span> · เงินเหลือเป็น{' '}
                    <span className="font-bold text-ink-display">{formatBaht(whatIf.left)}</span>{whatIf.leftPct !== null && ` (${whatIf.leftPct.toFixed(1)}%)`}
                  </span>
                  <button type="button" onClick={() => setExcludedIds([])} className="ml-auto flex items-center gap-1 text-ink-body hover:text-ink-display">
                    <RotateCcw className="w-3 h-3" /> คืนค่า
                  </button>
                </>
              ) : (
                <span className="text-[11px] text-ink-muted">
                  {usual.size > 0 && 'ขีดขาว = ยอดปกติ (เฉลี่ยก่อนหน้านี้) · ลูกศร = เกินปกติเท่าไร · '}คลิกหมวดเพื่อดูรายการข้างใน · รูปตา = ลองตัดหมวดออก
                </span>
              )}
            </div>
          </>
        )}
      </div>
      <TopTransactions category={selected} onClearCategory={() => setSelectedId(null)} />
    </section>
  );
}
