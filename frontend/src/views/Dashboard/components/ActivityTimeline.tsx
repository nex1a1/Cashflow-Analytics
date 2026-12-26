import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, CalendarDays, Flame } from 'lucide-react';
import { useDashboardContext } from '../context/DashboardContext';
import useToday from '@/hooks/useToday';
import { DayType } from '@/types';
import { THAI_MONTHS_SHORT, formatBaht, formatMoney } from '@/utils/formatters';
import { buildDateSequence, parseDateStrToObj } from '@/utils/dateHelpers';
import { resolveDefaultDayTypeId } from '@/views/Calendar/utils/calendarPeriodHelpers';
import { transactionService } from '@/services/api';
import { latestOnly } from '@/utils/latestOnly';
import { isSingleUnitPeriod } from '@/utils/payCycle';
import { calculateGlobalMaxThreshold } from '@/utils/analyticsAggregation';

import { tc, readable } from '@/constants/theme';
import { PanelTitle } from './panelParts';

// ─── TYPES & INTERFACES ──────────────────────────────────────────
export type TimelineViewMode = 'dayType' | 'heatmap';

export interface TimelineTooltipState {
  active: boolean;
  x: number;
  y: number;
  dateDisplay: string;
  dayType: DayType | null;
  amount: number;
  hasSpend: boolean;
}

// ─── CONSTANTS ───────────────────────────────────────────────────
const THAI_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'] as const;
/** Months the strip shows before the selected period's last month, and after it (the month ahead, so the future shows;
 *  only for a single month or cycle, a quarter / half / year ends where it ends). */
export const MONTHS_BEFORE = 11;
export const MONTHS_AFTER = 1;
// Week columns a month label needs before the next one (14px cell + 2px gap each)
const MONTH_LABEL_MIN_WEEKS = 3;
const CELL = 'w-3.5 h-3.5';

