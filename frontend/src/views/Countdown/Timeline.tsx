import { memo, useMemo } from 'react';
import { Check, ChevronRight, Pin } from 'lucide-react';
import { readable, tc } from '@/constants/theme';
import {
  HORIZON_DAYS, addMonthsClamped, daysBetween, isOverdue, occurrencesWithin, roughSpan,
  type CountdownEvent, type CountdownGroups, type CountdownRow,
} from '@/utils/countdown';
import { THAI_MONTHS_SHORT } from '@/utils/formatters';
import IconBadge from './IconBadge';
import { colorWash, countWord, formatLongDate, scheduleLabel } from './countdownFormat';

/** due within this many days reads as "soon" (an amber chip); today itself is the accent */
const SOON_DAYS = 7;

/** columns shared by the axis and every row on it, so dots, dates and counts line up down the panel */
const COLS = 'grid grid-cols-[36px_minmax(130px,220px)_minmax(0,1fr)_136px] items-center gap-4 px-4';

interface RowProps { row: CountdownRow; today: string; selected: boolean; onEdit: (e: CountdownEvent) => void }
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
        <span className="tabular-nums">{formatLongDate(status.target)}</span>{schedule && ` · ${schedule}`}
      </span>
      {event.note && <span className={`${line} text-ink-soft`} title={event.note}>{event.note}</span>}
    </span>
  );
}

