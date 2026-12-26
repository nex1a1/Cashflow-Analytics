import { useMemo, useState, useRef, useEffect } from 'react';
import { Check, Search, X, Tag } from 'lucide-react';
import { hexToRgb } from '../../../../utils/formatters';
import { Category, CashflowGroup } from '../../../../types';
import CategoryGlyph from '../../../../components/shared/CategoryGlyph';
import { ChipTrigger } from './FilterChip';

import { tc } from '@/constants/theme';

interface GroupedCategory {
  group: Pick<CashflowGroup, 'id' | 'name'> & { icon?: string | null; color?: string | null };
  categories: Category[];
}

interface CategoryMatrixFilterProps {
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  /** 'ALL' = no category filter: nothing is ticked and every row shows */
  selectedCategories?: 'ALL' | string[];
  onChange: (cats: 'ALL' | string[]) => void;
  /** categories with rows in the period; the others are drawn faint */
  activeCategoryNames?: Set<string> | null;
  typeFilter?: string; // 'ALL' | 'INCOME' | 'EXPENSE' | 'SAVINGS'
  className?: string;
  /** Where the panel sits and how wide it is; defaults to the trigger's width. */
  popoverClassName?: string;
}

const byOrder = (a: Category, b: Category) => (a.order_index ?? 999) - (b.order_index ?? 999);

/**
 * Pick categories to look at: the first click shows only that one, more clicks add to it, and taking the
 * last one off goes back to everything (never an empty list). The group name does the same for its whole row.
 */