// Spend-intensity ramp: surface → expense in 5 equal steps (level 1 = barely any spend).
const mixHex = (a: string, b: string, t: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
export const HEATMAP_SHADES = [
  tc('line'),
  ...[0.2, 0.4, 0.6, 0.8].map((t) => mixHex(tc('surface'), tc('expense'), t)),
  tc('expense'),
];

export const getExpenseLevel = (amount: number, maxThreshold: number): number => {
  if (!amount || amount <= 0) return 0;
  const ratio = amount / maxThreshold;
  if (ratio <= 1 / 6) return 1;
  if (ratio <= 2 / 6) return 2;
  if (ratio <= 3 / 6) return 3;
  if (ratio <= 4 / 6) return 4;
  if (ratio <= 5 / 6) return 5;
  return 6;
};

export const getHeatmapColor = (level: number): string => {
  if (level === 0) return tc('canvas');
  return HEATMAP_SHADES[level - 1] || HEATMAP_SHADES[0];
};

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * First and last day the strip draws. A single month or cycle (`withNextMonth`) gets MONTHS_BEFORE months of context
 * before it, never reaching back past the month of `firstRecorded` (the user's first marked day), plus the month after
 * it. A longer period (quarter / half / year / "all") is drawn as exactly its own days.
 */
export const stripRange = (
  firstDay: string, lastDay: string, withNextMonth: boolean, firstRecorded?: string,
): { start: string; end: string } => {
  // a quarter / half / year / "all" is drawn as itself (already trimmed to the months that have rows)
  if (!withNextMonth) return { start: firstDay, end: lastDay };
  const [y, m] = lastDay.split('-').map(Number);
  let from = isoOf(new Date(y, m - 1 - MONTHS_BEFORE, 1));
  const recordedFrom = firstRecorded ? `${firstRecorded.slice(0, 7)}-01` : '';
  if (recordedFrom > from) from = recordedFrom;
  return {
    start: firstDay < from ? firstDay : from,
    end: isoOf(new Date(y, m + MONTHS_AFTER, 0)),
  };
};

/** The strip's weeks: Sunday-first columns from the week holding `startDay` to `endDay`; days after `endDay` stay null. */
export const buildStripWeeks = (startDay: string, endDay: string): { days: (string | null)[]; monthLabel: string | null }[] => {
  const end = parseDateStrToObj(endDay);
  const start = parseDateStrToObj(startDay);
  start.setDate(start.getDate() - start.getDay());
  const dates = buildDateSequence(start, end);
  const weeks: { days: (string | null)[]; monthLabel: string | null }[] = [];
  for (let i = 0; i < dates.length; i += 7) {
    const days: (string | null)[] = dates.slice(i, i + 7);
    while (days.length < 7) days.push(null);
    // label the week a month starts in (and the very first week)
    const first = days.find((d) => d && (d.endsWith('-01') || i === 0)) ?? null;
    let monthLabel: string | null = null;
    if (first) {
      monthLabel = `${THAI_MONTHS_SHORT[Number(first.slice(5, 7)) - 1]} ${first.slice(2, 4)}`;
      // a label is ~3 columns wide: drop the earlier (stub-month) label if this one would overlap it
      for (let w = weeks.length - 1; w >= 0 && weeks.length - w < MONTH_LABEL_MIN_WEEKS; w--) weeks[w].monthLabel = null;
    }
    weeks.push({ days, monthLabel });
  }
  return weeks;
};

/** A strip longer than the panel (e.g. "all") scrolls sideways and opens at its latest end; a no-op when it fits. */
const scrollToLatest = (el: HTMLDivElement | null) => {
  if (el) el.scrollLeft = el.scrollWidth;
};

const displayDate = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-');
  return `${THAI_DAYS[parseDateStrToObj(dateStr).getDay()]} ${+d} ${THAI_MONTHS_SHORT[+m - 1]} ${y.slice(2)}`;
};

// ─── SUB-COMPONENT: TimelineModeToggle ─────────────────────────
const MODE_BUTTONS: Array<{ id: TimelineViewMode; label: string; icon: React.ComponentType<{ className?: string }>; color: string }> = [
  { id: 'dayType', label: 'ประเภทวัน', icon: CalendarDays, color: 'text-accent-ink' },
  { id: 'heatmap', label: 'ระดับการจ่าย', icon: Flame, color: 'text-orange-400' },
];

const TimelineModeToggle = ({ viewMode, setViewMode }: { viewMode: TimelineViewMode; setViewMode: (mode: TimelineViewMode) => void }) => (
  <div className="relative grid grid-cols-[1fr_1fr] p-0.5 shrink-0 rounded-none border bg-surface border-line-strong">
    <span aria-hidden className="m-slide absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/2)] bg-surface-elevated/60"
      style={{ translate: viewMode === 'heatmap' ? '100% 0' : '0 0' }} />
    {MODE_BUTTONS.map((btn) => {
      const Icon = btn.icon;
      const isActive = viewMode === btn.id;
      return (
        <button
          key={btn.id}
          type="button"
          aria-pressed={isActive}
          onClick={() => setViewMode(btn.id)}
          className={`relative z-10 flex items-center justify-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-none transition-colors duration-200 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-accent-ink ${
            isActive ? btn.color : 'text-ink-muted hover:text-ink-display'
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          <span>{btn.label}</span>
        </button>
      );
    })}
  </div>
);

// ─── SUB-COMPONENT: legends (one line, in the header) ──────────
const TimelineDayTypeLegend = ({ dayTypeConfig, dayTypeCounts }: { dayTypeConfig: DayType[]; dayTypeCounts: Record<string, number> }) => {
  const totalDays = Object.values(dayTypeCounts || {}).reduce((acc, count) => acc + (Number(count) || 0), 0);
  return (
    <div data-legend className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
      {dayTypeConfig
        .filter((dt) => (dayTypeCounts?.[dt.id] || 0) > 0)
        .map((dt) => {
          const count = dayTypeCounts[dt.id] || 0;
          const percentage = totalDays > 0 ? ((count / totalDays) * 100).toFixed(1) : '0.0';
          return (
            <span key={dt.id} className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-body whitespace-nowrap">
              <span aria-hidden="true" className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: dt.color || tc('ink-muted') }} />
              {dt.label}
              <span className="text-ink-muted tabular-nums">{count} วัน · {percentage}%</span>
            </span>
          );
        })}
    </div>
  );
};

const TimelineHeatmapLegend = ({ globalMaxThreshold }: { globalMaxThreshold: number }) => (
  <div data-legend className="flex flex-wrap items-center gap-1.5 min-w-0 text-[11px] text-ink-muted">
    <span className="font-semibold">น้อย</span>
    {[0, 1, 2, 3, 4, 5, 6].map((level) => (
      <span
        key={level}
        data-swatch
        aria-hidden="true"
        className="w-2.5 h-2.5 shrink-0 border"
        style={{ backgroundColor: getHeatmapColor(level), borderColor: level === 0 ? tc('line-strong') : 'transparent' }}
      />
    ))}
    <span className="font-semibold">มาก</span>
    <span className="ml-1 tabular-nums" title="สเกลเต็มที่วันที่จ่ายมากกว่า 90% ของวันอื่น วันที่จ่ายหนักมากวันเดียวจึงไม่ทำให้วันอื่นจางหมด">· เต็มสเกล ≈ {formatBaht(globalMaxThreshold)}/วัน</span>
  </div>
);

// ─── SUB-COMPONENT: TimelineTooltip ────────────────────────────
const TimelineTooltip = ({ active, x, y, dateDisplay, amount, dayType, hasSpend, viewMode }: TimelineTooltipState & { viewMode: TimelineViewMode }) => {
  if (!active) return null;
  return createPortal(
    <div
      className="fixed pointer-events-none z-99999"
      style={{ left: x, top: Math.max(10, y - 6), transform: 'translate(-50%, -100%)' }}
    >
      <div className="flex flex-col items-center">
        <div className="flex flex-col items-center text-center rounded-none py-2 px-3 text-[11px] font-bold shadow-2xl border min-w-[120px] bg-surface border-line-strong text-ink-display">
          <div className="text-ink-muted font-medium text-[11px] mb-1">{dateDisplay}</div>
          {viewMode === 'dayType' ? (
            <div className="flex items-center justify-center gap-1.5" style={{ color: readable(dayType?.color || tc('gray-300')) }}>
              <div className="w-2 h-2 rounded-none shrink-0" style={{ backgroundColor: dayType?.color || tc('gray-300') }} />
              <span>{dayType?.label || 'ไม่มีข้อมูล'}</span>
            </div>
          ) : !hasSpend ? (
            <div className="text-ink-muted">ยังไม่มีข้อมูลยอด</div>
          ) : (
            <div className={`text-[13px] leading-none tabular-nums ${amount > 0 ? 'text-orange-400' : 'text-ink-muted'}`}>
              {amount > 0 ? formatBaht(amount) : 'ไม่มีรายจ่าย'}
            </div>
          )}
        </div>
        <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[6px] border-t-line-strong" />
      </div>
    </div>,
    document.body
  );
};

// ─── SUB-COMPONENT: TimelineDayCell ────────────────────────────
interface TimelineDayCellProps {
  dateStr: string;
  isToday: boolean;
  /** outside the selected period: drawn faint and left out of the tab order */
  inPeriod: boolean;
  /** the one day Tab stops at; arrow keys move from there */
  isTabStop: boolean;
  /** after today (rows there are only a plan): muted inside the period, so a period still to come stays visible */
  isFuture: boolean;
  /** this day's spend is known (always inside the period; outside it once the year's rows have loaded) */
  hasSpend: boolean;
  viewMode: TimelineViewMode;
  dayType?: DayType;
  amount: number;
  globalMaxThreshold: number;
  onHover: (e: React.MouseEvent | React.FocusEvent, dateStr: string) => void;
  onLeave: () => void;
}

const TimelineDayCell = React.memo<TimelineDayCellProps>(({
  dateStr, isToday, inPeriod, isTabStop, isFuture, hasSpend, viewMode, dayType, amount, globalMaxThreshold, onHover, onLeave,
}) => {
  const level = hasSpend ? getExpenseLevel(amount, globalMaxThreshold) : 0;
  const backgroundColor = viewMode === 'heatmap'
    ? (hasSpend ? getHeatmapColor(level) : tc('line'))
    : (dayType?.color || tc('line'));

  let detailsText = 'ยอดรายจ่าย: ไม่มีรายจ่าย';
  if (viewMode === 'dayType') detailsText = `ประเภทวัน: ${dayType?.label || 'ไม่มีข้อมูล'}`;
  else if (!hasSpend) detailsText = 'ยังไม่มีข้อมูลยอด';
  else if (amount > 0) detailsText = `ยอดรายจ่าย: ${formatMoney(amount)} บาท`;

  const handleEnter = useCallback((e: React.MouseEvent | React.FocusEvent) => onHover(e, dateStr), [onHover, dateStr]);

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      data-date={dateStr}
      data-in-period={inPeriod || undefined}
      aria-label={`${displayDate(dateStr)}, ${detailsText}`}
      // outside the period loses its hue too, so the period (even the part still to come) stands out by colour
      className={`${CELL} rounded-none cursor-pointer border transition-[background-color,border-color,opacity,filter] duration-300 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-accent-ink focus-visible:z-10 ${
        isToday ? 'ring-1 ring-accent-ink z-10' : 'hover:border-accent-ink hover:z-10'
      } ${!inPeriod ? 'opacity-30 grayscale hover:opacity-70 hover:grayscale-0' : isFuture ? 'opacity-70 hover:opacity-90' : ''}`}
      style={{ backgroundColor, borderColor: (viewMode === 'heatmap' && hasSpend && level === 0) ? tc('line') : 'transparent' }}
      onMouseEnter={handleEnter}
      onMouseLeave={onLeave}
      onFocus={handleEnter}
      onBlur={onLeave}
    />
  );
});

TimelineDayCell.displayName = 'TimelineDayCell';

// ─── MAIN COMPONENT: ActivityTimeline ──────────────────────────
/**
 * A GitHub-style strip of the user's own day types: for a single month or cycle, up to 11 months before it plus the month
 * after it; a longer period shows only its own days. The selected period is drawn
 * bright up to today and muted after it; days outside it are faint. Day types are loaded for every date; the spending mode fetches the strip's rows itself the
 * first time it is opened.
 */
export default function ActivityTimeline() {
  const { analytics, dayTypeConfig, dayTypes, showSkeleton, filterPeriod } = useDashboardContext();

  const [viewMode, setViewMode] = useState<TimelineViewMode>('dayType');
  const [tooltip, setTooltip] = useState<TimelineTooltipState>({ active: false, x: 0, y: 0, dateDisplay: '', dayType: null, amount: 0, hasSpend: true });

  const datesInPeriod = useMemo(() => analytics.datesInPeriod || [], [analytics.datesInPeriod]);
  const datesInPeriodSet = useMemo(() => new Set(datesInPeriod), [datesInPeriod]);
  const todayStr = useToday();

  const lastDay = datesInPeriod.length ? datesInPeriod[datesInPeriod.length - 1] : '';
  // first day the user marked in the calendar: the strip's padding stops at its month
  const firstRecorded = useMemo(() => {
    let min = '';
    for (const d in dayTypes) if (dayTypes[d] && (!min || d < min)) min = d;
    return min;
  }, [dayTypes]);
  const { start: stripStart, end: stripEnd } = lastDay
    ? stripRange(datesInPeriod[0], lastDay, isSingleUnitPeriod(filterPeriod), firstRecorded || undefined)
    : { start: '', end: '' };
  const weeks = useMemo(() => (stripStart ? buildStripWeeks(stripStart, stripEnd) : []), [stripStart, stripEnd]);

  // The dashboard loads rows for the period (plus a little before it), so the spending mode fetches the strip's
  // whole year itself, once it is opened. Best effort: until it arrives, or if it fails, only the period is coloured.
  const [yearSpend, setYearSpend] = useState<{ key: string; byDay: Record<string, number> } | null>(null);
  const beginFetch = useRef(latestOnly());
  const yearKey = `${stripStart}_${stripEnd}`;
  useEffect(() => {
    if (viewMode !== 'heatmap' || !stripStart || yearSpend?.key === yearKey) return;
    const isCurrent = beginFetch.current();
    transactionService.getAll(stripStart, stripEnd).then((rows) => {
      if (!isCurrent()) return;
      const byDay: Record<string, number> = {};
      for (const t of rows) {
        if (t.group_type === 'income' || t.group_type === 'savings') continue;
        byDay[t.date] = (byDay[t.date] || 0) + Number(t.amount);
      }
      setYearSpend({ key: yearKey, byDay });
    }).catch(() => { /* keep the period-only colours */ });
  }, [viewMode, stripStart, stripEnd, yearKey, yearSpend?.key]);

  const year = yearSpend?.key === yearKey ? yearSpend.byDay : null;
  const dailyExpenses = useMemo(
    () => year ?? (analytics.dailyAllMap || {}) as Record<string, number>,
    [year, analytics.dailyAllMap],
  );
  // one scale for the whole strip once the year is known, so a day reads the same in and out of the period
  const globalMaxThreshold = useMemo(
    () => (year ? calculateGlobalMaxThreshold(year) : (analytics.globalMaxThreshold as number)) || 100,
    [year, analytics.globalMaxThreshold],
  );
  const hasSpendOn = useCallback((dateStr: string) => year !== null || datesInPeriodSet.has(dateStr), [year, datesInPeriodSet]);

  const dayTypeMap = useMemo(() => new Map((dayTypeConfig || []).map(dt => [dt.id, dt])), [dayTypeConfig]);

  const getDayType = useCallback((dateStr: string): DayType => {
    const dow = parseDateStrToObj(dateStr).getDay();
    const configuredId = dayTypes[dateStr]?.id || dayTypes[dateStr];
    const id = configuredId || resolveDefaultDayTypeId(dayTypeConfig, dow === 0 || dow === 6);
    return dayTypeMap.get(id) || { id: 'unknown', name: 'unknown', label: 'ทั่วไป', color: tc('ink-muted'), order_index: 0 } as DayType;
  }, [dayTypeMap, dayTypes, dayTypeConfig]);

  const handleMouseEnter = useCallback((e: React.MouseEvent | React.FocusEvent, dateStr: string) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const clampedX = Math.max(70, Math.min(window.innerWidth - 70, rect.left + rect.width / 2));
    setTooltip({
      active: true, x: clampedX, y: rect.top, dateDisplay: displayDate(dateStr),
      dayType: getDayType(dateStr), amount: dailyExpenses[dateStr] || 0, hasSpend: hasSpendOn(dateStr),
    });
  }, [getDayType, dailyExpenses, hasSpendOn]);

  // Roving tabindex: a year is 365 cells, so Tab stops once (last focused day, else today, else the last day).
  const [rovingDate, setRovingDate] = useState('');
  const tabStop = [rovingDate, todayStr].find(d => datesInPeriodSet.has(d)) ?? lastDay;
  const handleStripKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const from = datesInPeriod.indexOf((e.target as HTMLElement).dataset.date ?? '');
    if (from < 0) return;
    const last = datesInPeriod.length - 1;
    // one column is one week
    const to = { ArrowUp: from - 1, ArrowDown: from + 1, ArrowLeft: from - 7, ArrowRight: from + 7, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = datesInPeriod[Math.max(0, Math.min(last, to))];
    e.currentTarget.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus();
  };

  const handleMouseLeave = useCallback(() => {
    setTooltip((prev) => ({ ...prev, active: false }));
  }, []);

  if (!showSkeleton && datesInPeriod.length === 0) return null;

  return (
    <section aria-label="ไทม์ไลน์กิจกรรม" className="rounded-none border shadow-xs bg-canvas border-line">
      <div className="px-4 py-1.5 border-b flex items-center gap-4 bg-surface/80 border-line">
        <div className="flex items-center gap-2 shrink-0">
          <PanelTitle icon={CalendarClock} title="ไทม์ไลน์กิจกรรม" />
          {stripStart && (
            <span className="text-[11px] text-ink-muted tabular-nums">
              {displayDate(stripStart).split(' ').slice(1).join(' ')} – {displayDate(stripEnd).split(' ').slice(1).join(' ')} · สว่าง = ช่วงที่เลือก · หม่น = ในช่วงแต่ยังไม่ถึง · จาง = นอกช่วง
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0 flex justify-end">
          {showSkeleton ? (
            <div className="h-4 w-64 animate-pulse bg-surface-elevated" />
          ) : viewMode === 'dayType' ? (
            <TimelineDayTypeLegend dayTypeConfig={dayTypeConfig} dayTypeCounts={analytics.dayTypeCounts} />
          ) : (
            <TimelineHeatmapLegend globalMaxThreshold={globalMaxThreshold} />
          )}
        </div>
        <TimelineModeToggle viewMode={viewMode} setViewMode={setViewMode} />
      </div>

      {showSkeleton ? (
        <div className="m-3 h-[130px] animate-pulse bg-surface-elevated" />
      ) : (
        <div
          key={yearKey} // a new range remounts it, so it opens at its latest end again
          ref={scrollToLatest}
          className="flex justify-center-safe overflow-x-auto px-4 py-3 custom-scrollbar"
        >
          <div
            data-strip
            role="group"
            aria-label="วันในช่วงที่เลือก ใช้ปุ่มลูกศรเลื่อนวัน"
            onKeyDown={handleStripKey}
            onFocus={(e) => setRovingDate((e.target as HTMLElement).dataset.date ?? '')}
            className="flex w-max gap-0.5"
          >
            {/* weekday rail */}
            <div className="flex flex-col gap-0.5 shrink-0 pr-1.5 select-none">
              <div className="h-4" />
              {THAI_DAYS.map((day, i) => (
                <div key={day} className={`h-3.5 flex items-center justify-end text-[11px] font-bold leading-none ${i === 0 || i === 6 ? 'text-weekend' : 'text-ink-muted'}`}>
                  {i % 2 === 1 ? day : ''}
                </div>
              ))}
            </div>
            {weeks.map((week, wi) => (
              <div key={week.days[0] ?? wi} className="flex flex-col gap-0.5 shrink-0">
                <div className="h-4 relative">
                  {week.monthLabel && (
                    <span className="absolute left-0 top-0 whitespace-nowrap text-[11px] font-bold leading-none text-ink-muted">{week.monthLabel}</span>
                  )}
                </div>
                {week.days.map((dateStr, di) => (dateStr ? (
                  <TimelineDayCell
                    key={dateStr}
                    dateStr={dateStr}
                    isToday={dateStr === todayStr}
                    inPeriod={datesInPeriodSet.has(dateStr)}
                    isTabStop={dateStr === tabStop}
                    isFuture={dateStr > todayStr}
                    hasSpend={hasSpendOn(dateStr)}
                    viewMode={viewMode}
                    dayType={getDayType(dateStr)}
                    amount={dailyExpenses[dateStr] || 0}
                    globalMaxThreshold={globalMaxThreshold}
                    onHover={handleMouseEnter}
                    onLeave={handleMouseLeave}
                  />
                ) : (
                  <div key={`empty-${wi}-${di}`} data-empty-cell className={CELL} />
                )))}
              </div>
            ))}
          </div>
        </div>
      )}

      <TimelineTooltip {...tooltip} viewMode={viewMode} />
    </section>
  );
}
