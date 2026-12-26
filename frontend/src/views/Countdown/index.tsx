import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Hourglass } from 'lucide-react';
import { countdownService } from '@/services/api';
import { useToast } from '@/context/ToastContext';
import useToday from '@/hooks/useToday';
import { latestOnly } from '@/utils/latestOnly';
import { groupCountdowns, type CountdownEvent } from '@/utils/countdown';
import CountdownEditor, { emptyDraft, type CountdownDraft } from './CountdownEditor';
import Timeline from './Timeline';

const begin = latestOnly();

const CountdownView = memo(function CountdownView() {
  const today = useToday();
  const { showToast } = useToast();
  const [events, setEvents] = useState<CountdownEvent[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newKey, setNewKey] = useState(0); // bump to clear the add form after a save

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

  const groups = useMemo(() => groupCountdowns(events ?? [], today), [events, today]);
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

  /** saves the event with today as the last-done date; the undo puts the old date back only if nothing changed it since */
  const markDone = useCallback(async (draft: CountdownDraft, lastDone: string): Promise<string | null> => {
    const event: CountdownEvent = { ...draft, id: draft.id! };
    try {
      await countdownService.save(event);
    } catch (e) {
      return e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ';
    }
    await load();
    setSelectedId(id => (id === event.id ? null : id)); // from a row, another event may be open in the form
    const undo = async () => {
      const now = (await countdownService.getAll()).find(e => e.id === event.id);
      if (now?.date === event.date) await countdownService.save({ ...now, date: lastDone });
      await load();
    };
    showToast(`ทำ "${event.title}" แล้ว เริ่มนับรอบใหม่`, 'success', {
      label: 'เลิกทำ',
      onClick: () => { void undo().catch(() => showToast('ย้อนกลับไม่สำเร็จ', 'error')); },
    });
    return null;
  }, [load, showToast]);

  const doneFromRow = useCallback((e: CountdownEvent) => {
    void markDone({ ...e, date: today }, e.date).then(err => { if (err) showToast(err, 'error'); });
  }, [markDone, showToast, today]);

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

        {events && events.length > 0 && <Timeline groups={groups} today={today} selectedId={selectedId} onEdit={edit} onDone={doneFromRow} />}
      </div>

      <div className="sticky top-16">
        {selected && (
          <CountdownEditor
            key={selected.id}
            initial={selected}
            today={today}
            onSave={save}
            onDone={draft => markDone(draft, selected.date)}
            onDelete={() => void remove(selected)}
            onCancel={() => setSelectedId(null)}
          />
        )}
        {/* hidden, not unmounted, while editing: a half-typed new event survives a click on another one */}
        <div className={selected ? 'hidden' : undefined}>
          <CountdownEditor key={`new-${newKey}`} initial={emptyDraft(today)} today={today} onSave={save} />
        </div>
      </div>
    </div>
  );
});

export default CountdownView;
