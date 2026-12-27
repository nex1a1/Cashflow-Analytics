import FieldError from '@/components/shared/FieldError';
import type { FieldDrafts } from './useFieldDrafts';

/** ช่องเขียนบรรทัดเดียว (ยาวแล้วขึ้นบรรทัดใหม่เอง) บันทึกตอนออกจากช่องหรือกด Enter */
export default function DraftField({ id, label, stored, write, fields, placeholder, maxLength, numeric = false, className = '' }: {
  id: string; label: string; stored: string; write: (value: string) => Promise<string | null>; fields: FieldDrafts;
  placeholder?: string; maxLength: number; /** จำนวนเงิน */ numeric?: boolean; className?: string;
}) {
  const error = fields.errors[id];
  const props = {
    value: fields.drafts[id] ?? stored,
    placeholder,
    maxLength,
    'aria-label': label,
    'aria-invalid': !!error,
    'aria-describedby': error ? `${id}-error` : undefined,
    onBlur: () => fields.commit(id, stored, write),
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); }
    },
    className: `w-full rounded-input text-ink-display placeholder:text-ink-muted ${className}`,
  };
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      {numeric
        ? <input type="text" inputMode="decimal" {...props} onChange={(e) => fields.change(id, e.currentTarget.value)} />
        : <textarea rows={1} {...props} className={`${props.className} block resize-none field-sizing-content`} onChange={(e) => fields.change(id, e.currentTarget.value)} />}
      {fields.saved[id] && <span role="status" className="sr-only">บันทึกแล้ว</span>}
      <FieldError id={`${id}-error`} message={error} />
    </span>
  );
}
