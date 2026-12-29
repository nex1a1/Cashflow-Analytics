import React from 'react';
import { CALENDAR_HEAT_LABELS } from '@/utils/calendarHeat';
import { MATRIX_HEAT, round } from './MonthMatrix';
import type { HeavyDay, SpendLevelRow } from '../utils/stripInsights';
import { formatBaht, formatThaiDayMonth } from '../../../utils/formatters';

const Head = ({ title, note }: { title: string; note: string }) => (
  <div className="flex items-baseline gap-2 h-7 border-b border-line whitespace-nowrap overflow-x-clip">
    <h4 className="text-[12px] font-bold text-ink-soft">{title}</h4>
    <span className="text-[11px] text-ink-muted">{note}</span>
  </div>
);

/** Under the strip in the money view: which kind of day the money goes to, and the days that cost the most. */
export default function StripInsights({ levels, heavyDays, showYear, pending, onSelectDate }: {
  levels: SpendLevelRow[]; heavyDays: HeavyDay[];
  /** the period spans years: a date alone would be ambiguous */
  showYear: boolean;
  pending: boolean; onSelectDate: (d: string) => void;
}): React.ReactElement | null {
  const total = levels.reduce((s, l) => s + l.amount, 0);
  const days = levels.reduce((s, l) => s + l.days, 0);
  if (total <= 0) return null;
  const pct = (n: number) => `${Math.round((n / total) * 100)}%`;
  const big = { days: levels[3].days + levels[4].days, amount: levels[3].amount + levels[4].amount };

  return (
    <div className={`mt-4 grid grid-cols-2 gap-8 ${pending ? 'invisible' : ''}`}>
      <section data-spend-levels className="min-w-0">
        <Head title="เงินไปอยู่กับวันแบบไหน" note={`${days} วันที่ผ่านมา`} />
        {levels.map((l, level) => l.days > 0 && (
          <div key={level} data-level={level} className="grid items-center h-7 gap-3 text-[12px] tabular-nums" style={{ gridTemplateColumns: '76px 52px minmax(0, 1fr) 76px 36px' }}>
            <span className="flex items-center gap-1.5 text-ink-body whitespace-nowrap">
              <i aria-hidden="true" className={`w-3 h-3 shrink-0 ${level ? MATRIX_HEAT[level] : 'bg-canvas shadow-[inset_0_0_0_1px_rgb(var(--line))]'}`} />
              {level ? CALENDAR_HEAT_LABELS[level - 1] : 'ไม่จ่าย'}
            </span>
            <span className="text-right text-ink-body whitespace-nowrap">{l.days} วัน</span>
            <span aria-hidden="true" className="h-2"><i className={`block h-full ${level ? MATRIX_HEAT[level] : ''}`} style={{ width: `${(l.amount / total) * 100}%` }} /></span>
            <span className="text-right font-mono font-bold text-ink-display">{round(l.amount)}</span>
            <span className="text-right text-ink-muted">{pct(l.amount)}</span>
          </div>
        ))}
        {big.days > 0 && (
          <p className="pt-1.5 text-[11px] text-ink-muted">
            วันที่จ่ายตั้งแต่ ฿1,000 มี {big.days} วัน รวมเป็น <span className="font-bold text-ink-soft">{pct(big.amount)}</span> ของรายจ่าย
          </p>
        )}
      </section>

      <section data-heavy-days className="min-w-0">
        <Head title="วันที่จ่ายหนักสุด" note="ไม่นับค่าที่พักและบริการรายเดือน" />
        {heavyDays.map(d => (
          <button
            key={d.date}
            type="button"
            data-heavy-day={d.date}
            onClick={() => onSelectDate(d.date)}
            title={d.bills > 0 ? `วันนี้มีบิลอีก ${formatBaht(d.bills)}` : 'เปิดดูวันนี้'}
            className="w-full grid items-center h-7 gap-3 text-left text-[12px] cursor-pointer hover:bg-surface-hover"
            style={{ gridTemplateColumns: `${showYear ? 76 : 56}px minmax(0, 1fr) 76px` }}
          >
            <span className="font-bold text-ink-soft tabular-nums whitespace-nowrap">{formatThaiDayMonth(d.date)}{showYear ? ` ${d.date.slice(2, 4)}` : ''}</span>
            <span className="min-w-0 flex items-center gap-1.5 text-ink-body">
              <i aria-hidden="true" className="w-2 h-2 shrink-0 bg-ink-muted" style={{ backgroundColor: d.main.color || undefined }} />
              <span className="min-w-0 truncate">{d.main.name}</span>
              {d.others > 0 && <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">+{d.others}</span>}
            </span>
            <span className="text-right font-mono font-bold tabular-nums text-expense">{round(d.amount)}</span>
          </button>
        ))}
      </section>
    </div>
  );
}
