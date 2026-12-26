import React, { useState } from 'react';
import { Folders, Coins, Eye, EyeOff, ChevronDown, ListCollapse, RotateCcw } from 'lucide-react';
import { formatBaht } from '../../../utils/formatters';
import { hiddenKey } from '../utils/calendarAggregates';
import { STORAGE_KEYS } from '@/constants/storageKeys';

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
  /** the row's hide key, hiddenKey(category, section); missing on a summary row (the leftover "เงินเก็บ") */
  id?: string;
  /** the category behind the row: in the combined list its NEED and WANT rows become one */
  catId?: string;
  /** a merged row's hide keys (NEED + WANT parts): it hides or shows them together */
  ids?: string[];
  name: string;
  groupName: string;
  amount: number;
  color: string;
  groupOrder?: number;
  catOrder?: number;
  /** hidden from the calendar: the row stays, dimmed, so it can be shown again */
  excluded?: boolean;}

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
  key: 'income' | 'need' | 'want' | 'savings' | 'all';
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
  // folded sections stay folded across visits (a view preference: an unreadable store just starts all open)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.CALENDAR_LEGEND_COLLAPSED) || '[]')); } catch { return new Set(); }
  });
  const toggleCollapsed = (key: string) => setCollapsed(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    try { localStorage.setItem(STORAGE_KEYS.CALENDAR_LEGEND_COLLAPSED, JSON.stringify([...next])); } catch { /* not saved: fine */ }
    return next;
  });
  const [combined, setCombined] = useState<boolean>(() => {
    try { return localStorage.getItem(STORAGE_KEYS.CALENDAR_LEGEND_COMBINED) === '1'; } catch { return false; }
  });
  const toggleCombined = () => setCombined(prev => {
    try { localStorage.setItem(STORAGE_KEYS.CALENDAR_LEGEND_COMBINED, prev ? '0' : '1'); } catch { /* not saved: fine */ }
    return !prev;
  });

  if (!sortedGroups || sortedGroups.length === 0) {
    return (
      <div className="flex-1 bg-surface rounded-none border border-line p-4 text-center select-none">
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
  const shownTotal = (rows: AllocCatItem[]) => rows.reduce((s, r) => s + (r.excluded ? 0 : r.amount), 0);
  const incomeSection: Section = { key: 'income', label: 'รายรับ', color: tc('income'), total: shownTotal(incomeRows), rows: incomeRows };
  const saveSection: Section = { key: 'savings', label: 'SAVE', color: ALLOCATION_COLORS.savings, total: t.savings, pct: t.savingsPct, rows: t.savingsCats,
    note: t.savingsOverLeftover ? 'ลงทุนมากกว่าเงินเหลือเดือนนี้ (ใช้เงินเก่า) ยอดด้านล่างจึงรวมเกินยอด SAVE' : undefined };
  let sections: Section[];
  if (combined) {
    // NEED + WANT in one list (รายจ่าย); SAVE is not spending, so it keeps its own section
    const expenseRows = mergeByCategory([...t.needCats, ...t.wantCats]);
    // NEED and WANT each arrive sorted, but one after the other: sort the joined list again
    if (legendSortMode === 'amount') expenseRows.sort((a, b) => b.amount - a.amount);
    else expenseRows.sort((a, b) => (a.groupOrder ?? 9999) - (b.groupOrder ?? 9999)
      || (a.catOrder ?? 9999) - (b.catOrder ?? 9999)
      || a.name.localeCompare(b.name, 'th'));
    sections = [
      incomeSection,
      { key: 'all', label: 'รายจ่าย', color: tc('expense'), total: t.need + t.want,
        // rounded once: needPct + wantPct can be off by one
        pct: t.totalExpense > 0 ? Math.round(((t.need + t.want) / t.totalExpense) * 100) : 0, rows: expenseRows },
      saveSection,
    ];
  } else {
    sections = [
      incomeSection,
      { key: 'need', label: 'NEED', color: ALLOCATION_COLORS.need, total: t.need, pct: t.needPct, rows: t.needCats },
      { key: 'want', label: 'WANT', color: ALLOCATION_COLORS.want, total: t.want, pct: t.wantPct, rows: t.wantCats },
      saveSection,
    ];
  }
  // ฐานของเปอร์เซ็นต์: รายรับ เมื่อมีเงินเหลือ (จำเป็น+ตามใจ+เงินเหลือ = รายรับ) · ไม่งั้นเป็นรายจ่ายรวม
  const basisLabel = t.savings > 0 ? 'สัดส่วนของรายรับ' : 'สัดส่วนของรายจ่าย';
  // only rows this period has: a category hidden in another month doesn't count here
  const hasExclusions = sections.some((sec) => sec.rows.some((r) => r.excluded));

  return (
    // fills the column above the summary; the list scrolls when it is longer than the calendar, the header stays
    <div className="flex-1 min-h-0 flex flex-col bg-surface rounded-none border border-line select-none">
      <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 border-b border-line">
        {/* the % basis lives in each section header's tooltip, so the header row stays icons only */}
        <span className="flex-1 min-w-0 text-[13px] font-black text-ink-display whitespace-nowrap">หมวดหมู่</span>
        {hasExclusions && (
          <button
            type="button"
            onClick={() => toggleCategory('CLEAR_ALL')}
            aria-label="แสดงทั้งหมด"
            title="แสดงหมวดหมู่ที่ซ่อนไว้ทั้งหมด"
            className="m-pop-in shrink-0 p-1 rounded-sm border border-line bg-surface-elevated text-accent-ink hover:bg-surface-hover transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          data-legend-combine
          onClick={toggleCombined}
          aria-pressed={combined}
          aria-label="รวมรายจ่าย (NEED + WANT)"
          title={combined ? 'รวมรายจ่ายอยู่ · กดเพื่อแยก NEED / WANT' : 'รวมรายจ่าย: NEED + WANT เป็นรายการเดียว'}
          className={`shrink-0 flex items-center gap-1 px-2 py-1 rounded-sm border border-line transition-colors cursor-pointer ${combined ? 'bg-accent text-on-accent' : 'bg-surface-elevated text-ink-muted hover:text-ink-display'}`}
        >
          <ListCollapse className="w-3.5 h-3.5" />
          <span className="text-[11px] font-bold leading-none whitespace-nowrap">รวมรายจ่าย</span>
        </button>
        <SortToggle value={legendSortMode} onChange={handleSetSortMode} />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto quiet-scrollbar flex flex-col divide-y divide-line">
        {sections.map(sec => (
          <LegendSection
            key={sec.key}
            section={sec}
            collapsed={collapsed.has(sec.key)}
            onToggleCollapsed={() => toggleCollapsed(sec.key)}
            basisLabel={basisLabel}
            toggleCategory={toggleCategory}
            setCategoriesHidden={setCategoriesHidden}
          />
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

function LegendSection({ section, collapsed, onToggleCollapsed, basisLabel, toggleCategory, setCategoriesHidden }: {
  section: Section;
  /** what the section's % is a share of, shown in the header tooltip */
  basisLabel: string;
  /** rows folded away: the header, total and share bar stay */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  toggleCategory: (catId: string) => void;
  setCategoriesHidden: (catIds: string[], hidden: boolean) => void;
}) {
  const ids = [...new Set(section.rows.flatMap(rowIds))];
  // a section counts as shown while any of its categories is: one click hides them all, the next shows them all
  const anyShown = section.rows.some(r => r.id && !r.excluded);
  const sectionOff = ids.length > 0 && !anyShown;
  const headTitle = [
    section.pct !== undefined ? `${section.pct}% = ${basisLabel}` : null,
    ids.length === 0 ? null : anyShown ? `กดเพื่อซ่อน ${section.label} ทั้งหมดในปฏิทิน` : `กดเพื่อแสดง ${section.label} ทั้งหมดในปฏิทิน`,
  ].filter(Boolean).join(' · ') || undefined;

  return (
    <div data-section={section.key} className="px-4 py-2.5 flex flex-col gap-1.5">
      {/* the chevron sits in the left padding, so the section colour square stays in line with the row dots */}
      <div className="flex items-center gap-0.5 -ml-3.5">
      {/* fold: only the rows; hiding from the calendar is the header button next to it */}
      <button
        type="button"
        data-section-fold
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? `แสดงรายการ ${section.label}` : `ยุบรายการ ${section.label}`}
        title={collapsed ? `แสดงรายการ ${section.label}` : `ยุบรายการ ${section.label}`}
        className="shrink-0 text-ink-muted hover:text-ink-display cursor-pointer"
      >
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${collapsed ? '-rotate-90' : ''}`} />
      </button>
      <button
        type="button"
        data-section-head
        disabled={ids.length === 0}
        onClick={() => setCategoriesHidden(ids, anyShown)}
        title={headTitle}
        className={`group/head flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-default ${sectionOff ? 'opacity-40' : ''}`}
      >
        <span className="flex items-center gap-1.5 text-[12px] font-black text-ink-display">
          <span aria-hidden="true" className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: section.color }} />
          {section.label}
          {ids.length > 0 && (
            sectionOff
              ? <EyeOff className="w-3.5 h-3.5 text-ink-muted" />
              : <Eye className="w-3.5 h-3.5 text-ink-muted opacity-0 group-hover/head:opacity-100 transition-opacity" />
          )}
        </span>
        <span className="text-[12px] font-black tabular-nums tracking-tight text-ink-display">
          {formatBaht(section.total)}{section.pct !== undefined && ` (${section.pct}%)`}
        </span>
      </button>
      </div>

      {section.pct !== undefined && (
        <span aria-hidden="true" className="block h-1 bg-surface-elevated">
          <span className="m-bar block h-full w-full origin-left" style={{ scale: `${(section.pct ?? 0) / 100} 1`, backgroundColor: section.color }} />
        </span>
      )}

      {!collapsed && section.note && <p className="text-[11px] text-ink-muted">{section.note}</p>}

      {!collapsed && section.rows.length > 0 && (
        // unfolding: the rows come down from under the header (folding shut is instant, the list unmounts)
        <ul className="m-reveal flex flex-col">
          {section.rows.map(row => (
            <li key={row.id ?? row.name}>
              {row.id ? (
                <button
                  type="button"
                  data-cat-row
                  aria-pressed={!row.excluded}
                  onClick={() => (row.ids ? setCategoriesHidden(row.ids, !row.excluded) : toggleCategory(row.id!))}
                  title={`${row.name} (${row.groupName}) · ${row.excluded ? 'กดเพื่อแสดงในปฏิทิน' : 'กดเพื่อซ่อนจากปฏิทิน'}`}
                  className={`group/row flex items-center gap-2 w-full py-[3px] text-left cursor-pointer hover:bg-surface-hover ${row.excluded ? 'opacity-35' : ''}`}
                >
                  <RowBody row={row} />
                </button>
              ) : (
                <div data-cat-row className="flex items-center gap-2 w-full py-[3px]" title={`${row.name} (${row.groupName})`}>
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

/** A row's hide keys: a merged row carries both parts, a plain row its own, a summary row none. */
function rowIds(r: AllocCatItem): string[] {
  return r.ids ?? (r.id ? [r.id] : []);
}

/**
 * One row per category: a category split over NEED and WANT (row-level allocation) adds up into one row, kept where
 * its first part stood. It counts as hidden only when every part is; a click hides (or shows) all its parts.
 */
export function mergeByCategory(rows: AllocCatItem[]): AllocCatItem[] {
  const out: AllocCatItem[] = [];
  const byCat = new Map<string, AllocCatItem>();
  for (const r of rows) {
    const prev = r.catId ? byCat.get(r.catId) : undefined;
    if (!prev) {
      const copy = { ...r };
      if (r.catId) byCat.set(r.catId, copy);
      out.push(copy);
      continue;
    }
    prev.ids = [...rowIds(prev), ...rowIds(r)];
    prev.amount += r.amount;
    prev.excluded = !!prev.excluded && !!r.excluded;
  }
  return out;
}

function RowBody({ row }: { row: AllocCatItem }) {
  return (
    <>
      {/* the ring keeps a dark (slate) category colour visible on the dark panel */}
      <i aria-hidden="true" className="w-2 h-2 shrink-0 ring-1 ring-line-strong" style={{ backgroundColor: row.color }} />
      <span data-cat-name className={`flex-1 min-w-0 truncate text-[12px] font-semibold text-ink-body ${row.excluded ? 'line-through' : ''}`}>{row.name}</span>
      {/* what a click does: the eye shows on hover, and stays (crossed) on a hidden row */}
      {row.id && (row.excluded
        ? <EyeOff className="w-3.5 h-3.5 shrink-0 text-ink-muted" />
        : <Eye className="w-3.5 h-3.5 shrink-0 text-ink-muted opacity-0 group-hover/row:opacity-100 group-focus-visible/row:opacity-100" />)}
      <span className="shrink-0 text-[12px] tabular-nums tracking-tight text-ink-display">{formatBaht(row.amount)}</span>
    </>
  );
}
