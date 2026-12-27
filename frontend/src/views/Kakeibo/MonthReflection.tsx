import { memo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import FieldError from '@/components/shared/FieldError';
import { CYCLE_PREFIX, isCyclePeriod, isSingleUnitPeriod, shiftMonth, stripCycle } from '@/utils/payCycle';
import { formatBaht } from '@/utils/formatters';
import type { GoalVerdict } from '@/utils/kakeibo';
import { useAppFilter } from '@/context/AppFilterContext';
import { toggleCls } from './Panel';
import type { Kept } from './plans';
import useFieldDrafts from './useFieldDrafts';

export interface Reflection { good?: string; next?: string; focus?: string }
export type Reflections = Record<string, Reflection>;

/** settings.month_reflections = { [period]: { good, next, focus } } — key คือ filterPeriod ของเดือน/รอบเดียว ('2026-10' หรือ 'cycle:2026-10') */
export const parseReflections = (raw: unknown): Reflections => {
  const out: Reflections = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [period, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const e = entry as Record<string, unknown>;
    const r: Reflection = {};
    for (const f of ['good', 'next', 'focus'] as const) if (typeof e[f] === 'string') r[f] = e[f] as string;
    out[period] = r;
  }
  return out;
};

export const previousPeriod = (period: string): string =>
  (isCyclePeriod(period) ? CYCLE_PREFIX : '') + shiftMonth(stripCycle(period), -1);

const FIELDS = [
  { key: 'good', label: 'อะไรที่ทำได้ดี' },
  { key: 'next', label: 'อะไรที่ปรับได้' },
  { key: 'focus', label: 'เดือนหน้าโฟกัสอะไร' },
] as const;

const KEPT: readonly { value: Kept; label: string }[] = [
  { value: 'yes', label: 'ทำได้' }, { value: 'partly', label: 'ได้บางส่วน' }, { value: 'no', label: 'ยังไม่ได้' },
];

export interface Review {
  /** ตั้งใจเก็บ / เหลือจริง (satang) */ goal: number; ownGoal: boolean; left: number; verdict: GoalVerdict | null; closed: boolean;
  intent: string; kept?: Kept; onKept: (kept: Kept | undefined) => Promise<boolean>;
  weekNotes: { label: string; text: string }[];
}

const baht = (satang: number) => formatBaht(satang / 100);
const VERDICT: Record<GoalVerdict, { label: string; tone: string }> = {
  met: { label: 'ถึงเป้า', tone: 'text-income' }, short: { label: 'ต่ำกว่าเป้า', tone: 'text-warn' }, deficit: { label: 'ขาดดุล', tone: 'text-danger' },
};

/** ทบทวนท้ายเดือนแบบ Kakeibo — แสดงเฉพาะตอนดูเดือนเดียว/รอบเดียว: เทียบกับที่ตั้งใจไว้ก่อน แล้วค่อยเขียน */
const MonthReflection = memo(function MonthReflection({ all, update, hints = [], due = false, review }: {
  all: Reflections;
  update: (fn: (current: Reflections) => Reflections) => Promise<boolean>;
  /** ข้อสังเกตจากตัวเลข (reflectionHints) ไว้เป็นวัตถุดิบตอนเขียน */ hints?: string[];
  /** ถึงเวลาทบทวน (isReviewTime): เปิดให้เอง */ due?: boolean;
  review?: Review;
}) {
  const { filterPeriod, getFilterLabel } = useAppFilter();
  const { drafts, errors, saved, change, commit } = useFieldDrafts();
  // ผู้ใช้เปิด/หุบเองต่อช่วง; ยังไม่ได้กด = เปิดเมื่อถึงเวลาทบทวน
  const [openBy, setOpenBy] = useState<Record<string, boolean>>({});
  const [keptFailed, setKeptFailed] = useState<string | null>(null);
  if (!isSingleUnitPeriod(filterPeriod)) return null;

  const current = all[filterPeriod] ?? {};
  const hasError = Object.keys(errors).some((k) => k.startsWith(`${filterPeriod}:`));
  const unit = isCyclePeriod(filterPeriod) ? 'รอบ' : 'เดือน';
  const open = openBy[filterPeriod] ?? due;
  // บันทึกพลาด: เปิดค้างไว้ ข้อความที่พิมพ์และคำเตือนต้องไม่หายไปจากตา (กดซ่อนแล้วช่องจะ blur → บันทึกก่อนหุบ)
  const expanded = open || hasError;
  const filled = FIELDS.filter(({ key }) => !!current[key]).length;
  const write = (field: keyof Reflection) => async (value: string) =>
    (await update((all) => ({ ...all, [filterPeriod]: { ...all[filterPeriod], [field]: value } }))) ? null : 'failed';

  return (
    <section aria-label={`ทบทวน${unit}`} className="border border-line bg-surface">
      <h2 className="border-b border-line text-[11px] font-black text-ink-muted">
        <button
          type="button"
          data-reflection-toggle
          onClick={() => setOpenBy((m) => ({ ...m, [filterPeriod]: !open }))}
          aria-expanded={expanded}
          disabled={hasError}
          className="flex w-full items-center gap-2 px-4 py-1.5 text-left hover:bg-surface-elevated disabled:cursor-default"
        >
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          <span>ทบทวน · {getFilterLabel(filterPeriod)}</span>
          <span className="ml-auto font-bold">
            {expanded ? 'ซ่อน' : filled > 0 ? `เขียนแล้ว ${filled}/${FIELDS.length} · เปิดเขียน` : 'เปิดเขียน'}
          </span>
        </button>
      </h2>
      {expanded && review && (
        <div data-review className="flex flex-col gap-2 px-4 py-3 border-b border-line text-[13px] text-ink-body">
          <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <span>{review.ownGoal ? 'ตั้งใจเก็บ' : 'เป้าเก็บ (ยังไม่ได้ตั้งเอง)'} <span className="font-mono tabular-nums font-bold text-ink-display">{baht(review.goal)}</span></span>
            <span>{review.closed ? 'เหลือจริง' : 'ตามแผนจะเหลือ'} <span className="font-mono tabular-nums font-bold text-ink-display">{baht(review.left)}</span></span>
            {review.verdict && <span className={`font-bold ${VERDICT[review.verdict].tone}`}>{VERDICT[review.verdict].label}</span>}
          </p>
          {review.intent && (
            <div role="group" aria-label="ทำตามที่ตั้งใจได้ไหม" className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 wrap-break-word">ตั้งใจไว้ว่า <span className="text-ink-display">{review.intent}</span></span>
              <span className="flex gap-1">
                {KEPT.map(({ value, label }) => (
                  <button
                    key={value}
                    aria-pressed={review.kept === value}
                    onClick={async () => setKeptFailed((await review.onKept(review.kept === value ? undefined : value)) ? null : filterPeriod)}
                    className={toggleCls(review.kept === value)}
                  >{label}</button>
                ))}
              </span>
              {keptFailed === filterPeriod && <FieldError id="kept-error" message="บันทึกไม่สำเร็จ ลองอีกครั้ง" />}
            </div>
          )}
          {review.weekNotes.length > 0 && (
            <dl data-week-notes className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 leading-snug">
              {review.weekNotes.map((w) => (
                <div key={w.label} className="contents"><dt className="text-[11px] font-bold text-ink-muted">{w.label}</dt><dd className="text-ink-display wrap-break-word">{w.text}</dd></div>
              ))}
            </dl>
          )}
        </div>
      )}
      {expanded && hints.length > 0 && (
        <div data-hints className="flex flex-col gap-0.5 px-4 py-2 border-b border-line">
          <span className="text-[11px] font-black text-ink-muted">ข้อสังเกตจากตัวเลข</span>
          <ul className="flex flex-wrap gap-x-5 gap-y-0.5 text-[13px] leading-snug text-ink-body">
            {hints.map((h) => <li key={h}>{h}</li>)}
          </ul>
        </div>
      )}
      {expanded && <div className="grid grid-cols-3 gap-4 px-4 py-3">
        {FIELDS.map(({ key, label }) => {
          const id = `${filterPeriod}:${key}`;
          return (
          <label key={key} className="flex flex-col gap-1 text-[11px] font-bold text-ink-muted">
            <span className="flex items-baseline justify-between gap-2">
              {label.replace('เดือน', unit)}
              {saved[id] && <span role="status" className="font-normal text-income">บันทึกแล้ว</span>}
            </span>
            <textarea
              value={drafts[id] ?? current[key] ?? ''}
              onChange={(e) => change(id, e.currentTarget.value)}
              maxLength={500}
              rows={4}
              onBlur={() => commit(id, current[key] ?? '', write(key))}
              aria-invalid={!!errors[id]}
              aria-describedby={errors[id] ? 'reflection-error' : undefined}
              className="min-h-24 resize-y bg-surface-elevated px-3 py-2 text-sm leading-relaxed font-normal text-ink-display"
            />
          </label>
          );
        })}
      </div>}
      {hasError && <div className="px-4 pb-3"><FieldError id="reflection-error" message="บันทึกไม่สำเร็จ ข้อความยังอยู่ในช่อง ลองอีกครั้ง" /></div>}
    </section>
  );
});

export default MonthReflection;
