import React from 'react';
import { formatBaht } from '../../../utils/formatters';
import { readable } from '@/constants/theme';
import type { DayTypeSpend } from '../utils/dayTypeSpend';

export interface PeriodSummaryBlockProps {
  monthExp: number;
  monthNet: number;
  /** net invested (buys − sells): inside the leftover, not an expense */
  monthSav: number;
  /** the part of the totals dated after today */
  planned: { exp: number; inc: number };
  /** hidden legend rows: every figure here leaves them out */
  hiddenCount: number;
  /** per day type, days so far only */
  spendByDayType: DayTypeSpend[];
  overallSpend: { days: number; avg: number };
  /** rows still loading: amounts are placeholders, not ฿0 */
  rowsPending?: boolean;
}

/**
 * Sits under the category list: the period's expense and leftover (the leftover can go negative, which the
 * SAVE section can't show), then the average spend per day on each of the user's day types.
 */
const PeriodSummaryBlock = React.memo(function PeriodSummaryBlock({
  monthExp, monthNet, monthSav, planned, hiddenCount, spendByDayType, overallSpend, rowsPending = false,
}: PeriodSummaryBlockProps): React.ReactElement {
  const amount = (value: React.ReactNode, cls = 'text-ink-display') => rowsPending
    ? <span className="h-3.5 w-20 bg-surface-elevated animate-pulse" aria-hidden="true" />
    // keyed by the figure: a changed amount (a category hidden, rows arriving) fades in again
    : <span key={String(value)} data-amount className={`m-fade-in shrink-0 text-[12px] font-black tabular-nums tracking-tight ${cls}`}>{value}</span>;

  return (
    <div className="shrink-0 bg-surface rounded-none border border-line select-none divide-y divide-line">
      {hiddenCount > 0 && (
        <p data-summary="hidden" className="px-4 py-1.5 text-[11px] font-bold text-warn">ยอดนี้ไม่รวม {hiddenCount} หมวดที่ซ่อน</p>
      )}
      <div className="px-4 py-2.5 flex flex-col gap-1">
        <div data-summary="expense" className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold text-ink-body">รายจ่ายรวม</span>
          {amount(formatBaht(monthExp), 'text-expense')}
        </div>
        {!rowsPending && planned.exp > 0 && (
          <p data-summary="expense-plan" className="text-right text-[11px] tabular-nums text-ink-muted" title="แผน = รายการที่ลงล่วงหน้า ยังไม่ถึงวันที่ แต่นับในยอดนี้แล้ว">
            จ่ายแล้ว {formatBaht(monthExp - planned.exp)} · แผน {formatBaht(planned.exp)}
          </p>
        )}
        <div data-summary="net" className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold text-ink-body">คงเหลือ</span>
          {amount(formatBaht(monthNet), monthNet >= 0 ? 'text-income' : 'text-danger')}
        </div>
        {!rowsPending && (planned.exp > 0 || planned.inc > 0) && (
          <p data-summary="net-now" className="text-right text-[11px] tabular-nums text-ink-muted" title="รายรับ − รายจ่ายของช่วงนี้ เฉพาะวันที่ผ่านมาแล้วรวมวันนี้">
            ถึงวันนี้ {formatBaht(monthNet - planned.inc + planned.exp)}
          </p>
        )}
        {!rowsPending && monthSav !== 0 && (
          <div data-summary="invested" className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-ink-muted">ในนี้ลงทุน/ออม</span>
            {amount(formatBaht(monthSav), 'text-ink-soft font-semibold')}
          </div>
        )}
      </div>

      {overallSpend.days > 0 && (
        <div className="px-4 py-2.5 flex flex-col gap-1">
          <div data-summary="avg" className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-black text-ink-display">
              ใช้เฉลี่ยต่อวัน <span className="text-[11px] font-normal text-ink-muted">({overallSpend.days} วันที่ผ่านมา)</span>
            </span>
            {amount(formatBaht(overallSpend.avg))}
          </div>
          <ul className="flex flex-col">
            {spendByDayType.map(dt => (
              <li key={dt.id} data-day-type={dt.id} className="flex items-center gap-2 py-[3px]">
                <i aria-hidden="true" className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dt.color || undefined }} />
                <span className="flex-1 min-w-0 truncate text-[12px] font-semibold" style={{ color: readable(dt.color) }}>
                  {dt.label} <span className="text-[11px] font-normal text-ink-muted tabular-nums">({dt.days})</span>
                </span>
                {amount(formatBaht(dt.avg), 'text-ink-display font-semibold')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
});

export default PeriodSummaryBlock;
