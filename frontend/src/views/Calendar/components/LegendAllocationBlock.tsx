import React from 'react';
import { Folders, Coins, Eye, EyeOff } from 'lucide-react';
import { formatBaht } from '../../../utils/formatters';
import { hiddenKey } from '../utils/calendarAggregates';

import { tc, ALLOCATION_COLORS } from '@/constants/theme';
export interface LegendCategoryItem {
  id: string;
  name: string;
  color?: string | null;
  type?: string;
  order_index?: number;
  cashflowGroup?: string | null;
  cashflow_group_id?: string | null;
}

export interface LegendGroupItem {
  groupObj: {
    id: string;
    name: string;
    type: string;
    icon?: string | null;
    color?: string | null;
    order_index?: number;
  };
  categories: LegendCategoryItem[];
  groupTotal: number;
}

export interface AllocCatItem {
  /** the row's hide key, hiddenKey(category, section); missing on a summary row (the leftover "ยังไม่ได้ใช้") */
  id?: string;
  name: string;
  groupName: string;
  amount: number;
  color: string;
  groupOrder?: number;
  catOrder?: number;
  /** hidden from the calendar: the row stays, dimmed, so it can be shown again */
  excluded?: boolean;
}

export interface AllocationTotals {
  need: number;
  want: number;
  savings: number;
  totalExpense: number;
  needPct: number;
  wantPct: number;
  savingsPct: number;
  needCats: AllocCatItem[];
  wantCats: AllocCatItem[];
  savingsCats: AllocCatItem[];
  /** this month invested more than it had left (old money went in): SAVE's rows add up to more than its total */
  savingsOverLeftover?: boolean;
}

export interface LegendAllocationBlockProps {
  sortedGroups: LegendGroupItem[];
  catAmounts: Record<string, number>;
  excludedCategoryIds: Set<string>;
  toggleCategory: (catId: string) => void;
  /** hides or shows every category of a section at once */
  setCategoriesHidden: (catIds: string[], hidden: boolean) => void;
  legendSortMode: 'structure' | 'amount';
  handleSetSortMode: (mode: 'structure' | 'amount') => void;
  allocationTotals: AllocationTotals;
}

interface Section {
  key: 'income' | 'need' | 'want' | 'savings';
  label: string;
  color: string;
  total: number;
  /** share of the allocation basis; none for income (it is the basis) */
  pct?: number;
  rows: AllocCatItem[];
  note?: string;
}

/**
 * The calendar's right column: one list, read top to bottom. Income, then NEED / WANT / SAVE with their share of the
 * month and the categories under each (name left, amount right). A row hides or shows its category in the calendar;
 * a section header hides or shows the whole section.
 */
const LegendAllocationBlock = React.memo(function LegendAllocationBlock({
  sortedGroups, catAmounts, excludedCategoryIds, toggleCategory, setCategoriesHidden,
  legendSortMode, handleSetSortMode, allocationTotals,
}: LegendAllocationBlockProps): React.ReactElement {
  if (!sortedGroups || sortedGroups.length === 0) {
    return (
      <div className="bg-surface rounded-none border border-line p-4 text-center select-none">
        <p className="text-xs font-bold text-ink-muted">ช่วงนี้ยังไม่มีรายการ</p>
      </div>
    );
  }

  const incomeRows: AllocCatItem[] = sortedGroups
    .filter(g => g.groupObj.type === 'income')
    .flatMap(g => g.categories.map(cat => ({
      id: hiddenKey(cat.id, 'income'),
      name: cat.name,
      groupName: g.groupObj.name,
      amount: catAmounts[cat.id] || 0,
      color: cat.color || g.groupObj.color || tc('income'),
      excluded: excludedCategoryIds.has(hiddenKey(cat.id, 'income')),
    })));
  if (legendSortMode === 'amount') incomeRows.sort((a, b) => b.amount - a.amount);

  const t = allocationTotals;
  const sections: Section[] = [
    { key: 'income', label: 'รายรับ', color: tc('income'), total: incomeRows.reduce((s, r) => s + (r.excluded ? 0 : r.amount), 0), rows: incomeRows },
    { key: 'need', label: 'NEED', color: ALLOCATION_COLORS.need, total: t.need, pct: t.needPct, rows: t.needCats },
    { key: 'want', label: 'WANT', color: ALLOCATION_COLORS.want, total: t.want, pct: t.wantPct, rows: t.wantCats },
    { key: 'savings', label: 'SAVE', color: ALLOCATION_COLORS.savings, total: t.savings, pct: t.savingsPct, rows: t.savingsCats,
      note: t.savingsOverLeftover ? 'ลงทุนมากกว่าเงินเหลือเดือนนี้ (ใช้เงินเก่า) ยอดด้านล่างจึงรวมเกินยอด SAVE' : undefined },
  ];
  // ฐานของเปอร์เซ็นต์: รายรับ เมื่อมีเงินเหลือ (จำเป็น+ตามใจ+เงินเหลือ = รายรับ) · ไม่งั้นเป็นรายจ่ายรวม
  const basisLabel = t.savings > 0 ? 'สัดส่วนของรายรับ' : 'สัดส่วนของรายจ่าย';
  const hasExclusions = excludedCategoryIds.size > 0;

  return (
    <div className="bg-surface rounded-none border border-line select-none">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line">
        <span className="text-[13px] font-black text-ink-display whitespace-nowrap shrink-0">หมวดหมู่</span>
        {/* one line always: the basis note gives way (… with the full text on hover) when "แสดงทั้งหมด" needs the room */}
        <span className="flex-1 min-w-0 truncate text-[11px] text-ink-muted" title={`% = ${basisLabel}`}>· % = {basisLabel}</span>
        {hasExclusions && (
          <button
            type="button"
            onClick={() => toggleCategory('CLEAR_ALL')}
            className="px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap rounded-pill border border-accent-ink bg-accent/10 text-accent-ink hover:bg-accent/20 transition-colors cursor-pointer shrink-0"
          >
            แสดงทั้งหมด
          </button>
        )}
        <SortToggle value={legendSortMode} onChange={handleSetSortMode} />
      </div>

      <div className="flex flex-col divide-y divide-line">
        {sections.map(sec => (
          <LegendSection key={sec.key} section={sec} toggleCategory={toggleCategory} setCategoriesHidden={setCategoriesHidden} />
        ))}
      </div>
    </div>
  );
});

