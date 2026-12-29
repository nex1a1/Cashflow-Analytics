import { memo } from 'react';
import { ArrowUp, Eye, EyeOff } from 'lucide-react';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { readable } from '@/constants/theme';
import { formatBaht, formatBahtShort, formatMoney } from '@/utils/formatters';
import { planHatch } from '../SummaryCards/helpers';
import { planOf } from './proportionHelpers';
import type { CategoryItemData } from './types';

const whole = (baht: number) => formatBahtShort(Math.round(baht));

interface CategoryRowProps {
  cat: CategoryItemData;
  /** The longest bar of the list, in Baht. */
  scale: number;
  /** Average of the months before; undefined when there is nothing to compare with. */
  usual?: number;
  selected: boolean;
  excluded: boolean;
  dimmed: boolean;
  onSelect: (id: string) => void;
  onExclude: (id: string) => void;
  onHover: (id: string | null) => void;
}

/** One category: its amount as a bar, a tick where it usually ends, click to list its rows, the eye to try a month without it. */
export const CategoryRow = memo(({ cat, scale, usual, selected, excluded, dimmed, onSelect, onExclude, onHover }: CategoryRowProps) => {
  const plan = planOf(cat);
  // a tenth over is noise, not news
  const over = usual !== undefined && cat.amount > usual * 1.1 ? cat.amount - usual : 0;
  const notes = [
    usual !== undefined && `ปกติ ${whole(usual)}`,
    over > 0 && `มากกว่าปกติ ${whole(over)}`,
    plan > 0 && `แผน ${whole(plan)}`,
  ].filter(Boolean).join(' · ');
  const pct = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  return (
    <li
      onMouseEnter={() => onHover(cat.id)}
      onMouseLeave={() => onHover(null)}
      className={`flex items-stretch min-w-0 transition-opacity ${selected ? 'bg-surface-elevated' : 'bg-canvas hover:bg-surface-hover'} ${dimmed ? 'opacity-50' : ''}`}
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(cat.id)}
        title={`${cat.name}${notes && ` · ${notes}`}\n${selected ? 'คลิกเพื่อกลับไปดูทุกหมวด' : 'คลิกเพื่อดู Top Transactions ของหมวดนี้'}`}
        aria-label={`${cat.name}: ${formatBaht(cat.amount)} (${cat.percentage}%)${plan > 0 ? ` — แผนที่ยังไม่ถึง ${formatBaht(plan)}` : ''}`}
        className="flex-1 min-w-0 flex flex-col justify-center gap-1.5 pl-4 pr-1 py-1.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink"
      >
        <span className="flex items-baseline gap-2 min-w-0">
          <CategoryGlyph icon={cat.icon} color={cat.color} size={15} className="shrink-0 self-center" />
          <span className={`flex-1 min-w-0 truncate text-[13px] font-semibold ${excluded ? 'line-through text-ink-muted' : 'text-ink-soft'}`}>{cat.name}</span>
          {over > 0 && !excluded && <span className="flex items-center text-[11px] text-ink-body tabular-nums"><ArrowUp className="w-3 h-3" />{whole(over)}</span>}
          <span className={`text-sm font-bold tabular-nums ${excluded ? 'line-through text-ink-muted' : 'text-ink-display'}`}>{formatMoney(cat.amount)}</span>
          <span className="w-11 text-right text-xs tabular-nums text-ink-body">{cat.percentage}%</span>
        </span>
        <span aria-hidden="true" className="relative flex h-1.5 bg-surface-elevated/50">
          {!excluded && (
            <>
              <span className="h-full" style={{ width: pct(cat.amount - plan), backgroundColor: cat.color }} />
              {plan > 0 && <span className="h-full" style={{ width: pct(plan), ...planHatch(readable(cat.color)) }} />}
            </>
          )}
          {usual !== undefined && <span className="absolute -inset-y-[3px] w-0.5 bg-ink-display" style={{ left: `calc(${pct(usual)} - 1px)` }} />}
        </span>
      </button>
      <button
        type="button"
        aria-pressed={excluded}
        onClick={() => onExclude(cat.id)}
        title={excluded ? 'นับหมวดนี้กลับมา' : 'ลองตัดหมวดนี้ออก ดูว่าเงินเหลือเพิ่มเท่าไร และซ่อนจาก Top Transactions'}
        aria-label={`${excluded ? 'นับกลับมา' : 'ลองตัดออก'}: ${cat.name}`}
        className={`w-9 shrink-0 flex items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink ${excluded ? 'text-accent-ink' : 'text-ink-muted hover:text-ink-display'}`}
      >
        {excluded ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
      </button>
    </li>
  );
});
CategoryRow.displayName = 'CategoryRow';
