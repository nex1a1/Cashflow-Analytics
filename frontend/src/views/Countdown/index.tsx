import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Hourglass, LayoutGrid, List, Pin, Repeat } from 'lucide-react';
import { STORAGE_KEYS } from '@/constants';
import { countdownService } from '@/services/api';
import { useToast } from '@/context/ToastContext';
import useToday from '@/hooks/useToday';
import { latestOnly } from '@/utils/latestOnly';
import { addMonthsClamped, cycleProgress, formatSpan, groupCountdowns, type CountdownEvent, type CountdownRow } from '@/utils/countdown';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { readable } from '@/constants/theme';
import CountdownEditor, { emptyDraft, type CountdownDraft } from './CountdownEditor';
import YearStrip from './YearStrip';
import WidgetGrid, { IconPlate, SOON_DAYS, countTone, urgencyBorder } from './WidgetGrid';
import { formatLongDate, roundLabel } from './countdownFormat';

const REPEAT_LABEL = { none: 'ครั้งเดียว', monthly: 'ทุกเดือน', yearly: 'ทุกปี' } as const;

/** upcoming rows by how soon they land; past rows stay one list */
const BUCKETS: { title: string; max: number }[] = [
  { title: 'ภายใน 7 วัน', max: SOON_DAYS },
  { title: 'ภายใน 30 วัน', max: 30 },
  { title: 'ไกลกว่านั้น', max: Infinity },
];

type Layout = 'widget' | 'table';
const readLayout = (): Layout => {
  try { return localStorage.getItem(STORAGE_KEYS.COUNTDOWN_LAYOUT) === 'table' ? 'table' : 'widget'; } catch { return 'widget'; }
};

const LAYOUTS: { id: Layout; label: string; Icon: typeof List }[] = [
  { id: 'widget', label: 'Widget', Icon: LayoutGrid },
  { id: 'table', label: 'ตาราง', Icon: List },
];

