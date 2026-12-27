import { memo, useMemo, type CSSProperties } from 'react';
import { Check, ChevronRight, Pin, Undo2 } from 'lucide-react';
import { readable, tc } from '@/constants/theme';
import {
  MAX_HORIZON, addMonthsClamped, daysBetween, horizonDays, isOverdue, markedDone, monthsLabel, occurrencesWithin, rangesWithin, roughSpan,
  type CountdownEvent, type CountdownGroups, type CountdownRow,
} from '@/utils/countdown';
import { THAI_MONTHS_SHORT } from '@/utils/formatters';
import IconBadge from './IconBadge';
import { colorWash, countWord, rowDates, scheduleLabel, todayWord } from './countdownFormat';

/** due within this many days reads as "soon" (an amber chip); today itself is the accent */
const SOON_DAYS = 7;

/** a count past this many days also gets its years and months */
const YEAR_DAYS = 365;

/** more monthly dots than this would run into each other, so they become a band */
const MAX_DOTS = 24;

/** columns shared by the axis and every row on it, so dots, dates and counts line up down the panel */
const COLS = 'grid grid-cols-[36px_minmax(130px,220px)_minmax(0,1fr)_136px] items-center gap-4 px-4';

interface RowProps { row: CountdownRow; today: string; selected: boolean; onEdit: (e: CountdownEvent) => void; onDone: DoneHandler }
/** `change` is what the button sets on the event: done, or the mark taken back */
export type DoneHandler = (e: CountdownEvent, change: Partial<CountdownEvent>) => void;
type ListProps = Omit<RowProps, 'row' | 'selected'> & { selectedId: string | null };

/** the event's own colour as #RRGGBB (so an alpha can be appended); gray when none was picked */
const eventColor = (event: CountdownEvent) => event.color ?? tc('ink-body');

/** fill for a count that needs attention. Urgency is a filled chip, never a text colour: the plain number wears the event's colour */
const urgentChip = (row: CountdownRow) => {
  const { days } = row.status;
  if (isOverdue(row)) return 'bg-danger-active text-on-accent';
  if (days === 0) return 'bg-accent text-on-accent';
  return days > 0 && days <= SOON_DAYS ? 'bg-warn text-canvas' : null;
};

/** name, then the date and how it repeats, then the note if there is one */
function Name({ row }: { row: CountdownRow }) {
  const { event, status } = row;
  const schedule = scheduleLabel(row);
  const line = 'block text-[11px] overflow-x-clip text-ellipsis whitespace-nowrap';
  return (
    <span className="min-w-0">
      <span className="flex items-center gap-1.5 text-sm font-bold text-ink-display">
        <span className="min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap" title={event.title}>{event.title}</span>
        {event.pinned && <Pin className="w-3 h-3 shrink-0 text-ink-soft" aria-label="ปักหมุด" />}
      </span>
      <span className={`${line} text-ink-soft`}>
        <span className="tabular-nums">{rowDates(row)}</span>{schedule && ` · ${schedule}`}
      </span>
      {event.note && <span className={`${line} text-ink-soft`} title={event.note}>{event.note}</span>}
    </span>
  );
}

/** "อีก 24 วัน" / "เริ่มใน 5 วัน" / "เหลือ 90 วัน" / "วันนี้" / "ผ่านมา 355 วัน" / "เลยกำหนด 3 วัน", with years and months under it once it is over a year */
function DayCount({ row, today }: { row: CountdownRow; today: string }) {
  const { days, target } = row.status;
  const chip = urgentChip(row);
  if (days === 0) return <span className={`justify-self-end px-2.5 py-0.5 rounded-pill text-sm font-black ${chip}`}>{todayWord(row)}</span>;
  const span = days < 0 || days > YEAR_DAYS ? roughSpan(today, target) : '';
  return (
    <span className="flex flex-col items-end whitespace-nowrap">
      <span className={`inline-flex items-baseline gap-1.5 text-[11px] font-bold ${chip ? `px-2 rounded-pill ${chip}` : 'text-ink-soft'}`}>
        {countWord(row)}
        <span className="font-mono tabular-nums font-black tracking-tight text-xl"
          style={chip ? undefined : { color: readable(eventColor(row.event)) }}>{Math.abs(days).toLocaleString('th-TH')}</span>
        วัน
      </span>
      {span && <span className="text-[11px] text-ink-soft">≈ {span}</span>}
    </span>
  );
}

