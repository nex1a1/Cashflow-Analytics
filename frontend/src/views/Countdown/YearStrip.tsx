import { memo, useMemo, useState } from 'react';
import { THAI_MONTHS_SHORT } from '@/utils/formatters';
import { addMonthsClamped, daysBetween, occurrencesWithin, type CountdownEvent } from '@/utils/countdown';
import { formatLongDate } from './countdownFormat';

/** what the hovered date holds: every event landing that day, so two on the 25th read together */
function StripTooltip({ date, days, marks }: { date: string; days: number; marks: Mark[] }) {
  const x = days / HORIZON;
  // keep the card inside the panel near either end
  const align = x < 0.12 ? 'left-0' : x > 0.88 ? 'right-0' : 'left-1/2 -translate-x-1/2';
  return (
    <span className="pointer-events-none absolute bottom-full mb-2 z-20" style={{ left: `${x * 100}%` }}>
      <span role="tooltip"
        className={`absolute bottom-0 ${align} w-max max-w-[280px] px-3 py-2 bg-surface-elevated border border-line-strong shadow-[0_8px_24px_rgb(0_0_0/calc(0.6*var(--shadow-k)))]`}>
        <span className="flex items-baseline gap-2 text-[11px] whitespace-nowrap">
          <span className="font-bold text-ink-display tabular-nums">{formatLongDate(date)}</span>
          <span className={days === 0 ? 'font-bold text-accent-ink' : 'text-ink-body'}>
            {days === 0 ? 'วันนี้' : <>อีก <span className="font-mono tabular-nums">{days}</span> วัน</>}
          </span>
        </span>
        <span className="mt-1.5 flex flex-col gap-1">
          {marks.map(m => (
            <span key={m.event.id} className="flex items-center gap-2 text-xs font-bold text-ink-soft">
              <span aria-hidden className={`shrink-0 w-2 h-2 rounded-full ${m.event.color ? '' : 'bg-ink-body'}`}
                style={{ backgroundColor: m.event.color ?? undefined }} />
              <span className="overflow-x-clip text-ellipsis whitespace-nowrap">{m.event.title}</span>
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

const HORIZON = 365;
const LANE_H = 16;
const MAX_LANES = 5;
/** two landings closer than this share a lane only if they don't touch */
const MIN_GAP_DAYS = 6;

interface Mark { event: CountdownEvent; date: string; days: number; lane: number }

/**
 * The next 12 months as one track: every landing of every event is a dot, so renewals that bunch up
 * (insurance + car tax + domain in the same month) show before they arrive. Click a dot to edit its event.
 */
const YearStrip = memo(function YearStrip({ events, today, onEdit }: { events: CountdownEvent[]; today: string; onEdit: (e: CountdownEvent) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const { marks, lanes, months } = useMemo(() => {
    const all = events
      .flatMap(event => occurrencesWithin(event, today, HORIZON).map(date => ({ event, date, days: daysBetween(today, date) })))
      .sort((a, b) => a.days - b.days);
    const laneEnd: number[] = [];
    const placed: Mark[] = all.map(m => {
      let lane = laneEnd.findIndex(end => m.days - end >= MIN_GAP_DAYS);
      if (lane === -1) lane = laneEnd.length < MAX_LANES ? laneEnd.length : MAX_LANES - 1;
      laneEnd[lane] = m.days;
      return { ...m, lane };
    });
    const firstOfMonth = `${today.slice(0, 7)}-01`;
    const starts = Array.from({ length: 12 }, (_, i) => addMonthsClamped(firstOfMonth, i + 1))
      .map(d => ({ date: d, x: daysBetween(today, d) / HORIZON }))
      .filter(m => m.x < 1);
    return { marks: placed, lanes: Math.max(1, laneEnd.length), months: starts };
  }, [events, today]);

  return (
    <section className="m-reveal bg-surface border border-line px-5 pt-4 pb-3" aria-label="12 เดือนข้างหน้า">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-xs font-black text-ink-display">12 เดือนข้างหน้า</h2>
        <span className="text-[11px] text-ink-muted">
          {marks.length === 0 ? 'ยังไม่มีวันไหนถึงภายในปีนี้' : <><span className="font-mono tabular-nums text-ink-body">{marks.length}</span> ครั้งที่จะถึง</>}
        </span>
      </div>

      <div className="relative mx-1.5">
        {/* dots */}
        <div className="relative" style={{ height: lanes * LANE_H + 6 }} onMouseLeave={() => setHover(null)}>
          {hover && (() => {
            const same = marks.filter(m => m.date === hover);
            return same.length > 0 && <StripTooltip date={hover} days={same[0].days} marks={same} />;
          })()}
          {marks.map(m => {
            const label = `${m.event.title} · ${formatLongDate(m.date)} · ${m.days === 0 ? 'วันนี้' : `อีก ${m.days} วัน`}`;
            return (
              <button
                key={`${m.event.id}-${m.date}`}
                type="button"
                onClick={() => onEdit(m.event)}
                onMouseEnter={() => setHover(m.date)}
                onFocus={() => setHover(m.date)}
                onBlur={() => setHover(null)}
                aria-label={label}
                className={`absolute -translate-x-1/2 w-2.5 h-2.5 rounded-full ring-2 ring-surface hover:scale-150 focus-visible:scale-150 transition-[scale] ${hover === m.date ? 'scale-150' : ''} ${m.event.color ? '' : 'bg-ink-body'}`}
                style={{ left: `${(m.days / HORIZON) * 100}%`, top: m.lane * LANE_H + 3, backgroundColor: m.event.color ?? undefined }}
              />
            );
          })}
        </div>

        {/* axis: today + month starts */}
        <div className="relative h-5 border-t border-line">
          <span aria-hidden className="absolute left-0 -top-px h-2 w-0.5 bg-accent" />
          <span className="absolute left-0 top-1.5 text-[11px] font-bold text-accent-ink">วันนี้</span>
          {months.map(m => {
            const month = Number(m.date.slice(5, 7));
            return (
              <span key={m.date} className="absolute top-0 -translate-x-px" style={{ left: `${m.x * 100}%` }}>
                <span aria-hidden className="block h-1.5 w-px bg-line-strong" />
                {/* the first label would sit on top of วันนี้ when the month starts within days */}
                {m.x > 0.06 && (
                  <span className={`absolute top-1.5 left-1 whitespace-nowrap text-[11px] ${month === 1 ? 'font-bold text-ink-body' : 'text-ink-muted'}`}>
                    {THAI_MONTHS_SHORT[month - 1]}{month === 1 && <span className="font-mono tabular-nums"> {m.date.slice(2, 4)}</span>}
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
});

export default YearStrip;
