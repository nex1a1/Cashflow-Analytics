import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { GripVertical } from 'lucide-react';

/** The insertion line on the row under the pointer; put it on every row that gets `row(id)`. */
export const DROP_LINE = 'data-[drop=before]:shadow-[inset_0_2px_0_rgb(var(--accent-ink))] data-[drop=after]:shadow-[inset_0_-2px_0_rgb(var(--accent-ink))]';

/**
 * Re-orders one list by dragging a row's grip, or with ↑ ↓ on the focused grip. Rows of other lists on the page are
 * ignored, so a category can't be dropped into another group. `onReorder` gets every id of this list in its new order.
 */
export function useDragSort(ids: string[], onReorder: (ids: string[]) => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null);
  const refocus = useRef<string | null>(null);

  // moving a row in the DOM drops its focus: give it back, so ↓ ↓ ↓ keeps working
  const order = ids.join('|');
  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    [...document.querySelectorAll<HTMLElement>('[data-grip]')].find(el => el.dataset.grip === id)?.focus();
  }, [order]);

  const end = () => { setDragId(null); setOver(null); };
  const isAfter = (e: DragEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY > r.top + r.height / 2;
  };

  /** spread on the row */
  const row = (id: string) => ({
    'data-drop': dragId && over?.id === id && dragId !== id ? (over.after ? 'after' : 'before') : undefined,
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!dragId) return;
      e.preventDefault();
      const after = isAfter(e);
      if (over?.id !== id || over.after !== after) setOver({ id, after });
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      if (!dragId) return;
      e.preventDefault();
      if (dragId !== id) {
        const next = ids.filter(x => x !== dragId);
        next.splice(next.indexOf(id) + (isAfter(e) ? 1 : 0), 0, dragId);
        if (next.join('|') !== order) onReorder(next);
      }
      end();
    },
  });

  const grip = (id: string, name: string) => {
    const at = ids.indexOf(id);
    return (
      // a span, not a button: Firefox does not start a drag from a button
      <span
        role="button"
        tabIndex={0}
        draggable
        data-grip={id}
        title="ลากเพื่อย้าย หรือกดลูกศรขึ้น/ลง"
        aria-label={`ย้าย ${name} (ลำดับ ${at + 1} จาก ${ids.length}) กดลูกศรขึ้นหรือลง`}
        onDragStart={(e: DragEvent<HTMLElement>) => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', name);
          const el = e.currentTarget.closest('[data-flip-id]');
          if (el) e.dataTransfer.setDragImage(el, 12, 12);
          setDragId(id);
        }}
        onDragEnd={end}
        onKeyDown={(e: KeyboardEvent) => {
          const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
          if (!step) return;
          e.preventDefault();
          if (!ids[at + step]) return;
          const next = [...ids];
          [next[at], next[at + step]] = [next[at + step], next[at]];
          refocus.current = id;
          onReorder(next);
        }}
        className="shrink-0 flex items-center justify-center w-5 h-7 rounded-sm cursor-grab active:cursor-grabbing text-ink-muted hover:text-ink-display"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </span>
    );
  };

  return { row, grip };
}