/** the whole row opens the editor: one button stretched under the content, so a row can still hold a second button */
function RowButton({ row, selected, onEdit }: Pick<RowProps, 'row' | 'selected' | 'onEdit'>) {
  const { event, status } = row;
  const when = status.days === 0 ? todayWord(row) : `${countWord(row)} ${Math.abs(status.days)} วัน`;
  return (
    <button type="button" onClick={() => onEdit(event)} aria-current={selected || undefined}
      aria-label={`แก้ไข ${event.title} · ${rowDates(row)} · ${when}`}
      className="absolute inset-0 -outline-offset-2" />
  );
}

/** marks the round being counted as done, or takes that back. Out of sight until its row is hovered or it has keyboard focus */
function DoneButton({ row, today, onDone }: Pick<RowProps, 'row' | 'today' | 'onDone'>) {
  const { event, status } = row;
  const change = status.skipped ? { doneThrough: null } : markedDone(row, today);
  if (!change) return null;
  const Icon = status.skipped ? Undo2 : Check;
  const label = status.skipped ? 'ยกเลิกทำแล้ว' : 'ทำแล้ว';
  return (
    <button type="button" onClick={() => onDone(event, change)} aria-label={`${label} ${event.title}`}
      className="pointer-events-auto absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-black whitespace-nowrap bg-surface-elevated border border-line-strong text-ink-display opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-accent hover:text-on-accent">
      <Icon className="w-3.5 h-3.5" />{label}
    </button>
  );
}

const rowTone = (selected: boolean) => `group relative transition-colors ${selected ? 'bg-surface-elevated' : 'bg-surface hover:bg-surface-hover'}`;

interface Tick { x: number; label: string | null; year: string | null }

/**
 * Lines on the axis: month starts, thinned to every 3rd, 6th or 12th month (counted from January) as the view gets
 * longer, so there are never more than 12. Names skip every other line when they could touch on a narrow window.
 */
const axisTicks = (today: string, months: number, horizon: number): Tick[] => {
  const step = [1, 3, 6, 12].find(s => months / s <= 12)!;
  const first = `${today.slice(0, 7)}-01`;
  let year = today.slice(0, 4);
  let named = 0;
  const lines = Array.from({ length: months }, (_, i) => addMonthsClamped(first, i + 1))
    .map(date => ({ date, x: daysBetween(today, date) / horizon }))
    .filter(m => m.x < 1 && (Number(m.date.slice(5, 7)) - 1) % step === 0);
  const every = lines.length > 6 && step < 12 ? 2 : 1;
  return lines.map(({ date, x }) => {
      const month = Number(date.slice(5, 7));
      // too near the left edge it would sit on วันนี้, too near the right it would run out of the column
      const show = x > 0.1 && x < 0.94 && named++ % every === 0;
      if (step === 12) return { x, label: show ? date.slice(0, 4) : null, year: null };
      const newYear = show && date.slice(0, 4) !== year;
      if (newYear) year = date.slice(0, 4);
      return { x, label: show ? THAI_MONTHS_SHORT[month - 1] : null, year: newYear ? date.slice(2, 4) : null };
    });
};

/**
 * One event on the axis. A single date is a bar running from today to its dot; a repeating event also gets
 * small faint dots for the rounds after its next one (a faint band when they would run together); a date past the axis runs off the right edge. A range is a
 * thick bar over the days of each round, cut at today once it has started.
 */
