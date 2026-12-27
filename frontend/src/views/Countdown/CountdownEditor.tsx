import { useId, useState } from 'react';
import { Check, Pin, Plus, Save, X } from 'lucide-react';
import DatePicker from '@/components/ui/DatePicker';
import IconPicker from '@/components/shared/IconPicker';
import FieldError from '@/components/shared/FieldError';
import ConfirmDeleteButton from '@/components/shared/ConfirmDeleteButton';
import ColorPicker from '@/components/shared/ColorPicker';
import { addMonthsClamped, rangeProblem, type CountdownEvent, type CountdownRepeat } from '@/utils/countdown';
import IconBadge from './IconBadge';
import { colorWash, formatLongDate } from './countdownFormat';

const INPUT = 'w-full py-[5px] px-3 text-xs leading-6 border rounded-none outline-hidden focus:ring-1 transition-colors bg-canvas border-line-strong text-ink-display focus:border-accent-ink focus:ring-accent/30';
const INPUT_ERR = 'w-full py-[5px] px-3 text-xs leading-6 border rounded-none outline-hidden focus:ring-1 transition-colors bg-canvas tint-danger text-ink-display focus:ring-danger/30';
const LABEL = 'block text-[11px] font-bold mb-1.5 text-ink-muted';
const DATE_BTN = 'w-full h-9 px-3 text-xs border rounded-none flex items-center justify-between gap-2 font-bold transition-colors outline-hidden bg-canvas border-line-strong text-ink-display hover:border-accent-ink focus:border-accent-ink';

/** 'every' = a job due every N months after it was last done; stored as repeat 'none' + everyMonths */
type Kind = CountdownRepeat | 'every';

const REPEATS: { id: Kind; label: string; hint: string }[] = [
  { id: 'none', label: 'ไม่ซ้ำ', hint: 'นับถึงวันที่เลือกครั้งเดียว เลยแล้วนับว่าผ่านมากี่วัน' },
  { id: 'monthly', label: 'ทุกเดือน', hint: 'เลยวันแล้วนับต่อรอบเดือนถัดไป (31 → วันสุดท้ายของเดือนสั้น)' },
  { id: 'yearly', label: 'ทุกปี', hint: 'วันเกิด วันครบรอบ ต่อประกัน ต่อภาษีรถ' },
  { id: 'every', label: 'กำหนดเอง', hint: '' }, // its hint is the due date, worked out below
];

/** what the picker shows while no colour is chosen (the picker needs a value) */
const NEUTRAL = '#64748B';

/** one-click colours; the picker beside them has the rest */
const QUICK_COLORS = ['#FF7675', '#FF9F43', '#F1C40F', '#2ECC71', '#1ABC9C', '#3498DB', '#A29BFE', '#FD79A8'];

const MAX_MONTHS = 120;

export type CountdownDraft = Omit<CountdownEvent, 'id'> & { id?: string };

export const emptyDraft = (today: string): CountdownDraft => ({ title: '', date: today, repeat: 'none', icon: null, color: null, note: null, pinned: false, everyMonths: null, endDate: null, doneThrough: null, isTask: false });

interface Props {
  /** the event being edited, or a blank draft for a new one; the parent remounts this with a `key` when it switches */
  initial: CountdownDraft;
  today: string;
  onSave: (draft: CountdownDraft) => Promise<string | null>;
  /** save with today as the last-done date (existing every-N-months jobs only) */
  onDone?: (draft: CountdownDraft) => Promise<string | null>;
  onDelete?: () => void;
  onCancel?: () => void;
}