/** "อีก 24 วัน" / "วันนี้" / "ผ่านมา 355 วัน" / "เลยกำหนด 3 วัน", with years and months under it once it is off the axis */
function DayCount({ row, today }: { row: CountdownRow; today: string }) {
  const { days, target } = row.status;
  const chip = urgentChip(row);
  if (days === 0) return <span className={`justify-self-end px-2.5 py-0.5 rounded-pill text-sm font-black ${chip}`}>วันนี้</span>;
  const span = days < 0 || days > HORIZON_DAYS ? roughSpan(today, target) : '';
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
function RowButton({ row, selected, onEdit }: Omit<RowProps, 'today'>) {
  const { event, status } = row;
  const when = status.days === 0 ? 'วันนี้' : `${countWord(row)} ${Math.abs(status.days)} วัน`;
  return (
    <button type="button" onClick={() => onEdit(event)} aria-current={selected || undefined}
      aria-label={`แก้ไข ${event.title} · ${formatLongDate(status.target)} · ${when}`}
      className="absolute inset-0 -outline-offset-2" />
  );
}

const rowTone = (selected: boolean) => `relative transition-colors ${selected ? 'bg-surface-elevated' : 'bg-surface hover:bg-surface-hover'}`;

interface Month { x: number; month: number; label: string | null; year: string | null }

/** month starts over the next year. Every other one is named, so names never touch on a narrow window. */
const monthsAhead = (today: string): Month[] => {
  const first = `${today.slice(0, 7)}-01`;
  let year = today.slice(0, 4);
  let named = 0;
  return Array.from({ length: 12 }, (_, i) => addMonthsClamped(first, i + 1))
    .map(date => ({ date, x: daysBetween(today, date) / HORIZON_DAYS }))
    .filter(m => m.x < 1)
    .map(({ date, x }) => {
      const month = Number(date.slice(5, 7));
      // too near the left edge it would sit on วันนี้, too near the right it would run out of the column
      const show = x > 0.1 && x < 0.94 && named++ % 2 === 0;
      const newYear = show && date.slice(0, 4) !== year;
      if (newYear) year = date.slice(0, 4);
      return { x, month, label: show ? THAI_MONTHS_SHORT[month - 1] : null, year: newYear ? date.slice(2, 4) : null };
    });
};

/**
 * One event on the 12-month axis. A single date is a bar running from today to its dot; a monthly event is its next
 * date plus small faint dots for the rounds after it; a date past the axis runs off the right edge.
 */
function Track({ row, today, months }: { row: CountdownRow; today: string; months: Month[] }) {
  const { event, status } = row;
  const color = eventColor(event);
  const beyond = status.days > HORIZON_DAYS;
  const stops = occurrencesWithin(event, today, HORIZON_DAYS).map(d => daysBetween(today, d) / HORIZON_DAYS);
  const reach = event.repeat === 'monthly' ? 0 : beyond ? 1 : stops[0] ?? 0;
  return (
    <span aria-hidden className="relative self-stretch min-h-9">
      {months.map(m => <span key={m.x} className="absolute inset-y-0 w-px bg-[rgb(var(--overlay)/0.08)]" style={{ left: `${m.x * 100}%` }} />)}
      <span className="absolute inset-y-0 left-0 w-px bg-accent" />
      {reach > 0 && <span className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full" style={{ width: `${reach * 100}%`, backgroundColor: color }} />}
      {beyond && <ChevronRight className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color }} />}
      {stops.map((x, i) => (
        <span key={x} className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${i === 0 ? 'w-4 h-4' : 'w-2.5 h-2.5 opacity-85'}`}
          style={{ left: `${x * 100}%`, backgroundColor: color }} />
      ))}
    </span>
  );
}

function TimelineRow({ row, today, months, selected, onEdit, onDone }: RowProps & { months: Month[]; onDone: (e: CountdownEvent) => void }) {
  const { event, status } = row;
  // a job done today is next due a month or more out, so this never offers "done" twice in a day
  const canDo = !!event.everyMonths && status.days <= SOON_DAYS && event.date !== today;
  return (
    <li className={`${COLS} py-2.5 ${rowTone(selected)}`} style={colorWash(event.color)}>
      <RowButton row={row} selected={selected} onEdit={onEdit} />
      <IconBadge icon={event.icon} color={event.color} />
      <Name row={row} />
      {/* -my-2.5 cancels the row padding, so the month lines run unbroken from row to row */}
      <span className="relative self-stretch -my-2.5 flex pointer-events-none [&>span]:flex-1">
        <Track row={row} today={today} months={months} />
        {canDo && (
          <button type="button" onClick={() => onDone(event)} aria-label={`ทำ ${event.title} แล้ววันนี้`}
            className="pointer-events-auto absolute left-[8%] top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-black whitespace-nowrap bg-surface-elevated border border-line-strong text-ink-display hover:bg-accent hover:text-on-accent">
            <Check className="w-3.5 h-3.5" />ทำแล้ววันนี้
          </button>
        )}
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

/** a plain list for dates that have no place on the axis: past, or more than a year out */
function SideList({ title, rows, today, selectedId, onEdit }: ListProps & { title: string; rows: CountdownRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title} className="bg-surface min-w-0">
      <GroupTitle title={title} count={rows.length} />
      <ul className="flex flex-col gap-px bg-line border-y border-line">
        {rows.map(row => (
          <li key={row.event.id} className={`grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-4 px-4 py-2 min-h-[62px] ${rowTone(row.event.id === selectedId)}`} style={colorWash(row.event.color)}>
            <RowButton row={row} selected={row.event.id === selectedId} onEdit={onEdit} />
            <IconBadge icon={row.event.icon} color={row.event.color} />
            <Name row={row} />
            <DayCount row={row} today={today} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** every event as a row on one 12-month axis, then what falls outside it in two plain lists */
const Timeline = memo(function Timeline({ groups, today, selectedId, onEdit, onDone }: ListProps & {
  groups: CountdownGroups; onDone: (e: CountdownEvent) => void;
}) {
  const months = useMemo(() => monthsAhead(today), [today]);
  const { pinned, overdue, soon, far, past } = groups;
  const onAxis = [
    { title: 'ปักหมุด', rows: pinned },
    { title: 'เลยกำหนด', rows: overdue },
    { title: '12 เดือนข้างหน้า', rows: soon },
  ].filter(g => g.rows.length > 0);
  const list = { today, selectedId, onEdit };

  return (
    <div className="m-reveal flex flex-col gap-px bg-line border border-line">
      {onAxis.length > 0 && (
        <div className="bg-surface">
          <div aria-hidden className={`${COLS} h-8 text-[11px] text-ink-muted border-b border-line`}>
            <span className="col-span-2 font-bold">เหตุการณ์</span>
            <span className="relative self-stretch">
              <span className="absolute left-0 inset-y-0 flex items-center font-bold text-accent-ink">วันนี้</span>
              {months.map(m => m.label && (
                <span key={m.x} className={`absolute inset-y-0 flex items-center whitespace-nowrap ${m.year ? 'font-bold text-ink-body' : ''}`} style={{ left: `${m.x * 100}%` }}>
                  {m.label}{m.year && <span className="font-mono tabular-nums">&nbsp;{m.year}</span>}
                </span>
              ))}
            </span>
            <span className="text-right font-bold">นับวัน</span>
          </div>
          {onAxis.map(g => (
            <section key={g.title} aria-label={g.title}>
              {/* the axis already says "the next 12 months", so that group is only named when another sits above it */}
              {onAxis.length > 1 && <GroupTitle title={g.title} count={g.rows.length} />}
              <ul className={`flex flex-col gap-px bg-line ${onAxis.length > 1 ? 'border-y border-line' : ''}`}>
                {g.rows.map(row => (
                  <TimelineRow key={row.event.id} row={row} today={today} months={months} selected={row.event.id === selectedId} onEdit={onEdit} onDone={onDone} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {(far.length > 0 || past.length > 0) && (
        <div className={`grid gap-px ${far.length > 0 && past.length > 0 ? 'grid-cols-2' : ''}`}>
          <SideList title="ไกลกว่า 1 ปี" rows={far} {...list} />
          <SideList title="ผ่านมาแล้ว" rows={past} {...list} />
        </div>
      )}
    </div>
  );
});

export default Timeline;