function Track({ row, today, ticks, horizon }: { row: CountdownRow; today: string; ticks: Tick[]; horizon: number }) {
  const { event, status } = row;
  const color = eventColor(event);
  const at = (iso: string) => daysBetween(today, iso) / horizon;
  // a range that starts past the axis has no bar here and runs off the edge like any other far date
  const bars = rangesWithin(event, today, horizon).map(r => ({ from: Math.max(0, at(r.start)), to: Math.min(1, at(r.end)) }));
  const beyond = status.span ? at(status.span.end) > 1 : status.days > horizon;
  const all = status.span ? [] : occurrencesWithin(event, today, horizon).map(at);
  const band = all.length > MAX_DOTS;
  const stops = band ? all.slice(0, 1) : all;
  const reach = event.repeat === 'monthly' || bars.length > 0 ? 0 : beyond ? 1 : stops[0] ?? 0;
  return (
    <span aria-hidden className="relative self-stretch min-h-9">
      {ticks.map(m => <span key={m.x} className="absolute inset-y-0 w-px bg-[rgb(var(--overlay)/0.08)]" style={{ left: `${m.x * 100}%` }} />)}
      <span className="absolute inset-y-0 left-0 w-px bg-accent" />
      {reach > 0 && <span className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full" style={{ width: `${reach * 100}%`, backgroundColor: color }} />}
      {band && <span className="absolute right-0 top-1/2 h-2 -translate-y-1/2 rounded-full opacity-50" style={{ left: `${all[0] * 100}%`, backgroundColor: color }} />}
      {bars.map(b => (
        <span key={b.from} className="absolute top-1/2 h-4 min-w-2 -translate-y-1/2 rounded-full" style={{ left: `${b.from * 100}%`, width: `${(b.to - b.from) * 100}%`, backgroundColor: color }} />
      ))}
      {beyond && <ChevronRight className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color }} />}
      {stops.map((x, i) => (
        <span key={x} className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${i === 0 ? 'w-4 h-4' : 'w-2.5 h-2.5 opacity-85'}`}
          style={{ left: `${x * 100}%`, backgroundColor: color }} />
      ))}
    </span>
  );
}

function TimelineRow({ row, today, ticks, horizon, selected, onEdit, onDone }: RowProps & { ticks: Tick[]; horizon: number }) {
  const { event } = row;
  return (
    <li className={`${COLS} py-2.5 ${rowTone(selected)}`} style={colorWash(event.color)}>
      <RowButton row={row} selected={selected} onEdit={onEdit} />
      <IconBadge icon={event.icon} color={event.color} />
      <Name row={row} />
      {/* -my-2.5 cancels the row padding, so the month lines run unbroken from row to row */}
      <span className="relative self-stretch -my-2.5 flex pointer-events-none [&>span]:flex-1">
        <Track row={row} today={today} ticks={ticks} horizon={horizon} />
        <DoneButton row={row} today={today} onDone={onDone} />
      </span>
      <DayCount row={row} today={today} />
    </li>
  );
}

function GroupTitle({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="flex items-baseline gap-2 px-4 py-2 text-[11px] font-black text-ink-body bg-surface">
      {title}<span className="font-mono tabular-nums font-bold text-ink-muted">{count}</span>
    </h3>
  );
}

/** a plain list for dates that have no place on the axis: past, or later than the axis runs */
function SideList({ title, rows, today, selectedId, onEdit, onDone }: ListProps & { title: string; rows: CountdownRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title} className="bg-surface min-w-0">
      <GroupTitle title={title} count={rows.length} />
      <ul className="flex flex-col gap-px bg-line border-y border-line">
        {rows.map(row => (
          <li key={row.event.id} className={`grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-4 px-4 py-2 min-h-[62px] ${rowTone(row.event.id === selectedId)}`} style={colorWash(row.event.color)}>
            <RowButton row={row} selected={row.event.id === selectedId} onEdit={onEdit} />
            <IconBadge icon={row.event.icon} color={row.event.color} />
            <span className="relative grid min-w-0 pointer-events-none">
              <Name row={row} />
              <DoneButton row={row} today={today} onDone={onDone} />
            </span>
            <DayCount row={row} today={today} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 0–1 along the slider */
const sliderPos = (months: number) => (months - 1) / (MAX_HORIZON - 1);
const SCALE_TICKS = [1, ...Array.from({ length: MAX_HORIZON / 12 }, (_, i) => (i + 1) * 12)];

/** how far ahead the axis looks, a month at a time. It runs the full width, so one month is a few pixels of travel */
function HorizonSlider({ months, onChange }: { months: number; onChange: (months: number) => void }) {
  return (
    <div className="flex items-start gap-4 px-4 pt-2 pb-1 bg-surface">
      <label htmlFor="countdown-horizon" className="text-[11px] leading-5 font-bold text-ink-body whitespace-nowrap">ดูล่วงหน้า</label>
      <div className="flex-1 min-w-0">
        <input id="countdown-horizon" type="range" min={1} max={MAX_HORIZON} step={1} value={months} aria-valuetext={monthsLabel(months)}
          onChange={e => onChange(Number(e.target.value))}
          className="range-slider" style={{ '--range-fill': sliderPos(months) } as CSSProperties} />
        <div aria-hidden className="range-scale text-[11px] tabular-nums text-ink-muted whitespace-nowrap">
          {SCALE_TICKS.map(t => (
            <span key={t} className="range-tick" style={{ '--tick': sliderPos(t) } as CSSProperties}><span>{monthsLabel(t)}</span></span>
          ))}
        </div>
      </div>
      {/* fixed width, so the slider does not resize under the pointer as the text changes */}
      <span aria-hidden className="w-24 text-right text-xs leading-5 font-black tabular-nums text-ink-display whitespace-nowrap">{monthsLabel(months)}</span>
    </div>
  );
}

/** every event as a row on one axis, then what falls outside it in two plain lists */
const Timeline = memo(function Timeline({ groups, today, months, onMonthsChange, selectedId, onEdit, onDone }: ListProps & {
  groups: CountdownGroups; months: number; onMonthsChange: (months: number) => void;
}) {
  const horizon = horizonDays(today, months);
  const ticks = useMemo(() => axisTicks(today, months, horizon), [today, months, horizon]);
  const { pinned, overdue, soon, far, past } = groups;
  const onAxis = [
    { title: 'ปักหมุด', rows: pinned },
    { title: 'เลยกำหนด', rows: overdue },
    { title: `${monthsLabel(months)}ข้างหน้า`, rows: soon },
  ].filter(g => g.rows.length > 0);
  const list = { today, selectedId, onEdit, onDone };

  return (
    <div className="m-reveal flex flex-col gap-px bg-line border border-line">
      <HorizonSlider months={months} onChange={onMonthsChange} />
      {onAxis.length > 0 && (
        <div className="bg-surface">
          <div aria-hidden className={`${COLS} h-8 text-[11px] text-ink-muted border-b border-line`}>
            <span className="col-span-2 font-bold">เหตุการณ์</span>
            <span className="relative self-stretch">
              <span className="absolute left-0 inset-y-0 flex items-center font-bold text-accent-ink">วันนี้</span>
              {ticks.map(m => m.label && (
                <span key={m.x} className={`absolute inset-y-0 flex items-center whitespace-nowrap ${m.year ? 'font-bold text-ink-body' : ''}`} style={{ left: `${m.x * 100}%` }}>
                  {m.label}{m.year && <span className="font-mono tabular-nums">&nbsp;{m.year}</span>}
                </span>
              ))}
            </span>
            <span className="text-right font-bold">นับวัน</span>
          </div>
          {onAxis.map(g => (
            <section key={g.title} aria-label={g.title}>
              {/* the slider already says how far ahead this is, so that group is only named when another sits above it */}
              {onAxis.length > 1 && <GroupTitle title={g.title} count={g.rows.length} />}
              <ul className={`flex flex-col gap-px bg-line ${onAxis.length > 1 ? 'border-y border-line' : ''}`}>
                {g.rows.map(row => (
                  <TimelineRow key={row.event.id} row={row} today={today} ticks={ticks} horizon={horizon} selected={row.event.id === selectedId} onEdit={onEdit} onDone={onDone} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {(far.length > 0 || past.length > 0) && (
        <div className={`grid gap-px ${far.length > 0 && past.length > 0 ? 'grid-cols-2' : ''}`}>
          <SideList title={`ไกลกว่า ${monthsLabel(months)}`} rows={far} {...list} />
          <SideList title="ผ่านมาแล้ว" rows={past} {...list} />
        </div>
      )}
    </div>
  );
});

export default Timeline;
