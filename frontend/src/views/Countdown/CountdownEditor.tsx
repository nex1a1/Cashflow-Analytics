import { useState } from 'react';
import { Pin, Plus, Save, X } from 'lucide-react';
import DatePicker from '@/components/ui/DatePicker';
import IconPicker from '@/components/shared/IconPicker';
import FieldError from '@/components/shared/FieldError';
import ConfirmDeleteButton from '@/components/shared/ConfirmDeleteButton';
import ColorPicker from '@/views/Settings/components/ColorPicker';
import type { CountdownEvent, CountdownRepeat } from '@/utils/countdown';

const INPUT = 'w-full py-[5px] px-3 text-xs leading-6 border rounded-none outline-hidden focus:ring-1 transition-colors bg-canvas border-line-strong text-ink-display focus:border-accent-ink focus:ring-accent/30';
const INPUT_ERR = 'w-full py-[5px] px-3 text-xs leading-6 border rounded-none outline-hidden focus:ring-1 transition-colors bg-canvas tint-danger text-ink-display focus:ring-danger/30';
const LABEL = 'block text-[11px] font-bold mb-1.5 text-ink-muted';
const DATE_BTN = 'w-full h-9 px-3 text-xs border rounded-none flex items-center justify-between gap-2 font-bold transition-colors outline-hidden bg-canvas border-line-strong text-ink-display hover:border-accent-ink focus:border-accent-ink';

const REPEATS: { id: CountdownRepeat; label: string; hint: string }[] = [
  { id: 'none', label: 'ไม่ซ้ำ', hint: 'นับถึงวันนี้ครั้งเดียว เลยแล้วนับว่าผ่านมากี่วัน' },
  { id: 'monthly', label: 'ทุกเดือน', hint: 'เลยวันแล้วนับต่อรอบเดือนถัดไป (31 → วันสุดท้ายของเดือนสั้น)' },
  { id: 'yearly', label: 'ทุกปี', hint: 'วันเกิด วันครบรอบ ต่อประกัน ต่อภาษีรถ' },
];

/** what the picker shows while no colour is chosen (the picker needs a value) */
const NEUTRAL = '#64748B';

export type CountdownDraft = Omit<CountdownEvent, 'id'> & { id?: string };

export const emptyDraft = (today: string): CountdownDraft => ({ title: '', date: today, repeat: 'none', icon: null, color: null, note: null, pinned: false });

interface Props {
  /** the event being edited, or a blank draft for a new one; the parent remounts this with a `key` when it switches */
  initial: CountdownDraft;
  onSave: (draft: CountdownDraft) => Promise<string | null>;
  onDelete?: () => void;
  onCancel?: () => void;
}

/** Add / edit form beside the list. A failed save keeps what was typed and shows the reason under the form. */
export default function CountdownEditor({ initial, onSave, onDelete, onCancel }: Props) {
  const [draft, setDraft] = useState<CountdownDraft>(initial);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = !!initial.id;
  const set = <K extends keyof CountdownDraft>(k: K, v: CountdownDraft[K]) => setDraft(d => ({ ...d, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) { setTitleError('ใส่ชื่อเหตุการณ์ก่อน'); return; }
    setSaving(true);
    setSaveError(null);
    const err = await onSave({ ...draft, title: draft.title.trim(), note: draft.note?.trim() || null });
    setSaving(false);
    if (err) setSaveError(err);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 p-5 bg-surface border border-line" aria-label={editing ? 'แก้ไขวันที่นับ' : 'เพิ่มวันที่นับ'}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-black text-ink-display">{editing ? 'แก้ไข' : 'เพิ่มวันที่นับ'}</h2>
        {onCancel && (
          <button type="button" onClick={onCancel} className="p-1 text-ink-muted hover:text-ink-display" aria-label="ปิดการแก้ไข" title="ปิด">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div>
        <label htmlFor="cd-title" className={LABEL}>ชื่อ</label>
        <div className="flex gap-2">
          <IconPicker icon={draft.icon} color={draft.color} onChange={icon => set('icon', icon || null)} />
          <input
            id="cd-title"
            value={draft.title}
            maxLength={80}
            onChange={e => { set('title', e.target.value); if (titleError) setTitleError(null); }}
            placeholder="เช่น พาสปอร์ตหมดอายุ, ต่อประกันรถ, วันเริ่มงาน"
            aria-invalid={!!titleError}
            aria-describedby="cd-title-err"
            className={titleError ? INPUT_ERR : INPUT}
          />
        </div>
        <FieldError id="cd-title-err" message={titleError} />
      </div>

      <div>
        <span className={LABEL}>วันที่</span>
        <DatePicker value={draft.date} onChange={v => set('date', v)} className={DATE_BTN} />
      </div>

      <div>
        <span className={LABEL}>สี</span>
        <div className="flex items-center gap-2 h-8">
          <ColorPicker color={draft.color ?? NEUTRAL} onChange={c => set('color', c)} />
          <span className="text-[11px] text-ink-body">{draft.color ? 'ใช้กับไอคอนและแถบข้างแถว' : 'ยังไม่เลือก (สีเทา)'}</span>
          {draft.color && (
            <button type="button" onClick={() => set('color', null)} className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted hover:text-ink-display">
              <X className="w-3 h-3" />ไม่ใช้สี
            </button>
          )}
        </div>
      </div>

      <div>
        <span id="cd-repeat-label" className={LABEL}>ทำซ้ำ</span>
        <div role="radiogroup" aria-labelledby="cd-repeat-label" className="grid grid-cols-3 gap-px bg-line border border-line">
          {REPEATS.map(r => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={draft.repeat === r.id}
              onClick={() => set('repeat', r.id)}
              className={`py-1.5 text-xs font-bold ${draft.repeat === r.id ? 'bg-accent text-on-accent' : 'bg-surface text-ink-body hover:text-ink-display'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-ink-muted">{REPEATS.find(r => r.id === draft.repeat)?.hint}</p>
      </div>

      <div>
        <label htmlFor="cd-note" className={LABEL}>โน้ต</label>
        <input
          id="cd-note"
          value={draft.note ?? ''}
          maxLength={200}
          onChange={e => set('note', e.target.value)}
          placeholder="ไม่บังคับ เช่น เลขกรมธรรม์ ที่ต่ออายุ"
          className={INPUT}
        />
      </div>

      <label className="flex items-center gap-2 text-xs font-bold text-ink-body cursor-pointer select-none">
        <input type="checkbox" checked={draft.pinned} onChange={e => set('pinned', e.target.checked)} className="accent-[rgb(var(--accent))]" />
        <Pin className="w-3.5 h-3.5 text-ink-muted" />
        ปักหมุดไว้เป็นตัวเด่นด้านบน
      </label>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-black bg-accent text-on-accent hover:bg-accent-active disabled:opacity-50"
        >
          {editing ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {saving ? 'กำลังบันทึก…' : editing ? 'บันทึก' : 'เพิ่ม'}
        </button>
        {onDelete && <ConfirmDeleteButton onConfirm={onDelete} tooltip="ลบ" itemLabel={initial.title} />}
      </div>
      <FieldError id="cd-save-err" message={saveError} />
    </form>
  );
}
