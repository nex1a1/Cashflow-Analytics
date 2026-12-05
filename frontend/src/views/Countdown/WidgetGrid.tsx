import { memo, type CSSProperties } from 'react';
import { Pin, Repeat } from 'lucide-react';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { readable } from '@/constants/theme';
import type { CountdownEvent, CountdownRow } from '@/utils/countdown';
import { formatLongDate, roundLabel } from './countdownFormat';

/** upcoming within this many days reads as "soon" (caution amber); today itself is the accent */
export const SOON_DAYS = 7;

export const countTone = (days: number) =>
  days === 0 ? 'text-accent-ink' : days < 0 ? 'text-ink-body' : days <= SOON_DAYS ? 'text-warn' : 'text-ink-display';

/**
 * Colour on a tile means urgency, not the event: today gets the accent, upcoming within SOON_DAYS a warn border,
 * everything else stays a plain surface. The event's own colour lives only in its icon plate.
 */
export const urgencyBorder = (days: number): { className: string; style?: CSSProperties } =>
  days === 0 ? { className: 'tint-border', style: { ['--tint-border-color' as string]: 'rgb(var(--accent))' } }
    : days > 0 && days <= SOON_DAYS ? { className: 'tint-border', style: { ['--tint-border-color' as string]: 'rgb(var(--warn))' } }
      : { className: 'border-line' };

/** big icon plate: the colour at low strength behind a glyph inked in the colour itself (made readable) */
export function IconPlate({ event, box, size, onAccent = false }: { event: CountdownEvent; box: string; size: number; onAccent?: boolean }) {
  const c = event.color;
  if (onAccent) {
    return (
      <span className={`shrink-0 ${box} flex items-center justify-center border tint-border bg-on-accent/15`}
        style={{ ['--tint-border-color' as string]: 'rgb(var(--on-accent) / 0.35)' }}>
        <CategoryGlyph icon={event.icon ?? 'calendar'} color="rgb(var(--on-accent))" size={size} />
      </span>
    );
  }
  return (
    <span className={`shrink-0 ${box} flex items-center justify-center border ${c ? 'tint-border' : 'border-line bg-canvas'}`}
      style={c ? { ['--tint-border-color' as string]: `${c}59`, backgroundColor: `${c}2e` } : undefined}>
      <CategoryGlyph icon={event.icon ?? 'calendar'} color={c ? readable(c, 'surface-elevated') : null} size={size} />
    </span>
  );
}

/**
 * One square, flat tile: the event's colour inks only the icon plate, the title sits under it, and the day count
 * anchors the bottom-left. Today's tile is a solid accent fill; the next SOON_DAYS get a warn border.
 */
function Widget({ row, selected, onEdit }: { row: CountdownRow; selected: boolean; onEdit: () => void }) {
  const { event, status } = row;
  const isToday = status.days === 0;
  const round = roundLabel(row);
  const label = `${event.title} · ${formatLongDate(status.target)} · ${isToday ? 'วันนี้' : status.days > 0 ? `อีก ${status.days} วัน` : `ผ่านมา ${-status.days} วัน`}`;
  const edge = urgencyBorder(status.days);
  const body = isToday ? 'text-on-accent/85' : 'text-ink-body';
  const muted = isToday ? 'text-on-accent/70' : 'text-ink-muted';

  return (
    <li className="aspect-square">
      <button type="button" onClick={onEdit} aria-label={`แก้ไข ${label}`} aria-current={selected || undefined}
        style={edge.style}
        className={`h-full w-full flex flex-col p-3.5 text-left border ${edge.className} transition-colors overflow-x-clip ${
          isToday ? 'bg-accent hover:bg-accent-active' : 'bg-surface hover:bg-surface-hover'} ${
          selected ? `outline-2 -outline-offset-2 ${isToday ? 'outline-on-accent' : 'outline-accent-ink'}` : ''}`}>
        <span className="flex items-start justify-between gap-2">
          <IconPlate event={event} box="w-12 h-12" size={26} onAccent={isToday} />
          <span className={`flex items-center gap-1.5 pt-0.5 ${muted}`}>
            {event.repeat !== 'none' && <Repeat className="w-3.5 h-3.5" aria-label={event.repeat === 'yearly' ? 'ทุกปี' : 'ทุกเดือน'} />}
            {event.pinned && <Pin className="w-3.5 h-3.5" aria-label="ปักหมุด" />}
          </span>
        </span>

        {/* two lines max; leading-normal leaves room for Thai vowels and tone marks above and below */}
        <span className={`mt-2.5 text-[13px] font-bold leading-normal line-clamp-2 ${isToday ? 'text-on-accent' : 'text-ink-display'}`}>{event.title}</span>

        <span className="mt-auto flex flex-col">
          {isToday ? (
            <span className="text-4xl font-black leading-none text-on-accent">วันนี้</span>
          ) : (
            <span className="inline-flex items-baseline gap-1.5">
              <span className="text-[11px] font-bold text-ink-body">{status.days > 0 ? 'อีก' : 'ผ่านมา'}</span>
              <span className={`font-mono tabular-nums font-black tracking-tight leading-none text-[44px] ${countTone(status.days)}`}>
                {Math.abs(status.days).toLocaleString('th-TH')}
              </span>
              <span className="text-xs font-bold text-ink-body">วัน</span>
            </span>
          )}
          <span className={`mt-1.5 text-[11px] leading-tight whitespace-nowrap overflow-x-clip text-ellipsis ${body}`}>
            <span className="tabular-nums">{formatLongDate(status.target)}</span>
            {round && <span className={muted}> · {round}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

function Block({ title, rows, selectedId, onEdit }: { title: string; rows: CountdownRow[]; selectedId: string | null; onEdit: (e: CountdownEvent) => void }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className="flex items-baseline gap-2 mb-2 text-[11px] font-black text-ink-body">
        {title}<span className="font-mono tabular-nums font-bold text-ink-muted">{rows.length}</span>
      </h3>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3">
        {rows.map(r => <Widget key={r.event.id} row={r} selected={r.event.id === selectedId} onEdit={() => onEdit(r.event)} />)}
      </ul>
    </section>
  );
}

/** square widgets, upcoming first (nearest first), then the past */
const WidgetGrid = memo(function WidgetGrid({ upcoming, past, selectedId, onEdit }: {
  upcoming: CountdownRow[]; past: CountdownRow[]; selectedId: string | null; onEdit: (e: CountdownEvent) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <Block title="กำลังจะถึง" rows={upcoming} selectedId={selectedId} onEdit={onEdit} />
      <Block title="ผ่านมาแล้ว" rows={past} selectedId={selectedId} onEdit={onEdit} />
    </div>
  );
});

export default WidgetGrid;
