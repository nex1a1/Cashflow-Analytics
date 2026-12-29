import { memo } from 'react';
import { TrendingDown, Briefcase, Palmtree, CalendarOff, Coins } from 'lucide-react';
import { formatBaht, formatBahtShort, formatThaiDayMonth, THAI_DAY_CONFIG } from '@/utils/formatters';
import { parseDateStrToObj } from '@/utils/dateHelpers';
import { SMALL_SPEND_MAX, type HabitPulse } from '@/utils/analytics';
import { Shimmer } from '../helpers';
import { StrategicCardShell } from './StrategicCardShell';

interface DailyExpenseCardProps {
  /** All expense per day, rent included. */
  dailyAvg: number;
  /** Expense per day without the rent group: the headline. */
  livingDailyAvg: number;
  /** Rent-free like the headline. */
  dailyWorkdayAvg: number;
  dailyHolidayAvg: number;
  /** The period has rent rows, so the rent-inclusive figure differs and gets its own line. */
  hasRent: boolean;
  elapsedDays: number;
  /** The period has not started: the average is over planned rows. */
  notStarted?: boolean;
  /** No-spend days and small spends; left out when no day of the period has passed. */
  habitPulse?: HabitPulse;
  showSkeleton?: boolean;
}

/** The two habits of the days so far: days with nothing spent (or the cheapest day), and what the small purchases add up to. */
const HabitRows = ({ pulse }: { pulse: HabitPulse }) => {
  const smallPct = pulse.habitTotal > 0 ? Math.round((pulse.smallAmount / pulse.habitTotal) * 100) : 0;
  const lowest = pulse.noSpendDays === 0 ? pulse.lowestDay : null;
  return (
    <div className="flex flex-col gap-2 text-[11px] text-ink-muted leading-tight tabular-nums" aria-label="นิสัยการใช้เงินรายวัน">
      <div className="flex items-center gap-1.5" title="ไม่นับบิล (ค่าที่พัก บริการรายเดือน) และการลงทุน">
        <CalendarOff size={13} className="shrink-0" />
        {lowest ? (
          <>
            <span>วันที่ใช้น้อยสุด <span className="text-ink-soft font-semibold">{formatBaht(lowest.amount)}</span></span>
            <span className="ml-auto text-right">{THAI_DAY_CONFIG[parseDateStrToObj(lowest.date).getDay()].label} {formatThaiDayMonth(lowest.date)}</span>
          </>
        ) : (
          <>
            <span>วันไม่ใช้เงิน <span className="text-ink-soft font-semibold">{pulse.noSpendDays} วัน</span></span>
            <span className="ml-auto text-right">ติดกันนานสุด {pulse.longestNoSpendRun} วัน</span>
          </>
        )}
      </div>
      <div className="flex items-center gap-1.5" title={`รวมรายการรายจ่ายรายวันที่ไม่เกิน ${formatBahtShort(SMALL_SPEND_MAX)} ต่อรายการ ไม่นับบิล`}>
        <Coins size={13} className="shrink-0" />
        <span>ยอดเล็ก ≤{formatBahtShort(SMALL_SPEND_MAX)} <span className="text-ink-soft font-semibold">{formatBaht(pulse.smallAmount)}</span></span>
        <span className="ml-auto text-right">{pulse.smallCount} รายการ · {smallPct}%</span>
      </div>
    </div>
  );
};

/**
 * How spending moves through the week. Rent is a fixed lump that says nothing about the days,
 * so the headline and the work / day-off split leave it out; the rent-inclusive figure stays as a quiet line.
 * Below it, the habits behind the average. The total and the income side live in Vitals.
 */
export const StrategicDailyExpenseCard = memo(({
  dailyAvg,
  livingDailyAvg,
  dailyWorkdayAvg,
  dailyHolidayAvg,
  hasRent,
  elapsedDays,
  notStarted = false,
  habitPulse,
  showSkeleton
}: DailyExpenseCardProps) => {
  const diff = dailyHolidayAvg - dailyWorkdayAvg;
  const heavier = Math.abs(diff) < 0.005 ? null : diff > 0 ? 'วันหยุด' : 'วันทำงาน';

  // rent is in the period but dated after today: the two averages are the same figure, so say why instead of repeating it
  const rentAhead = hasRent && Math.abs(dailyAvg - livingDailyAvg) < 0.005;

  return (
    <StrategicCardShell
      icon={TrendingDown}
      label="รายจ่ายเฉลี่ย/วัน"
      thresholdRow={!showSkeleton && (
        <div className="flex flex-col gap-1.5 text-[11px] text-ink-muted leading-none">
          <div className="flex items-center justify-between">
            <span>{heavier ? `${heavier}จ่ายมากกว่า` : 'สองแบบใกล้กัน'}</span>
            {heavier && <span className="text-ink-soft font-semibold tabular-nums">{formatBaht(Math.abs(diff))}/วัน</span>}
          </div>
          {hasRent && (
            <div className="flex items-center justify-between">
              {rentAhead ? <span>ค่าที่พักยังไม่ถึงกำหนดจ่าย</span> : (
                <>
                  <span>รวมค่าที่พักแล้ว</span>
                  <span className="tabular-nums">{formatBaht(dailyAvg)}/วัน</span>
                </>
              )}
            </div>
          )}
        </div>
      )}
    >
      {showSkeleton ? (
        <Shimmer className="h-8 w-28 my-1" />
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl xl:text-3xl font-black tabular-nums tracking-tight leading-none text-ink-display">
              {formatBaht(hasRent ? livingDailyAvg : dailyAvg)}
            </div>
            <div className="text-[11px] text-ink-muted tabular-nums text-right">
              {notStarted ? 'แผนเฉลี่ย' : 'เฉลี่ยจาก'} {elapsedDays} วัน{hasRent && <><br />ไม่รวมค่าที่พัก</>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px bg-line">
            <div className="bg-canvas py-1 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Briefcase size={13} className="shrink-0" /> ทำงาน
              <span className="ml-auto pr-2 text-ink-soft font-semibold tabular-nums">{formatBaht(dailyWorkdayAvg)}</span>
            </div>
            <div className="bg-canvas py-1 pl-2 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Palmtree size={13} className="shrink-0" /> หยุด
              <span className="ml-auto text-ink-soft font-semibold tabular-nums">{formatBaht(dailyHolidayAvg)}</span>
            </div>
          </div>
          {habitPulse && habitPulse.pastDays > 0 && <HabitRows pulse={habitPulse} />}
        </div>
      )}
    </StrategicCardShell>
  );
});

StrategicDailyExpenseCard.displayName = 'StrategicDailyExpenseCard';
