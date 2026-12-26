import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import FieldError from '@/components/shared/FieldError';

export interface NameInputProps {
  value: string;
  /** return `false` (or reject) when the save failed: the typed text stays and an error shows under the field */
  onSave: (value: string) => unknown;
  /** what the field names, for screen readers ("ชื่อหมวดหมู่ กาแฟ") */
  label: string;
  /** shown for a blank name, which is never saved */
  requiredMessage: string;
  /** a reason to think twice about this new name: it is then saved only after "ใช้ชื่อใหม่" */
  warn?: (next: string) => string | null;
  isNew?: boolean;
  placeholder?: string;
  className?: string;
}

const CHOICE = 'px-2 py-0.5 border border-line-strong rounded-sm bg-canvas text-[11px] font-bold text-ink-display hover:bg-surface-hover cursor-pointer';

/** A name that reads as text and becomes a box on hover or focus. Saved with Enter or on leaving the field, Esc puts it back. */
export default function NameInput({ value, onSave, label, requiredMessage, warn, isNew = false, placeholder, className = '' }: NameInputProps) {
  // null = showing the saved name. The ref mirrors it: Esc and Enter blur the field before React re-renders.
  const [draft, setDraftState] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const savingRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const [question, setQuestion] = useState<string | null>(null);
  const id = useId();

  const setDraft = (v: string | null) => {
    draftRef.current = v;
    setDraftState(v);
    setFailed(false);
    setQuestion(null);
  };

  useEffect(() => {
    if (!isNew) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [isNew]);

  /** false = the field still needs an answer (a warning to confirm) */
  const commit = async (confirmed = false) => {
    const typed = draftRef.current;
    if (typed === null || typed === savingRef.current) return;
    const next = typed.trim();
    if (next === '') return;
    if (next === value) { setDraft(null); return; }
    const reason = confirmed ? null : warn?.(next) ?? null;
    if (reason) { setQuestion(reason); return; }
    setQuestion(null);
    savingRef.current = typed;
    let ok: unknown;
    try { ok = await onSave(next); } catch { ok = false; }
    savingRef.current = null;
    if (draftRef.current !== typed) return; // typed on meanwhile: that text is still to be saved
    if (ok === false) setFailed(true); else setDraft(null);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && draftRef.current?.trim() !== '') {
      inputRef.current?.blur(); // the blur saves
    } else if (e.key === 'Escape' && draftRef.current !== null) {
      e.stopPropagation();
      setDraft(null);
    }
  };

  const blank = draft !== null && draft.trim() === '';
  const error = blank ? requiredMessage : failed ? 'บันทึกไม่สำเร็จ ลองอีกครั้ง' : null;

  return (
    <div className="flex-1 min-w-0">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={draft ?? value}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => { if (draftRef.current?.trim() === '') setDraft(null); else void commit(); }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : question ? `${id}-question` : undefined}
          className={`amount-input peer w-full px-2 py-[2px] border rounded-sm text-[13px] leading-6 text-ink-display placeholder-ink-muted text-ellipsis outline-hidden bg-transparent hover:bg-canvas focus:bg-canvas ${
            error ? 'tint-danger bg-canvas' : draft !== null ? 'border-line bg-canvas' : 'tint-border [--tint-border-color:transparent] hover:[--tint-border-color:rgb(var(--line-strong))]'
          } ${className}`}
        />
        {draft !== null && !error && !question && (
          <span aria-hidden className="absolute right-1.5 inset-y-0 hidden peer-focus:flex items-center pl-2 bg-canvas my-px text-[11px] text-ink-muted pointer-events-none">Enter บันทึก · Esc คืนเดิม</span>
        )}
      </div>
      <FieldError id={`${id}-error`} message={error} />
      {question && (
        <div id={`${id}-question`} role="alert" className="mt-1 mb-1 flex flex-wrap items-center gap-1.5 text-[11px] leading-relaxed text-ink-body">
          <span className="basis-full flex items-start gap-1"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-warn" />{question}</span>
          <button type="button" className={CHOICE} onClick={() => setDraft(null)}>ใช้ชื่อเดิม</button>
          <button type="button" className={CHOICE} onClick={() => void commit(true)}>ใช้ชื่อใหม่</button>
        </div>
      )}
    </div>
  );
}