export default function CategoryMatrixFilter({
  categories = [],
  cashflowGroups = [],
  selectedCategories = 'ALL',
  onChange,
  activeCategoryNames = null,
  typeFilter = 'ALL',
  className = '',
  popoverClassName = 'left-0 right-0'
}: CategoryMatrixFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Focus search input on initial open WITHOUT scrolling the viewport
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => searchInputRef.current?.focus({ preventScroll: true }), 50);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setIsOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const available = useMemo(
    () => (typeFilter === 'ALL' ? categories : categories.filter(c => c.type === typeFilter.toLowerCase())),
    [categories, typeFilter],
  );

  const isActive = selectedCategories !== 'ALL';
  const selected = useMemo(() => {
    if (selectedCategories === 'ALL') return new Set<string>();
    const wanted = new Set(([] as string[]).concat(selectedCategories));
    return new Set(available.map(c => c.name).filter(n => wanted.has(n)));
  }, [selectedCategories, available]);

  const rows = useMemo(() => {
    const byGroup = new Map<string, GroupedCategory>(cashflowGroups.map(g => [g.id, { group: g, categories: [] }]));
    const loose: Category[] = [];
    available.forEach(c => {
      const row = byGroup.get(c.cashflow_group_id || c.cashflowGroup || '');
      (row ? row.categories : loose).push(c);
    });
    const all = [...byGroup.values()];
    if (loose.length > 0) all.push({ group: { id: 'other', name: 'หมวดหมู่อื่นๆ', icon: 'package', color: tc('ink-muted') }, categories: loose });

    const q = searchTerm.trim().toLowerCase();
    return all
      .map(r => ({
        ...r,
        categories: r.categories
          .filter(c => !q || r.group.name.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
          .sort(byOrder),
      }))
      .filter(r => r.categories.length > 0);
  }, [cashflowGroups, available, searchTerm]);

  /** Ticks every name, or unticks them when all were ticked already. */
  const toggle = (names: string[]) => {
    const next = new Set(selected);
    const off = names.every(n => next.has(n));
    names.forEach(n => { if (off) next.delete(n); else next.add(n); });
    onChange(next.size > 0 ? [...next] : 'ALL');
  };

  const names = [...selected];
  const valueLabel = names.length === 0
    ? 'ไม่มีหมวดที่เลือกในประเภทนี้'
    : names.length <= 2 ? names.join(', ') : `${names[0]} และอีก ${names.length - 1} หมวด`;

  return (
    <div ref={containerRef} className={`relative z-50 ${className}`}>
      <ChipTrigger
        block triggerRef={triggerRef} icon={Tag} label="หมวดหมู่" placeholder="ทุกหมวดหมู่" valueLabel={valueLabel}
        active={isActive} open={isOpen} onToggle={() => setIsOpen(v => !v)} onClear={() => onChange('ALL')}
      />

      {isOpen && (
        <div
          data-category-panel
          className={`animate-in zoom-in-95 absolute ${popoverClassName} top-[calc(100%+6px)] z-999 border border-line-strong shadow-[0_16px_40px_rgb(0_0_0/calc(0.7*var(--shadow-k)))] p-3 bg-canvas select-none flex flex-col gap-2 max-h-[70vh] overflow-y-auto`}
        >
          <div className="flex items-center gap-3 pb-2 border-b border-line">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none text-ink-muted" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="ค้นหาหมวดหรือกลุ่ม..."
                aria-label="ค้นหาหมวดหรือกลุ่ม"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full h-7 pl-7 pr-7 border rounded-none outline-hidden text-xs leading-6 font-semibold bg-surface border-line text-ink-soft focus:border-accent-ink placeholder-ink-muted"
              />
              {searchTerm && (
                <button type="button" onClick={() => setSearchTerm('')} aria-label="ล้างคำค้นหาหมวด"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-ink-muted hover:text-ink-display">
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            {isActive ? (
              <button type="button" onClick={() => onChange('ALL')} className="shrink-0 text-[11px] font-bold text-accent-ink hover:text-ink-display cursor-pointer">
                แสดงทุกหมวด
              </button>
            ) : (
              <span className="shrink-0 text-[11px] text-ink-muted">คลิกหมวดเพื่อดูเฉพาะหมวดนั้น</span>
            )}
          </div>

          {rows.length === 0 && <p className="py-6 text-center text-xs font-bold text-ink-body">ไม่พบหมวดหมู่ที่ค้นหา</p>}

          <div className="flex flex-col divide-y divide-line/60">
            {rows.map(({ group, categories: cats }) => {
              const picked = cats.filter(c => selected.has(c.name)).length;
              return (
                <div key={group.id} className="flex items-start gap-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => toggle(cats.map(c => c.name))}
                    aria-pressed={picked === cats.length}
                    title={`คลิกเพื่อสลับเลือกหมวดหมู่ทั้งหมดในกลุ่ม ${group.name}`}
                    className={`w-40 shrink-0 h-6 flex items-center gap-1.5 text-left text-[11px] font-black cursor-pointer ${picked > 0 ? 'text-ink-display' : 'text-ink-body hover:text-ink-display'}`}
                  >
                    <CategoryGlyph icon={group.icon} color={group.color} size={15} className="shrink-0" fallbackEmoji="folder" />
                    <span className="truncate">{group.name}</span>
                    {picked > 0 && <span className="shrink-0 tabular-nums text-accent-ink">{picked}/{cats.length}</span>}
                  </button>

                  <div className="flex flex-wrap gap-1 flex-1 min-w-0">
                    {cats.map(cat => {
                      const on = selected.has(cat.name);
                      const color = cat.color || tc('ink-muted');
                      const empty = !!activeCategoryNames && !activeCategoryNames.has(cat.name);
                      return (
                        <button
                          key={cat.id || cat.name}
                          type="button"
                          onClick={() => toggle([cat.name])}
                          aria-pressed={on}
                          title={empty ? 'ไม่มีรายการในช่วงนี้' : undefined}
                          style={{
                            ['--tint-border-color' as string]: on ? color : tc('line'),
                            backgroundColor: on ? `rgba(${hexToRgb(color)}, 0.2)` : undefined,
                          }}
                          className={`h-6 px-1.5 text-[11px] border tint-border rounded-pill flex items-center gap-1 cursor-pointer ${
                            on ? 'text-ink-display font-black' : empty ? 'text-ink-muted hover:text-ink-body' : 'text-ink-soft font-bold hover:bg-surface-hover hover:text-ink-display'
                          }`}
                        >
                          {on ? <Check className="w-3.5 h-3.5 shrink-0" /> : <CategoryGlyph icon={cat.icon} color={cat.color} size={15} className={`shrink-0 ${empty ? 'grayscale' : ''}`} fallbackEmoji="tag" />}
                          <span className="truncate">{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
