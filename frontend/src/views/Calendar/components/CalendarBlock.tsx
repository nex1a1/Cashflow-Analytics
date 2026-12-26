import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import CalendarDayCell, { CELL_MIN_H } from './CalendarDayCell';
import { CALENDAR_HEAT_CHIP, CALENDAR_HEAT_LABELS } from '../utils/calendarHeat';
import { dayTypeOfDate, DAY_OF_WEEK_LABELS } from '../utils/calendarPeriodHelpers';
import { THAI_MONTHS_SHORT, formatBaht } from '../../../utils/formatters';
import { parseDateStrToObj } from '../../../utils/dateHelpers';
import useToday from '@/hooks/useToday';
import { DayNote, DayType, TransactionDisplay } from '../../../types';
import { DAY_TYPE_BADGE, DAY_TYPE_BADGE_XS, dayTypeBadgeStyle } from '@/utils/dayTypeBadge';

export interface CalendarBlockProps {
  /** ISO dates shown in order — a calendar month or a 25 → 24 pay cycle */
  dates: string[];
  title: string;
  firstDayOfMonth: number;
  suffixDaysCount: number;
  calendarData: Record<number, {
    exp: number;
    inc: number;
    items: TransactionDisplay[];
    incItems: TransactionDisplay[];
  }>;
  dayTypes: Record<string, string>;
  dayNotes?: Record<string, DayNote>;
  dayTypeConfig: DayType[];
  dayTypeCounts: Record<string, number>;
  handleDayTypeChange: (dateStr: string, value: string) => void;
  onSelectDate: (dateStr: string) => void;
  handleOpenAddModal?: (dateStr?: string, type?: string) => void;
  /** hidden legend rows that this period has */
  hiddenCount: number;
  toggleCategory: (catId: string) => void;
  maxDailyExpense: number;
  /** rows for these dates are still loading: skeleton chips + cells instead of ฿0 / empty days */
  rowsPending?: boolean;
  /** the window the loaded rows cover: while pending, only days outside it show skeletons
      (switching month ↔ pay cycle misses a few days, and the rest must not blink to skeleton) */
  loadedRange?: { start: string | null; end: string | null } | null;
}

const BLANK_CELL = 'bg-surface bg-[radial-gradient(rgb(var(--accent)/0.06)_1px,transparent_1px)] bg-size-[10px_10px] opacity-40';

