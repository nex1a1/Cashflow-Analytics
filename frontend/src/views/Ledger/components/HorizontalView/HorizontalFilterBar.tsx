import { useMemo } from 'react';
import { RefreshCw, Check } from 'lucide-react';
import CategoryMatrixFilter from '../common/CategoryMatrixFilter';
import SegmentGroup from '../common/SegmentGroup';
import { EXCLUDED_HEATMAP_CATEGORIES, HeatmapEngineOptions } from '../../hooks/useHeatmapEngine';
import { Category, CashflowGroup, TransactionDisplay } from '../../../../types';

interface HorizontalFilterBarProps {
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  monthTransactions: TransactionDisplay[];
  filters: HeatmapEngineOptions;
  setFilters: React.Dispatch<React.SetStateAction<HeatmapEngineOptions>>;
  clearFilters: () => void;
  isFilterActive: boolean;
}

function CheckToggle({ on, onClick, label, title }: { on: boolean; onClick: () => void; label: string; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      title={title}
      className={`h-7 flex items-center gap-1.5 px-2.5 border border-line text-[11px] font-bold whitespace-nowrap cursor-pointer ${on ? 'bg-accent/10 text-ink-display' : 'bg-surface text-ink-body hover:text-ink-display'}`}
    >
      <span className={`w-3.5 h-3.5 border border-line-strong flex items-center justify-center ${on ? 'bg-accent text-on-accent' : 'bg-canvas'}`}>
        {on && <Check className="w-2.5 h-2.5 stroke-3" />}
      </span>
      {label}
    </button>
  );
}

/** The daily table's own filters, always on one row like the list's. */
export default function HorizontalFilterBar({
  categories = [], cashflowGroups = [], monthTransactions = [],
  filters = {}, setFilters, clearFilters, isFilterActive,
}: HorizontalFilterBarProps) {
  const { selectedCategories = 'ALL', includeFixedCosts = false, allocationFilter = 'ALL', dayTypeFilter = 'ALL', hideZeroDays = false } = filters;

  /** the rent / water / power / internet categories the user really has */
  const fixedNames = useMemo(
    () => categories.filter(c => c.type === 'expense' && EXCLUDED_HEATMAP_CATEGORIES.includes(c.name)).map(c => c.name),
    [categories],
  );

  const namesWithRows = useMemo(() => {
    const set = new Set<string>();
    monthTransactions.forEach(t => {
      const cat = categories.find(c => c.name === t.category || c.id === t.category_id);
      if (cat ? cat.type === 'expense' : t.category) set.add(cat?.name || t.category);
    });
    return set;
  }, [monthTransactions, categories]);

  // The bills switch follows the picked list: on only while the list holds every one of them.
  const handleCategoryChange = (cats: 'ALL' | string[]) => setFilters(prev => ({
    ...prev,
    selectedCategories: cats,
    includeFixedCosts: cats !== 'ALL' && fixedNames.length > 0 && fixedNames.every(n => cats.includes(n)),
  }));

  const toggleFixedCosts = () => setFilters(prev => {
    const on = !prev.includeFixedCosts;
    if (!Array.isArray(prev.selectedCategories)) return { ...prev, includeFixedCosts: on };
    const rest = prev.selectedCategories.filter(n => !fixedNames.includes(n));
    const next = on ? [...rest, ...fixedNames] : rest;
    return { ...prev, includeFixedCosts: on, selectedCategories: next.length > 0 ? next : 'ALL' };
  });

  return (
    <div className="relative border border-line/60 bg-canvas z-40 p-2.5 flex items-center gap-2">
      <SegmentGroup compact value={allocationFilter} onChange={v => setFilters(prev => ({ ...prev, allocationFilter: v }))} options={[
        { value: 'ALL', label: 'ทั้งหมด' },
        { value: 'need', label: 'Need', colorScheme: 'rose' },
        { value: 'want', label: 'Want', colorScheme: 'amber' },
      ]} />
      <SegmentGroup compact value={dayTypeFilter} onChange={v => setFilters(prev => ({ ...prev, dayTypeFilter: v }))} options={[
        { value: 'ALL', label: 'ทุกวัน' },
        { value: 'WEEKDAY', label: 'จ-ศ' },
        { value: 'WEEKEND', label: 'ส-อา' },
      ]} />
      <CheckToggle on={includeFixedCosts} onClick={toggleFixedCosts} label="รวมค่าหอ/น้ำ/ไฟ/เน็ต" title="แสดงค่าเช่า ค่าน้ำ ค่าไฟ และค่าเน็ตในตาราง และนับในยอดรวม" />
      <CheckToggle on={hideZeroDays} onClick={() => setFilters(prev => ({ ...prev, hideZeroDays: !prev.hideZeroDays }))} label="ซ่อนวันที่ไม่มียอด" title="ซ่อนแถวของวันที่ไม่มีรายจ่าย" />
      <CategoryMatrixFilter
        className="flex-1 min-w-0"
        popoverClassName="right-0 w-[min(46rem,90vw)]"
        categories={categories}
        cashflowGroups={cashflowGroups}
        selectedCategories={selectedCategories}
        onChange={handleCategoryChange}
        activeCategoryNames={namesWithRows}
        typeFilter="EXPENSE"
      />
      {isFilterActive && (
        <button
          type="button"
          onClick={clearFilters}
          title="ล้างตัวกรองของตารางทั้งหมด"
          className="h-7 flex items-center gap-1 text-[11px] font-black px-2 text-ink-muted hover:text-accent-ink shrink-0 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          ล้างทั้งหมด
        </button>
      )}
    </div>
  );
}
