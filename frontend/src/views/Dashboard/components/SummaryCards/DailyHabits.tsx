import { memo, type ReactNode } from 'react';
import { Footprints } from 'lucide-react';
import { PanelTitle } from '@/components/shared/panelParts';
import { formatBaht, formatBahtShort, formatThaiDayMonth, THAI_DAY_CONFIG } from '@/utils/formatters';
import { parseDateStrToObj } from '@/utils/dateHelpers';
import { SMALL_SPEND_MAX } from '@/utils/analytics';
import { Shimmer } from './helpers';
import type { SummaryAnalytics } from './types';

const whole = (baht: number) => formatBahtShort(Math.round(baht));

/** Work days against days off, as two bars on one scale. */
const DayPair = ({ label, avg, work, off, title }: { label: string; avg: number; work: number; off: number; title?: string }) => {
  const max = Math.max(work, off, 1);
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={label}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-ink-body">{label}</span>
        <span className="tabular-nums" title={title}><span className="text-lg font-black leading-tight text-ink-display">{formatBaht(avg)}</span><span className="text-[11px] text-ink-muted">/วัน</span></span>
      </div>
      {([['วันทำงาน', work], ['วันหยุด', off]] as const).map(([name, value]) => (
        <div key={name} className="grid grid-cols-[56px_minmax(0,1fr)_64px] items-center gap-2 text-[11px] text-ink-muted">
          <span>{name}</span>
          <span aria-hidden="true" className="h-2 bg-surface-elevated/50">
            <span className={`m-bar block h-full origin-left ${value === max ? 'bg-ink-soft' : 'bg-ink-muted'}`} style={{ scale: `${value / max} 1` }} />
          </span>
          <span className="text-right font-semibold text-ink-soft tabular-nums">{whole(value)}</span>
        </div>
      ))}
    </div>
  );
};

const Fact = ({ label, value, note, title }: { label: string; value: ReactNode; note?: ReactNode; title?: string }) => (
  <div className="flex items-baseline justify-between gap-2 py-1.5" title={title}>
    <dt className="text-xs text-ink-body whitespace-nowrap">{label}</dt>
    <dd className="text-right tabular-nums whitespace-nowrap">{note && <span className="mr-2 text-[11px] text-ink-muted">{note}</span>}<span className="text-[13px] font-semibold text-ink-display">{value}</span></dd>
  </div>
);

/** What an ordinary day costs, beside the daily chart. Rent is a lump that says nothing about the days, so the averages leave it out. */
export const DailyHabits = memo(({ analytics: a, showSkeleton }: { analytics: SummaryAnalytics; showSkeleton?: boolean }) => {
  const days = Math.max(1, a.elapsedDays ?? a.datesInPeriod?.length ?? 1);
  const hasRent = a.rentTotal > 0;
  const pulse = a.habitPulse && a.habitPulse.pastDays > 0 ? a.habitPulse : undefined;
  const lowest = pulse && pulse.noSpendDays === 0 ? pulse.lowestDay : null;
  // Rent in the period but not due yet: both averages are the same figure, so say why instead of repeating it.
  const rentAhead = hasRent && Math.abs(a.dailyAvg - a.livingDailyAvg) < 0.005;

  return (
    <section aria-label="Daily Spending Stats" className="w-[336px] shrink-0 flex flex-col border border-line bg-canvas">
      <div className="px-4 py-1 min-h-[42px] flex items-center justify-between gap-2 border-b border-line bg-surface/80">
        <div className="flex items-center gap-2"><PanelTitle icon={Footprints} title="Daily Spending Stats" /></div>
        <span className="text-[11px] text-ink-muted tabular-nums">{a.notStarted ? 'แผนเฉลี่ย' : 'เฉลี่ยจาก'} {days} วัน</span>
      </div>
      {showSkeleton ? <Shimmer className="flex-1 min-h-[220px] m-3" /> : (
        <div className="flex-1 flex flex-col justify-between gap-4 p-4">
          <DayPair label={hasRent ? 'ทุกอย่าง ไม่รวมที่พัก' : 'ทุกอย่าง'} avg={hasRent ? a.livingDailyAvg : a.dailyAvg} work={a.dailyWorkdayAvg} off={a.dailyHolidayAvg} />
          <DayPair
            label="เฉพาะอาหาร" avg={a.foodDailyAvg} work={a.foodWorkdayAvg} off={a.foodHolidayAvg}
            title={a.foodAhead ? `ไม่นับที่ลงล่วงหน้า ${formatBaht(a.foodAhead)}` : undefined}
          />
          <dl className="pt-2 border-t border-line">
            {pulse && (lowest
              ? <Fact label="วันที่ใช้น้อยสุด" value={formatBaht(lowest.amount)} note={`${THAI_DAY_CONFIG[parseDateStrToObj(lowest.date).getDay()].label} ${formatThaiDayMonth(lowest.date)}`} />
              : <Fact label="วันไม่ใช้เงิน" value={`${pulse.noSpendDays} วัน`} note={`ติดกันนานสุด ${pulse.longestNoSpendRun} วัน`} title="ไม่นับบิล (ค่าที่พัก บริการรายเดือน) และการลงทุน" />)}
            {pulse && (
              <Fact
                label={`ยอดเล็ก ≤ ${formatBahtShort(SMALL_SPEND_MAX)}`} value={formatBaht(pulse.smallAmount)}
                note={`${pulse.smallCount} รายการ · ${pulse.habitTotal > 0 ? Math.round((pulse.smallAmount / pulse.habitTotal) * 100) : 0}%`}
                title="% ของรายจ่ายรายวัน ไม่นับบิล (ค่าที่พัก บริการรายเดือน) และการลงทุน"
              />
            )}
            {a.maxFoodDayAmount > 0 && <Fact label="ค่าอาหารวันที่แพงสุด" value={formatBaht(a.maxFoodDayAmount)} />}
            {hasRent && <Fact label="รวมค่าที่พัก" value={rentAhead ? 'ยังไม่ถึงกำหนดจ่าย' : `${formatBaht(a.dailyAvg)}/วัน`} />}
          </dl>
        </div>
      )}
    </section>
  );
});

DailyHabits.displayName = 'DailyHabits';