export default LegendAllocationBlock;

/** Icon-only sort switch: name + state (aria-pressed) so a screen reader knows which one is on. */
function SortToggle({ value, onChange }: { value: 'structure' | 'amount'; onChange: (v: 'structure' | 'amount') => void }) {
  const options: ['structure' | 'amount', string, React.ComponentType<{ className?: string }>][] = [
    ['structure', 'เรียงตามโครงสร้าง', Folders],
    ['amount', 'เรียงตามยอดเงิน', Coins],
  ];
  return (
    <div role="group" aria-label="การจัดเรียง" className="flex items-center gap-1 shrink-0 border border-line bg-surface-elevated p-0.5 rounded-sm" title="การจัดเรียง">
      {options.map(([v, title, Icon]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`p-1 rounded-sm transition-colors cursor-pointer ${value === v ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink-display bg-transparent'}`}
          title={title}
          aria-label={title}
          aria-pressed={value === v}
        >
          <Icon className="w-3.5 h-3.5" />
        </button>
      ))}
    </div>
  );
}

function LegendSection({ section, toggleCategory, setCategoriesHidden }: {
  section: Section;
  toggleCategory: (catId: string) => void;
  setCategoriesHidden: (catIds: string[], hidden: boolean) => void;
}) {
  const ids = [...new Set(section.rows.flatMap(r => (r.id ? [r.id] : [])))];
  // a section counts as shown while any of its categories is: one click hides them all, the next shows them all
  const anyShown = section.rows.some(r => r.id && !r.excluded);
  const sectionOff = ids.length > 0 && !anyShown;

  return (
    <div data-section={section.key} className="px-4 py-2.5 flex flex-col gap-1.5">
      <button
        type="button"
        data-section-head
        disabled={ids.length === 0}
        onClick={() => setCategoriesHidden(ids, anyShown)}
        title={ids.length === 0 ? undefined : anyShown ? `ซ่อน ${section.label} ทั้งหมดในปฏิทิน` : `แสดง ${section.label} ทั้งหมดในปฏิทิน`}
        className={`group/head flex items-center justify-between gap-2 w-full text-left cursor-pointer disabled:cursor-default ${sectionOff ? 'opacity-40' : ''}`}
      >
        <span className="flex items-center gap-1.5 text-[12px] font-black text-ink-display">
          <span aria-hidden="true" className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: section.color }} />
          {section.label}
          {ids.length > 0 && (
            sectionOff
              ? <EyeOff className="w-3.5 h-3.5 text-ink-muted" />
              : <Eye className="w-3.5 h-3.5 text-ink-muted opacity-0 group-hover/head:opacity-100" />
          )}
        </span>
        <span className="text-[12px] font-black tabular-nums tracking-tight text-ink-display">
          {formatBaht(section.total)}{section.pct !== undefined && ` (${section.pct}%)`}
        </span>
      </button>

      {section.pct !== undefined && (
        <span aria-hidden="true" className="block h-1 bg-surface-elevated">
          <span className="block h-full" style={{ width: `${section.pct}%`, backgroundColor: section.color }} />
        </span>
      )}

      {section.note && <p className="text-[11px] text-ink-muted">{section.note}</p>}

      {section.rows.length > 0 && (
        <ul className="flex flex-col">
          {section.rows.map(row => (
            <li key={row.id ?? row.name}>
              {row.id ? (
                <button
                  type="button"
                  data-cat-row
                  aria-pressed={!row.excluded}
                  onClick={() => toggleCategory(row.id!)}
                  title={`${row.groupName} · ${row.excluded ? 'กดเพื่อแสดงในปฏิทิน' : 'กดเพื่อซ่อนจากปฏิทิน'}`}
                  className={`flex items-center gap-2 w-full py-[3px] text-left cursor-pointer hover:bg-surface-hover ${row.excluded ? 'opacity-35' : ''}`}
                >
                  <RowBody row={row} />
                </button>
              ) : (
                <div data-cat-row className="flex items-center gap-2 w-full py-[3px]" title={row.groupName}>
                  <RowBody row={row} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RowBody({ row }: { row: AllocCatItem }) {
  return (
    <>
      <i aria-hidden="true" className="w-2 h-2 shrink-0" style={{ backgroundColor: row.color }} />
      <span data-cat-name className={`flex-1 min-w-0 truncate text-[12px] font-semibold text-ink-body ${row.excluded ? 'line-through' : ''}`}>{row.name}</span>
      <span className="shrink-0 text-[12px] tabular-nums tracking-tight text-ink-display">{formatBaht(row.amount)}</span>
    </>
  );
}