const CalendarBlock = React.memo(function CalendarBlock({
  dates,
  title,
  firstDayOfMonth,
  suffixDaysCount,
  calendarData,
  dayTypes,
  dayNotes,
  dayTypeConfig,
  dayTypeCounts,
  handleDayTypeChange,
  onSelectDate,
  handleOpenAddModal,
  hiddenCount,
  toggleCategory,
  maxDailyExpense,
  rowsPending = false,
  loadedRange = null
}: CalendarBlockProps): React.ReactElement {
  const today = useToday();
  // Period swap: the grid remounts per period (keyed by its first date) and settles in as one piece.
  // Next/previous slides in from that side; switching month ↔ pay cycle just fades (starts -01 vs -25).
  // Before this, cells were keyed by date alone: dates in both periods jumped instantly while the new ones
  // faded in from blank, so the grid blinked in patches.
  const periodKey = dates[0];
  const [swap, setSwap] = useState({ key: periodKey, cls: '' });
  if (swap.key !== periodKey) {
    const sameMode = swap.key.endsWith('-01') === periodKey.endsWith('-01');
    let cls = 'm-swap';
    if (sameMode) cls += periodKey > swap.key ? ' m-swap-next' : ' m-swap-prev';
    setSwap({ key: periodKey, cls });
  }

  // Keyboard: the grid is one tab stop. Arrows move by day / week, Home / End to the ends of the week, Enter opens the day;
  // Tab then goes through that day's own buttons.
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const tabDate = focusDate && dates.includes(focusDate) ? focusDate : dates.includes(today) ? today : dates[0];
  const onGridFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const iso = e.target.closest('.group')?.querySelector<HTMLElement>('[data-day]')?.dataset.day;
    if (iso) setFocusDate(iso);
  };
  const onGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const iso = (e.target as HTMLElement).dataset.day; // only from a day number: the cell's other buttons keep their keys
    if (!iso || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = dates.indexOf(iso);
    const col = (firstDayOfMonth + i) % 7;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -col, End: 6 - col };
    if (!(e.key in step)) return;
    e.preventDefault();
    let to = i + step[e.key];
    if (e.key === 'Home' || e.key === 'End') to = Math.min(dates.length - 1, Math.max(0, to));
    if (dates[to]) e.currentTarget.querySelector<HTMLElement>(`[data-day="${dates[to]}"]`)?.focus();
  };

  const totalRows = Math.ceil((firstDayOfMonth + dates.length + suffixDaysCount) / 7);
  const density: keyof typeof CELL_MIN_H = totalRows > 5 ? 'dense' : 'normal';
  const prefixBlankKeys = ['b-sun', 'b-mon', 'b-tue', 'b-wed', 'b-thu', 'b-fri'].slice(0, firstDayOfMonth);
  const suffixBlankKeys = [
    's-mon', 's-tue', 's-wed', 's-thu', 's-fri', 's-sat', 's-sun',
    's-mon2', 's-tue2', 's-wed2', 's-thu2', 's-fri2', 's-sat2', 's-sun2'
  ].slice(0, suffixDaysCount);
  // รอบข้ามเดือน: ติดชื่อเดือนที่ช่องแรกและวันที่ 1 ของเดือนถัดไป
  const crossesMonth = dates[0].slice(0, 7) !== dates[dates.length - 1].slice(0, 7);

  return (
    <div className="flex flex-col space-y-3.5 w-full">
      {/* 1. One bar over the grid: period, day-type counts, spend-level key (income / expense live in the right column) */}
      <div key={periodKey} className={`bg-surface rounded-none border border-line px-4 py-2 min-h-[42px] flex items-center gap-x-4 gap-y-1.5 flex-wrap ${swap.cls && 'm-fade-in'}`}>
        <div className="flex items-baseline gap-2 whitespace-nowrap">
          <h2 className="text-base font-black text-ink-display">{title}</h2>
          <span className="text-[11px] tabular-nums text-ink-muted">{dates.length} วัน</span>
        </div>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => toggleCategory('CLEAR_ALL')}
            className="m-pop-in flex items-center gap-1.5 px-3 py-0.5 text-[11px] font-black rounded-pill border border-warn/40 bg-warn/10 text-warn hover:bg-warn/20 transition-colors cursor-pointer"
            title="คลิกเพื่อแสดงทุกหมวดหมู่"
          >
            <AlertTriangle className="w-3 h-3" />
            <span>ซ่อน {hiddenCount} หมวดหมู่</span>
            <span className="underline ml-0.5">[แสดงทั้งหมด]</span>
          </button>
        )}
        <ul aria-label="จำนวนวันแต่ละชนิด" className="flex items-center gap-1.5 flex-wrap">
          {dayTypeConfig.filter(dt => dayTypeCounts[dt.id]).map(dt => (
            <li key={dt.id} className={`${DAY_TYPE_BADGE} ${DAY_TYPE_BADGE_XS} gap-1.5 whitespace-nowrap`} style={dayTypeBadgeStyle(dt)}>
              {dt.label} <span className="tabular-nums">{dayTypeCounts[dt.id]}</span>
            </li>
          ))}
        </ul>
        {maxDailyExpense > 0 && (
          <div className="ml-auto flex items-center gap-2 text-[11px] text-ink-muted whitespace-nowrap">
            <span>ใช้ต่อวัน</span>
            {/* the chips are the ones on a day's total; below the first step a total has none */}
            <ul className="flex items-center gap-1" aria-label="ระดับการใช้จ่ายต่อวัน">
              {[2, 3, 4].map(level => (
                <li key={level} className={`px-1.5 py-0.5 rounded-pill tabular-nums ${CALENDAR_HEAT_CHIP[level]}`}>{CALENDAR_HEAT_LABELS[level - 1]}</li>
              ))}
            </ul>
            <span className="tabular-nums text-ink-body">(สูงสุด {formatBaht(maxDailyExpense)})</span>
          </div>
        )}
      </div>

      {/* 2. Calendar Grid */}
      {/* clip, not hidden: hidden makes a scroll box and the weekday row could not stick to the page.
          isolate: the cells' own z-indexes stay below the period picker */}
      <div className="rounded-none border border-line overflow-clip isolate flex-1 flex flex-col">
        <div data-weekdays className="sticky top-0 z-45 grid grid-cols-7 gap-px bg-line border-b border-line">
          {DAY_OF_WEEK_LABELS.map((label, i) => (
            <div
              key={label}
              className={`py-2 text-center text-[13px] tracking-wider bg-surface ${
                i === 0 || i === 6 ? 'text-weekend font-black' : 'text-ink-soft font-bold'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        <div key={periodKey} onKeyDown={onGridKeyDown} onFocus={onGridFocus} className={`grid grid-cols-7 gap-px bg-line flex-1 ${swap.cls}`}>
          {prefixBlankKeys.map(blankKey => (
            <div key={blankKey} className={`${BLANK_CELL} ${CELL_MIN_H[density]}`} />
          ))}

          {dates.map((dateStr, idx) => {
            const d = Number(dateStr.slice(8, 10));
            const isToday = dateStr === today;
            const dow = parseDateStrToObj(dateStr).getDay();
            const dayLabel = crossesMonth && (idx === 0 || d === 1)
              ? `${d} ${THAI_MONTHS_SHORT[Number(dateStr.slice(5, 7)) - 1]}`
              : d;
            const isWeekend = dow === 0 || dow === 6;
            const dayType = dayTypeOfDate(dateStr, dayTypes, dayTypeConfig) || '';
            // เส้นแบ่งเดือนแบบขั้นบันได: ขอบบนเมื่อช่องด้านบนเป็นคนละเดือน, ขอบซ้ายที่ต้นเดือน (ถ้าไม่ใช่คอลัมน์แรก)
            const month = dateStr.slice(0, 7);
            const monthEdgeTop = crossesMonth && idx >= 7 && dates[idx - 7].slice(0, 7) !== month;
            const monthEdgeLeft = crossesMonth && idx > 0 && (firstDayOfMonth + idx) % 7 !== 0
              && dates[idx - 1].slice(0, 7) !== month;
            const popUp = Math.floor((firstDayOfMonth + idx) / 7) >= totalRows - 2;
            // popover กว้าง 260px แต่ช่องแคบกว่า: ศุกร์/เสาร์ชิดขวา ไม่ให้ล้นขอบตาราง
            const alignRight = (firstDayOfMonth + idx) % 7 >= 5;

            return (
              <CalendarDayCell
                key={dateStr}
                day={dayLabel}
                data={calendarData[d]}
                dateStr={dateStr}
                isToday={isToday}
                isFuture={dateStr > today}
                tabStop={dateStr === tabDate}
                isWeekend={isWeekend}
                dayTypeConfig={dayTypeConfig}
                dayType={dayType}
                note={dayNotes?.[dateStr]?.text}
                noteIcon={dayNotes?.[dateStr]?.icon}
                handleDayTypeChange={handleDayTypeChange}
                onSelectDate={onSelectDate}
                handleOpenAddModal={handleOpenAddModal}
                monthEdgeTop={monthEdgeTop}
                monthEdgeLeft={monthEdgeLeft}
                popUp={popUp}
                alignRight={alignRight}
                dense={density === 'dense'}
                loading={rowsPending && !(loadedRange
                  && (loadedRange.start === null || loadedRange.start <= dateStr)
                  && (loadedRange.end === null || dateStr <= loadedRange.end))}
              />
            );
          })}

          {suffixBlankKeys.map(suffixKey => (
            <div key={suffixKey} className={`${BLANK_CELL} ${CELL_MIN_H[density]}`} />
          ))}
        </div>
      </div>
    </div>
  );
});

export default CalendarBlock;
