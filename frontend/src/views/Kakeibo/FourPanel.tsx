import { useMemo } from 'react';
import { LayoutGrid } from 'lucide-react';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import FieldError from '@/components/shared/FieldError';
import { useMenu } from '@/hooks/useMenu';
import { readable, tc, type ThemeToken } from '@/constants/theme';
import { formatBaht } from '@/utils/formatters';
import { FOUR_KINDS, type FourKind } from '@/utils/kakeibo';
import type { Category } from '@/types';
import Panel, { toggleCls } from './Panel';
import type { FourChoice } from './plans';

const KINDS: Record<FourKind, { label: string; token: ThemeToken }> = {
  need: { label: 'จำเป็น', token: 'alloc-need' },
  want: { label: 'อยากได้', token: 'alloc-want' },
  culture: { label: 'เรียนรู้/วัฒนธรรม', token: 'info' },
  unexpected: { label: 'ไม่คาดคิด', token: 'purple' },
};
const PICKABLE = ['culture', 'unexpected'] as const;
const baht = (satang: number) => formatBaht(satang / 100);

/** รายจ่าย 4 หมวดแบบ Kakeibo ต้นตำรับ — มุมมองของหน้านี้เท่านั้น NEED/WANT ของรายการไม่เปลี่ยน */
export default function FourPanel({ totals, categories, spentByCat, choice, onChange, error, note }: {
  totals: Record<FourKind, number>;
  /** หมวดรายจ่ายทั้งหมดที่เลือกได้ */ categories: Category[];
  /** satang ของช่วงนี้ต่อหมวด */ spentByCat: ReadonlyMap<string, number>;
  choice: FourChoice;
  onChange: (update: (current: FourChoice) => FourChoice) => void;
  error: string | null;
  /** ส่วนที่ลงล่วงหน้า */ note?: React.ReactNode;
}) {
  const menu = useMenu();
  const sorted = useMemo(() => [...categories].sort((a, b) => (spentByCat.get(b.id) ?? 0) - (spentByCat.get(a.id) ?? 0)), [categories, spentByCat]);
  const total = FOUR_KINDS.reduce((n, k) => n + totals[k], 0);
  const toggle = (id: string, kind: typeof PICKABLE[number]) => onChange((c) => {
    const { [id]: was, ...rest } = c;
    return was === kind ? rest : { ...rest, [id]: kind };
  });
  return (
    <div ref={menu.rootRef} className="relative">
      <Panel
        title="รายจ่าย 4 หมวด"
        icon={LayoutGrid}
        action={
          <button ref={menu.triggerRef} onClick={() => menu.setOpen((v) => !v)} aria-expanded={menu.open} aria-haspopup="dialog" className={toggleCls(menu.open)}>
            {menu.open ? 'เสร็จ' : 'เลือกหมวด'}
          </button>
        }
        footer={<><span>รวมรายจ่าย{note}</span><span className="font-mono tabular-nums">{baht(total)}</span></>}
        overlay={menu.open && (
          <div role="dialog" aria-label="เลือกหมวดเข้า 4 หมวด" className="absolute inset-x-0 top-0 z-40 flex flex-col max-h-[420px] overflow-y-auto border border-line bg-surface shadow-2xl">
            <p className="px-4 py-2 text-[11px] text-ink-muted">หมวดที่ไม่ได้เลือกไปตาม NEED/WANT ของแต่ละรายการ · มีผลกับทุกช่วงเวลา เฉพาะแผงนี้</p>
            <ul className="divide-y divide-line border-t border-line">
              {sorted.map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-4 py-1.5 text-[13px]">
                  <CategoryGlyph icon={c.icon} color={readable(c.color ?? tc('ink-body'))} size={13} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-ink-display" title={c.name}>{c.name}</span>
                  {PICKABLE.map((k) => {
                    const on = choice[c.id] === k;
                    return (
                      <button key={k} onClick={() => toggle(c.id, k)} aria-pressed={on} aria-label={`${c.name}: ${KINDS[k].label}`} className={`${toggleCls(on)} shrink-0`}>
                        <span aria-hidden className="w-2 h-2" style={on ? { backgroundColor: tc(KINDS[k].token) } : { boxShadow: `inset 0 0 0 1px ${tc(KINDS[k].token)}` }} />
                        {k === 'culture' ? 'เรียนรู้' : KINDS[k].label}
                      </button>
                    );
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
      >
        {error && <div className="px-4 pt-2"><FieldError id="four-error" message={error} /></div>}
        <ul className="divide-y divide-line">
          {FOUR_KINDS.map((k) => {
            const picked = k === 'culture' || k === 'unexpected' ? categories.filter((c) => choice[c.id] === k).map((c) => c.name) : null;
            const pct = total > 0 ? Math.round((totals[k] / total) * 100) : 0;
            return (
              <li key={k} data-four={k} className="flex flex-col gap-1 px-4 py-2">
                <span className="flex items-baseline justify-between gap-2 text-[13px]">
                  <span className="font-bold text-ink-display">{KINDS[k].label}</span>
                  <span className="font-mono tabular-nums text-ink-display">{baht(totals[k])}<span className="ml-2 inline-block w-9 text-right text-[11px] text-ink-body">{pct}%</span></span>
                </span>
                <span aria-hidden className="flex h-1.5 bg-surface-elevated">
                  <span style={{ width: `${total > 0 ? Math.min(100, Math.max(0, (totals[k] / total) * 100)) : 0}%`, backgroundColor: tc(KINDS[k].token) }} />
                </span>
                {picked && <span className="truncate text-[11px] text-ink-muted" title={picked.join(' · ')}>{picked.length ? picked.join(' · ') : 'ยังไม่ได้เลือกหมวด'}</span>}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
