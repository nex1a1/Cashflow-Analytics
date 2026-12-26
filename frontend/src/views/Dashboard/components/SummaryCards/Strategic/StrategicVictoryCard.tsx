import React, { memo } from 'react';
import { Award, ArrowDownToLine, CalendarOff, Coins, PiggyBank, TrendingDown } from 'lucide-react';
import { formatBaht, formatBahtShort, formatThaiDayMonth, THAI_DAY_CONFIG } from '@/utils/formatters';
import { parseDateStrToObj } from '@/utils/dateHelpers';
import { SMALL_SPEND_MAX, type HabitPulse } from '@/utils/analyticsAggregation';
import { Shimmer } from '../helpers';

interface VictoryCardProps {
  dailyLeft: number;
  elapsedDays: number;
  periodDays: number;
  /** The whole period is still to come. */
  notStarted?: boolean;
  dailyIncome: number;
  dailySavings: number;
  habitPulse?: HabitPulse;
  showSkeleton?: boolean;
}

const Term = ({ icon, label, value, cls, children, title }: { icon: React.ReactNode; label: string; value: string; cls: string; children?: React.ReactNode; title?: string }) => (
  <div className="bg-canvas p-3 flex flex-col justify-center text-left min-w-0" title={title}>
    <span className="text-[11px] font-medium text-ink-muted flex items-center gap-1.5 leading-tight">{icon}{label}</span>
    <span className={`text-[15px] font-bold tabular-nums leading-tight mt-1 ${cls}`}>{value}</span>
    {children && <div className="mt-1.5 text-[11px] text-ink-muted leading-snug tabular-nums overflow-x-clip whitespace-nowrap">{children}</div>}
  </div>
);

/**
 * The bottom line per day: income (spread over the whole period) minus NEED and WANT, investing kept inside it.
 * Beside it, two habits the cards above don't show: days with no spending at all, and how much the small
 * purchases (≤ ฿100 each) add up to. Both count habit spend only (not bills) on the days up to today.
 */
export const StrategicVictoryCard = memo(({
  dailyLeft,
  elapsedDays,
  periodDays,
  notStarted = false,
  dailyIncome,
  dailySavings,
  habitPulse,
  showSkeleton
}: VictoryCardProps) => {
  const isPositive = dailyLeft >= 0;
  const hasPast = Boolean(habitPulse && habitPulse.pastDays > 0);
  const smallPct = habitPulse && habitPulse.habitTotal > 0 ? Math.round((habitPulse.smallAmount / habitPulse.habitTotal) * 100) : 0;

  return (
    <div className="relative flex flex-col md:flex-row items-stretch bg-surface border-t border-line shrink-0">
      {!isPositive && <span aria-hidden="true" data-edge className="absolute inset-x-0 top-0 h-0.5 bg-danger" />}
      <div className="flex flex-col justify-center gap-1.5 p-4 md:min-w-[260px] md:border-r border-line">
        <div className="flex items-center gap-2">
          <Award size={15} className={`shrink-0 ${isPositive ? 'text-income' : 'text-danger'}`} />
          <span className="text-[11px] font-semibold text-ink-muted">เงินเหลือเฉลี่ยต่อวัน</span>
        </div>

        {showSkeleton ? (
          <Shimmer className="h-10 w-40 my-1" />
        ) : (
          <div className={`text-3xl xl:text-4xl font-black tabular-nums tracking-tight leading-none ${isPositive ? 'text-income' : 'text-danger'}`}>
            {formatBaht(dailyLeft)}
          </div>
        )}

        {!showSkeleton && (
          <div className="text-[11px] text-ink-muted leading-tight">
            {isPositive ? 'เหลือสุทธิ/วัน' : 'ติดลบสุทธิ/วัน'}
            <span className="block mt-0.5">รอบ {periodDays} วัน · {notStarted ? 'ยังไม่เริ่ม ตัวเลขจากแผน' : `ผ่านไป ${elapsedDays} วัน`}</span>
            <span className="flex items-center gap-1 mt-1">
              <ArrowDownToLine size={12} className="shrink-0 text-income" /> รับ <span className="tabular-nums text-income">{formatBaht(dailyIncome)}</span>/วัน
            </span>
            {dailySavings > 0 && (
              <span className="flex items-center gap-1 mt-1 text-savings">
                <PiggyBank size={12} className="shrink-0" /> ในนั้นลงทุน {formatBaht(dailySavings)}/วัน
              </span>
            )}
          </div>
        )}
      </div>

      {!showSkeleton && (
        <div className="flex-1 grid grid-cols-2 gap-px bg-line" aria-label="นิสัยการใช้เงินรายวัน">
          {hasPast && habitPulse!.noSpendDays === 0 && habitPulse!.lowestDay ? (
            <Term
              icon={<TrendingDown size={13} className="shrink-0" />}
              label="วันที่ใช้น้อยสุด"
              value={formatBaht(habitPulse!.lowestDay.amount)}
              cls="text-ink-display"
              title="ยังไม่มีวันไม่ใช้เงินในรอบนี้ จึงแสดงวันที่รายจ่ายรายวันน้อยที่สุดแทน ไม่นับบิลและการลงทุน"
            >
              {THAI_DAY_CONFIG[parseDateStrToObj(habitPulse!.lowestDay.date).getDay()].label} {formatThaiDayMonth(habitPulse!.lowestDay.date)} · ยังไม่มีวันไม่ใช้เงิน
            </Term>
          ) : (
            <Term
              icon={<CalendarOff size={13} className="shrink-0" />}
              label="วันไม่ใช้เงิน"
              value={hasPast ? `${habitPulse!.noSpendDays} วัน` : '—'}
              cls="text-ink-display"
              title="วันที่ไม่มีรายจ่ายรายวันเลย ไม่นับบิล (ค่าที่พัก บริการรายเดือน) และการลงทุน"
            >
              {hasPast && <>จาก {habitPulse!.pastDays} วัน · ติดกันนานสุด {habitPulse!.longestNoSpendRun} วัน</>}
            </Term>
          )}
          <Term
            icon={<Coins size={13} className="shrink-0" />}
            label={`ยอดเล็กสะสม (≤${formatBahtShort(SMALL_SPEND_MAX)})`}
            value={hasPast ? formatBaht(habitPulse!.smallAmount) : '—'}
            cls="text-ink-display"
            title="รวมรายการรายจ่ายรายวันที่ไม่เกิน ฿100 ต่อรายการ ไม่นับบิล"
          >
            {hasPast && <>{habitPulse!.smallCount} รายการ · {smallPct}% ของรายจ่ายรายวัน</>}
          </Term>
        </div>
      )}
    </div>
  );
});

StrategicVictoryCard.displayName = 'StrategicVictoryCard';
