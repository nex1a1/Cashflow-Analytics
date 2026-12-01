import { memo } from 'react';
import { Pin, Repeat } from 'lucide-react';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { readable } from '@/constants/theme';
import type { CountdownEvent, CountdownRow } from '@/utils/countdown';
import { formatLongDate, roundLabel } from './countdownFormat';

/** upcoming within this many days reads as "soon" (caution amber); today itself is the accent */
export const SOON_DAYS = 7;

export const countTone = (days: number) =>
  days === 0 ? 'text-accent-ink' : days < 0 ? 'text-ink-body' : days <= SOON_DAYS ? 'text-warn' : 'text-ink-display';

/** the event's colour as a soft wash from the top-left corner; neutral events get a faint light wash */
export const tileWash = (c: string | null) =>
  c ? `linear-gradient(155deg, ${c}4d 0%, ${c}1f 40%, ${c}00 78%)` : 'linear-gradient(155deg, rgb(var(--overlay) / 0.07) 0%, rgb(var(--overlay) / 0) 60%)';

/** big icon plate: the colour at low strength behind a glyph inked in the colour itself (made readable) */
export function IconPlate({ event, box, size }: { event: CountdownEvent; box: string; size: number }) {
  const c = event.color;
  return (
    <span className={`shrink-0 ${box} flex items-center justify-center border ${c ? 'tint-border' : 'border-line bg-canvas'}`}
      style={c ? { ['--tint-border-color' as string]: `${c}59`, backgroundColor: `${c}2e` } : undefined}>
      <CategoryGlyph icon={event.icon ?? 'calendar'} color={c ? readable(c, 'surface-elevated') : null} size={size} />
    </span>
  );
}

/**
 * One square, dark phone-widget style: the event's colour washes down from the corner and inks a large icon plate,
 * the title sits under it, and the day count anchors the bottom-left.
 */
function Widget({ row, selected, onEdit }: { row: CountdownRow; selected: boolean; onEdit: () => void }) {
  const { event, status } = row;
  const c = event.color;
  const round = roundLabel(row);
  const label = `${event.title} · ${formatLongDate(status.target)} · ${status.days === 0 ? 'วันนี้' : status.days > 0 ? `อีก ${status.days} วัน` : `ผ่านมา ${-status.days} วัน`}`;

  return (
    <li className="aspect-square">
      <button type="button" onClick={onEdit} aria-label={`แก้ไข ${label}`} aria-current={selected || undefined}
        style={{ backgroundImage: tileWash(c), ...(c ? { ['--tint-border-color' as string]: `${c}40` } : {}) }}
        className={`h-full w-full flex flex-col p-3.5 text-left bg-surface hover:bg-surface-hover border ${c ? 'tint-border' : 'border-line'} transition-colors overflow-x-clip ${
          selected ? 'outline-2 -outline-offset-2 outline-accent-ink' : ''}`}>
        <span className="flex items-start justify-between gap-2">
          <IconPlate event={event} box="w-12 h-12" size={26} />
          <span className="flex items-center gap-1.5 pt-0.5 text-ink-muted">
            {event.repeat !== 'none' && <Repeat className="w-3.5 h-3.5" aria-label={event.repeat === 'yearly' ? 'ทุกปี' : 'ทุกเดือน'} />}
            {event.pinned && <Pin className="w-3.5 h-3.5" aria-label="ปักหมุด" />}
          </span>
        </span>

        {/* two lines max; leading-normal leaves room for Thai vowels and tone marks above and below */}
        <span className="mt-2.5 text-[13px] font-bold leading-normal text-ink-display line-clamp-2">{event.title}</span>

        <span className="mt-auto flex flex-col">
          {status.days === 0 ? (
            <span className="text-4xl font-black leading-none text-accent-ink">วันนี้</span>
          ) : (
            <span className="inline-flex items-baseline gap-1.5">
              <span className="text-[11px] font-bold text-ink-body">{status.days > 0 ? 'อีก' : 'ผ่านมา'}</span>
              <span className={`font-mono tabular-nums font-black tracking-tight leading-none text-[44px] ${countTone(status.days)}`}>
                {Math.abs(status.days).toLocaleString('th-TH')}
              </span>
              <span className="text-xs font-bold text-ink-body">วัน</span>
            </span>
          )}
          <span className="mt-1.5 text-[11px] text-ink-body leading-tight whitespace-nowrap overflow-x-clip text-ellipsis">
            <span className="tabular-nums">{formatLongDate(status.target)}</span>
            {round && <span className="text-ink-muted"> · {round}</span>}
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