/** Widget / ตาราง switch above the list */
function LayoutSwitch({ value, onChange }: { value: Layout; onChange: (l: Layout) => void }) {
  return (
    <div role="radiogroup" aria-label="รูปแบบการแสดง" className="flex gap-px bg-line border border-line">
      {LAYOUTS.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold ${
            value === id ? 'bg-surface-elevated text-ink-display' : 'bg-surface text-ink-muted hover:text-ink-display'}`}>
          <Icon className="w-3.5 h-3.5" />{label}
        </button>
      ))}
    </div>
  );
}

/** icon tile: a user colour washes the tile and inks the glyph; no colour stays neutral */
function IconTile({ event, box, size }: { event: CountdownEvent; box: string; size: number }) {
  const c = event.color;
  return (
    <span className={`shrink-0 ${box} flex items-center justify-center border ${c ? 'tint-border' : 'border-line bg-canvas'}`}
      style={c ? { ['--tint-border-color' as string]: `${c}66`, backgroundColor: `${c}1a` } : undefined}>
      <CategoryGlyph icon={event.icon ?? 'calendar'} color={c ? readable(c, 'canvas') : null} size={size} />
    </span>
  );
}

/** "อีก 24 วัน" / "วันนี้" / "ผ่านมา 355 วัน": the number in display digits, the words around it quiet */
function DayCount({ days, big = false }: { days: number; big?: boolean }) {
  if (days === 0) {
    return <span className={`justify-self-end font-black text-accent-ink ${big ? 'text-5xl leading-none' : 'text-lg'}`}>วันนี้</span>;
  }
  const word = `font-bold text-ink-muted ${big ? 'text-sm' : 'text-[11px]'}`;
  return (
    <span className="justify-self-end inline-flex items-baseline justify-end gap-1.5 whitespace-nowrap">
      <span className={word}>{days > 0 ? 'อีก' : 'ผ่านมา'}</span>
      <span className={`font-mono tabular-nums font-black tracking-tight ${big ? 'text-7xl leading-[0.85]' : 'text-xl'} ${countTone(days)}`}>
        {Math.abs(days).toLocaleString('th-TH')}
      </span>
      <span className={word}>วัน</span>
    </span>
  );
}

function Featured({ row, today, onEdit }: { row: CountdownRow; today: string; onEdit: () => void }) {
  const { event, status } = row;
  const span = Math.abs(status.days) >= 30 ? formatSpan(today, status.target) : '';
  const round = roundLabel(row);
  const progress = cycleProgress(event, today);
  const step = event.repeat === 'yearly' ? 12 : 1;
  const prev = progress !== null && status.round ? addMonthsClamped(event.date, (status.round - 1) * step) : null;
  const why = event.pinned ? 'ปักหมุดไว้' : status.days >= 0 ? 'ใกล้ที่สุด' : 'ล่าสุดที่ผ่านมา';
  const edge = urgencyBorder(status.days);

  return (
    <button type="button" onClick={onEdit} aria-label={`แก้ไข ${event.title}`}
      style={edge.style}
      className={`m-reveal relative w-full text-left bg-surface border ${edge.className} hover:bg-surface-hover transition-colors`}>
      {/* the event's colour as a 2px inset bar on top: DESIGN.md puts colour accents on top bars, never side stripes */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-0.5" style={{ backgroundColor: event.color ?? 'transparent' }} />

      <span className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-6 px-7 pt-7 pb-6">
        <IconPlate event={event} box="w-20 h-20" size={40} />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted">
            {event.pinned && <Pin className="w-3 h-3" />}{why}
          </span>
          <span className="block mt-0.5 text-2xl font-black text-ink-display leading-tight overflow-x-clip text-ellipsis whitespace-nowrap">{event.title}</span>
          <span className="block mt-1.5 text-xs text-ink-body">
            <span className="tabular-nums">{formatLongDate(status.target)}</span>
            {round && <> · {round}</>}
          </span>
          {event.note && <span className="block mt-1 text-[11px] text-ink-muted overflow-x-clip text-ellipsis whitespace-nowrap">{event.note}</span>}
        </span>
        <span className="flex flex-col items-end gap-2">
          <DayCount days={status.days} big />
          {span && <span className="text-[11px] text-ink-muted">≈ {span}</span>}
        </span>
      </span>

      {progress !== null && prev && (
        <span className="block px-7 pb-5">
          <span className="block relative h-1 bg-line overflow-hidden">
            <span className="m-bar absolute inset-0 origin-left"
              style={{ scale: `${progress} 1`, backgroundColor: event.color ?? 'rgb(var(--ink-body))' }} />
          </span>
          <span className="mt-1.5 flex justify-between text-[11px] text-ink-muted">
            <span>รอบที่แล้ว <span className="tabular-nums">{formatLongDate(prev)}</span></span>
            <span>ผ่านไปแล้ว <span className="font-mono tabular-nums text-ink-body">{Math.round(progress * 100)}%</span> ของรอบ</span>
          </span>
        </span>
      )}
    </button>
  );
}

/** columns shared by the header and every row, so dates and counts line up down the page */
const COLS = 'grid grid-cols-[32px_minmax(0,1fr)_140px_120px_150px] items-center gap-4';

function Row({ row, selected, onEdit }: { row: CountdownRow; selected: boolean; onEdit: () => void }) {
  const { event, status } = row;
  const round = roundLabel(row);
  return (
    <li>
      <button type="button" onClick={onEdit} aria-current={selected || undefined}
        className={`${COLS} w-full text-left px-4 py-2.5 transition-colors ${selected ? 'bg-surface-elevated' : 'bg-surface hover:bg-surface-hover'}`}>
        <IconTile event={event} box="w-8 h-8" size={16} />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-sm font-bold text-ink-display">
            <span className="overflow-x-clip text-ellipsis whitespace-nowrap">{event.title}</span>
            {event.pinned && <Pin className="w-3 h-3 shrink-0 text-ink-muted" aria-label="ปักหมุด" />}
          </span>
          {event.note && <span className="block text-[11px] text-ink-muted overflow-x-clip text-ellipsis whitespace-nowrap">{event.note}</span>}
        </span>
        <span className="text-xs text-ink-body tabular-nums whitespace-nowrap">{formatLongDate(status.target)}</span>
        <span className="flex flex-col items-start gap-0.5 text-[11px] text-ink-muted whitespace-nowrap">
          {event.repeat !== 'none'
            ? <span className="inline-flex items-center gap-1 px-1.5 rounded-pill bg-canvas border border-line text-ink-body"><Repeat className="w-2.5 h-2.5" />{REPEAT_LABEL[event.repeat]}</span>
            : <span>{REPEAT_LABEL.none}</span>}
          {round && <span>{round}</span>}
        </span>
        <DayCount days={status.days} />
      </button>
    </li>
  );
}

function Group({ title, rows, selectedId, onEdit }: { title: string; rows: CountdownRow[]; selectedId: string | null; onEdit: (e: CountdownEvent) => void }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className="flex items-baseline gap-2 px-4 pt-4 pb-1.5 text-[11px] font-black text-ink-body">
        {title}<span className="font-mono tabular-nums font-bold text-ink-muted">{rows.length}</span>
      </h3>
      <ul className="flex flex-col gap-px bg-line border-y border-line">
        {rows.map(r => <Row key={r.event.id} row={r} selected={r.event.id === selectedId} onEdit={() => onEdit(r.event)} />)}
      </ul>
    </section>
  );
}

/** the list panel: one column header, upcoming grouped by how soon, then the past */
function EventTable({ upcoming, past, selectedId, onEdit }: { upcoming: CountdownRow[]; past: CountdownRow[]; selectedId: string | null; onEdit: (e: CountdownEvent) => void }) {
  // buckets are (previous max, max]; starting at -1 puts today (0 days) in the first one
  let from = -1;
  const groups = BUCKETS.map(b => {
    const rows = upcoming.filter(r => r.status.days > from && r.status.days <= b.max);
    from = b.max;
    return { title: b.title, rows };
  });
  return (
    <div className="bg-surface border border-line">
      <div className={`${COLS} px-4 py-2 border-b border-line text-[11px] font-bold text-ink-muted`}>
        <span />
        <span>เหตุการณ์</span>
        <span>วันที่</span>
        <span>ทำซ้ำ</span>
        <span className="text-right">นับวัน</span>
      </div>
      {groups.map(g => <Group key={g.title} title={g.title} rows={g.rows} selectedId={selectedId} onEdit={onEdit} />)}
      <Group title="ผ่านมาแล้ว" rows={past} selectedId={selectedId} onEdit={onEdit} />
    </div>
  );
}

const begin = latestOnly();

const CountdownView = memo(function CountdownView() {
  const today = useToday();
  const { showToast } = useToast();
  const [events, setEvents] = useState<CountdownEvent[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newKey, setNewKey] = useState(0); // bump to clear the add form after a save
  const [layout, setLayout] = useState<Layout>(readLayout);
  const changeLayout = useCallback((l: Layout) => {
    setLayout(l);
    try { localStorage.setItem(STORAGE_KEYS.COUNTDOWN_LAYOUT, l); } catch { /* private window: the choice just isn't remembered */ }
  }, []);

  const load = useCallback(async () => {
    const isCurrent = begin();
    try {
      const rows = await countdownService.getAll();
      if (!isCurrent()) return;
      setEvents(rows);
      setLoadError(null);
    } catch (e) {
      if (isCurrent()) setLoadError(e instanceof Error ? e.message : 'โหลดไม่สำเร็จ');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const { upcoming, past, featured } = useMemo(() => groupCountdowns(events ?? [], today), [events, today]);
  const selected = events?.find(e => e.id === selectedId) ?? null;

  const save = useCallback(async (draft: CountdownDraft): Promise<string | null> => {
    const event: CountdownEvent = { ...draft, id: draft.id ?? crypto.randomUUID() };
    try {
      await countdownService.save(event);
    } catch (e) {
      return e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ';
    }
    await load();
    if (draft.id) setSelectedId(null);
    else setNewKey(k => k + 1);
    showToast(draft.id ? 'บันทึกแล้ว' : `เพิ่ม "${event.title}" แล้ว`, 'success');
    return null;
  }, [load, showToast]);

  const remove = useCallback(async (event: CountdownEvent) => {
    try {
      await countdownService.deleteById(event.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'ลบไม่สำเร็จ', 'error');
      return;
    }
    setSelectedId(null);
    await load();
    showToast(`ลบ "${event.title}" แล้ว`, 'success', {
      label: 'เลิกทำ',
      onClick: () => { void countdownService.save(event).then(load).catch(() => showToast('กู้คืนไม่สำเร็จ', 'error')); },
    });
  }, [load, showToast]);

  const edit = useCallback((e: CountdownEvent) => setSelectedId(e.id), []);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
      <div className="flex flex-col gap-4 min-w-0">
        {loadError && (
          <p role="alert" className="px-4 py-3 text-xs font-bold text-danger tint-danger bg-surface">
            โหลดรายการนับวันไม่ได้: {loadError}
            <button type="button" onClick={() => void load()} className="ml-3 underline">ลองใหม่</button>
          </p>
        )}

        {events === null && !loadError && <p className="py-20 text-center text-sm text-ink-muted">กำลังโหลด…</p>}

        {events && events.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-20 text-center bg-surface border border-line">
            <Hourglass className="w-8 h-8 text-ink-muted" />
            <p className="text-sm font-bold text-ink-display">ยังไม่มีวันที่นับ</p>
            <p className="text-xs text-ink-body max-w-sm">
              เพิ่มวันหมดอายุ วันต่ออายุ หรือวันสำคัญทางขวา แล้วหน้านี้จะนับถอยหลังให้ หรือนับว่าผ่านมากี่วันแล้ว
            </p>
          </div>
        )}

        {featured && <Featured row={featured} today={today} onEdit={() => edit(featured.event)} />}
        {events && events.length > 0 && <YearStrip events={events} today={today} onEdit={edit} />}
        {events && events.length > 0 && (
          <>
            <div className="flex items-center justify-between pt-1">
              <h2 className="text-xs font-black text-ink-display">
                ทุกรายการ <span className="font-mono tabular-nums font-bold text-ink-muted">{events.length}</span>
              </h2>
              <LayoutSwitch value={layout} onChange={changeLayout} />
            </div>
            {layout === 'widget'
              ? <WidgetGrid upcoming={upcoming} past={past} selectedId={selectedId} onEdit={edit} />
              : <EventTable upcoming={upcoming} past={past} selectedId={selectedId} onEdit={edit} />}
          </>
        )}
      </div>

      <div className="sticky top-16">
        {selected ? (
          <CountdownEditor
            key={selected.id}
            initial={selected}
            onSave={save}
            onDelete={() => void remove(selected)}
            onCancel={() => setSelectedId(null)}
          />
        ) : (
          <CountdownEditor key={`new-${newKey}`} initial={emptyDraft(today)} onSave={save} />
        )}
      </div>
    </div>
  );
});

export default CountdownView;