/** Add / edit form beside the list. A failed save keeps what was typed and shows the reason under the form. */
export default function CountdownEditor({ initial, today, onSave, onDone, onDelete, onCancel }: Props) {
  const uid = useId(); // the add form stays mounted behind the edit form, so fixed ids would clash
  const [draft, setDraft] = useState<CountdownDraft>(initial);
  const [kind, setKind] = useState<Kind>(initial.everyMonths ? 'every' : initial.repeat);
  const [months, setMonths] = useState(String(initial.everyMonths ?? 6)); // text, so the box can be empty while typing
  const [monthsError, setMonthsError] = useState<string | null>(null);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = !!initial.id;
  const set = <K extends keyof CountdownDraft>(k: K, v: CountdownDraft[K]) => setDraft(d => ({ ...d, [k]: v }));

  const every = /^\d+$/.test(months) && Number(months) >= 1 && Number(months) <= MAX_MONTHS ? Number(months) : null;

  const canRange = kind === 'none' || kind === 'yearly';
  const endDate = canRange ? draft.endDate : null; // kept in the draft, so switching the repeat back brings it back
  const setDates = (dates: Partial<Pick<CountdownDraft, 'date' | 'endDate'>>) => { setDraft(d => ({ ...d, ...dates })); setRangeError(null); };

  const submit = async (send: Props['onSave'], date = draft.date) => {
    if (!draft.title.trim()) { setTitleError('ใส่ชื่อเหตุการณ์ก่อน'); return; }
    if (kind === 'every' && !every) { setMonthsError(`ใส่จำนวนเดือน 1–${MAX_MONTHS}`); return; }
    const problem = endDate && rangeProblem(date, endDate, kind === 'yearly');
    if (problem) { setRangeError(problem); return; }
    const repeat = kind === 'every' ? 'none' : kind;
    // a mark belongs to the rounds it was made on: other dates or another repeat start clean
    const isTask = repeat !== 'none' && draft.isTask;
    const sameRounds = date === initial.date && endDate === initial.endDate && repeat === initial.repeat;
    setSaving(true);
    setSaveError(null);
    const err = await send({
      ...draft, date, title: draft.title.trim(), note: draft.note?.trim() || null,
      repeat, isTask, doneThrough: isTask && sameRounds ? draft.doneThrough : null, everyMonths: kind === 'every' ? every : null, endDate,
    });
    setSaving(false);
    if (err) setSaveError(err);
  };

  return (
    <form noValidate onSubmit={e => { e.preventDefault(); void submit(onSave); }} className="bg-surface border border-line" aria-label={editing ? 'แก้ไขวันที่นับ' : 'เพิ่มวันที่นับ'}>
      {/* looks like the row being made, and follows the icon, colour and name as they are picked */}
      <div className="flex items-center gap-4 px-5 py-3 bg-surface-hover border-b border-line" style={colorWash(draft.color)}>
        <IconBadge icon={draft.icon} color={draft.color} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[11px] font-bold text-ink-soft">{editing ? 'แก้ไข' : 'เพิ่มวันที่นับ'}</h2>
          <p className="text-sm font-bold text-ink-display overflow-x-clip text-ellipsis whitespace-nowrap">{draft.title.trim() || 'เหตุการณ์ใหม่'}</p>
        </div>
        {onCancel && (
          <button type="button" onClick={onCancel} className="p-1 text-ink-soft hover:text-ink-display" aria-label="ปิดการแก้ไข" title="ปิด">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-4 p-5">
        <div>
          <label htmlFor={`${uid}-title`} className={LABEL}>ชื่อ</label>
          <div className="flex gap-2">
            <IconPicker icon={draft.icon} color={draft.color} onChange={icon => set('icon', icon || null)} />
            <input
              id={`${uid}-title`}
              value={draft.title}
              maxLength={80}
              onChange={e => { set('title', e.target.value); if (titleError) setTitleError(null); }}
              placeholder="เช่น พาสปอร์ตหมดอายุ, ต่อประกันรถ, วันเริ่มงาน"
              aria-invalid={!!titleError}
              aria-describedby={`${uid}-title-err`}
              className={titleError ? INPUT_ERR : INPUT}
            />
          </div>
          <FieldError id={`${uid}-title-err`} message={titleError} />
        </div>

        <div>
          <span className={LABEL}>{kind === 'every' ? 'ทำครั้งล่าสุดเมื่อ' : endDate ? 'วันเริ่ม' : 'วันที่'}</span>
          <DatePicker value={draft.date} onChange={v => setDates({ date: v })} className={DATE_BTN} />
          {canRange && (
            <label className="mt-2 flex items-center gap-2 text-xs font-bold text-ink-body cursor-pointer select-none">
              <input type="checkbox" checked={!!endDate} onChange={e => setDates({ endDate: e.target.checked ? addMonthsClamped(draft.date, 1) : null })} className="accent-[rgb(var(--accent))]" />
              เป็นช่วงหลายวัน
            </label>
          )}
          {endDate && (
            <div className="mt-2">
              <span className={LABEL}>ถึงวันที่</span>
              <DatePicker value={endDate} onChange={v => setDates({ endDate: v })} className={DATE_BTN} />
              <FieldError id={`${uid}-range-err`} message={rangeError} />
            </div>
          )}
        </div>

        <div>
          <span className={LABEL}>สี</span>
          <div className="flex items-center gap-2 h-8">
            {QUICK_COLORS.map(c => (
              <button key={c} type="button" onClick={() => set('color', c)} aria-label={`สี ${c}`} aria-pressed={draft.color?.toUpperCase() === c}
                className="w-5 h-5 shrink-0 rounded-full aria-pressed:ring-2 aria-pressed:ring-ink-display aria-pressed:ring-offset-2 aria-pressed:ring-offset-surface"
                style={{ backgroundColor: c }} />
            ))}
            <ColorPicker color={draft.color ?? NEUTRAL} onChange={c => set('color', c)} />
            {draft.color && (
              <button type="button" onClick={() => set('color', null)} className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted hover:text-ink-display">
                <X className="w-3 h-3" />ไม่ใช้สี
              </button>
            )}
          </div>
        </div>

        <div>
          <span id={`${uid}-repeat`} className={LABEL}>ทำซ้ำ</span>
          <div role="radiogroup" aria-labelledby={`${uid}-repeat`} className="grid grid-cols-4 gap-px bg-line border border-line">
            {REPEATS.map(r => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={kind === r.id}
                onClick={() => { setKind(r.id); setMonthsError(null); setRangeError(null); }}
                className={`py-1.5 text-xs font-bold ${kind === r.id ? 'bg-accent text-on-accent' : 'bg-surface text-ink-body hover:text-ink-display'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
          {kind === 'every' ? (
            <>
              <label className="mt-2 flex items-center gap-2 text-xs font-bold text-ink-body">
                ทุก
                <input
                  type="number" min={1} max={MAX_MONTHS} step={1}
                  value={months}
                  onChange={e => { setMonths(e.target.value); setMonthsError(null); }}
                  aria-invalid={!!monthsError}
                  aria-describedby={`${uid}-months-err`}
                  className={`${monthsError ? INPUT_ERR : INPUT} w-20! font-mono tabular-nums text-right`}
                />
                เดือน
              </label>
              <FieldError id={`${uid}-months-err`} message={monthsError} />
              <p className="mt-1 text-[11px] text-ink-muted">
                {every && <>ครบกำหนด <span className="tabular-nums text-ink-body">{formatLongDate(addMonthsClamped(draft.date, every))}</span> · </>}
                เลยแล้วจะเตือนจนกว่าจะกดทำแล้ว
              </p>
            </>
          ) : (
            <p className="mt-1 text-[11px] text-ink-muted">{endDate
              ? `นับถึงวันเริ่ม แล้วนับวันที่เหลือจนจบช่วง${kind === 'yearly' ? ' จบแล้วนับรอบปีหน้า' : ''}`
              : REPEATS.find(r => r.id === kind)?.hint}</p>
          )}
          {(kind === 'monthly' || kind === 'yearly') && (
            <label className="mt-2 flex items-center gap-2 text-xs font-bold text-ink-body cursor-pointer select-none">
              <input type="checkbox" checked={draft.isTask} onChange={e => set('isTask', e.target.checked)} className="accent-[rgb(var(--accent))]" />
              <span>มีปุ่มทำแล้ว <span className="font-normal text-[11px] text-ink-muted">เช่น จ่ายบัตร ต่อภาษี</span></span>
            </label>
          )}
        </div>

        <div>
          <label htmlFor={`${uid}-note`} className={LABEL}>โน้ต</label>
          <input
            id={`${uid}-note`}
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
          ปักหมุดไว้บนสุด
        </label>

        {onDone && initial.everyMonths && kind === 'every' && (
          <button
            type="button"
            disabled={saving || initial.date === today}
            onClick={() => void submit(onDone, today)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-black bg-accent/10 text-accent-ink hover:bg-accent hover:text-on-accent disabled:opacity-50 disabled:pointer-events-none"
          >
            <Check className="w-4 h-4" />{initial.date === today ? 'วันนี้ทำแล้ว' : 'ทำแล้ววันนี้'}
          </button>
        )}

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
        <FieldError id={`${uid}-save-err`} message={saveError} />
      </div>
    </form>
  );
}
