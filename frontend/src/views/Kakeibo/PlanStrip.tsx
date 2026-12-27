import { BUDGET_RULES } from '@/constants/budgetRules';
import { formatBaht } from '@/utils/formatters';
import { surplusGoal } from '@/utils/kakeibo';
import DraftField from './DraftField';
import { parseGoal, type MonthPlan } from './plans';
import { pctText } from './split';
import type { FieldDrafts } from './useFieldDrafts';

const FAILED = 'บันทึกไม่สำเร็จ ข้อความยังอยู่ในช่อง ลองอีกครั้ง';

/** ตั้งใจก่อนใช้: เป้าเงินเหลือของช่วงนี้ + เรื่องที่ตั้งใจหนึ่งข้อ (เริ่มจาก "โฟกัส" ที่เขียนไว้ตอนทบทวนช่วงก่อน) */
export default function PlanStrip({ period, unit, plan, intent, prevNext, income, fields, save, onReviewPrev }: {
  period: string;
  unit: string;
  plan: MonthPlan;
  /** เรื่องที่ตั้งใจที่ใช้อยู่: ที่เขียนเอง หรือโฟกัสจากช่วงก่อน */ intent: string;
  /** "อะไรที่ปรับได้" ของช่วงก่อน */ prevNext?: string;
  /** satang รายรับที่ใช้คิดเป้า */ income: number;
  fields: FieldDrafts;
  save: (patch: (current: MonthPlan) => MonthPlan) => Promise<boolean>;
  /** มีเมื่อช่วงก่อนเพิ่งจบและยังไม่ได้ทบทวน */ onReviewPrev?: () => void;
}) {
  const write = (patch: (current: MonthPlan) => MonthPlan) => save(patch).then((ok) => (ok ? null : FAILED));
  const box = 'bg-surface-elevated px-2 py-1';
  return (
    <section aria-label={`แผน${unit}นี้`} data-plan-strip className="grid grid-cols-[auto_minmax(0,1fr)] gap-px bg-line border border-line">
      <div className="flex flex-col gap-1 px-4 py-2 bg-surface">
        <div className="flex items-start gap-2">
          <span className="py-1 text-[13px] font-bold text-ink-body">{unit}นี้อยากเหลือเก็บ</span>
          <span className="w-32">
            <DraftField
              id={`${period}:goal`}
              label={`เป้าเงินเหลือของ${unit}นี้ (บาท)`}
              numeric
              maxLength={15}
              fields={fields}
              stored={plan.goal === undefined ? '' : (plan.goal / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}
              placeholder={income > 0 ? (surplusGoal(income) / 100).toLocaleString('en-US', { maximumFractionDigits: 0 }) : '0'}
              className={`${box} text-right text-[13px] font-mono tabular-nums`}
              write={(text) => {
                const goal = parseGoal(text);
                return goal === null ? Promise.resolve('ใส่เป็นจำนวนเงิน เช่น 5000') : write((p) => ({ ...p, goal }));
              }}
            />
          </span>
          <span className="py-1 text-[13px] text-ink-body">บาท</span>
        </div>
        <span className="text-[11px] text-ink-muted">
          {plan.goal === undefined
            ? `ยังไม่ได้ตั้งเอง ใช้ ${BUDGET_RULES.surplus.min}% ของรายรับ`
            : income > 0 ? `ตั้งเอง · ${pctText(Math.round((plan.goal / income) * 100))} ของรายรับ ${formatBaht(income / 100)}` : 'ตั้งเอง'}
        </span>
      </div>
      <div className="flex flex-col gap-1 px-4 py-2 bg-surface">
        <div className="flex items-start gap-2">
          <span className="shrink-0 py-1 text-[13px] font-bold text-ink-body">ตั้งใจหนึ่งข้อ</span>
          <DraftField
            id={`${period}:intent`}
            label={`เรื่องที่ตั้งใจของ${unit}นี้`}
            maxLength={500}
            fields={fields}
            stored={intent}
            placeholder="เช่น ทำกับข้าวเองสัปดาห์ละ 3 วัน"
            className={`${box} text-[13px] leading-snug`}
            write={(text) => write((p) => ({ ...p, intent: text }))}
          />
          {onReviewPrev && (
            <button onClick={onReviewPrev} className="shrink-0 px-2 py-1 text-[11px] font-bold bg-accent/10 text-accent-ink hover:bg-accent hover:text-on-accent">ทบทวน{unit}ก่อน</button>
          )}
        </div>
        <p className="text-[11px] leading-snug text-ink-muted wrap-break-word">
          {prevNext ? <><span className="font-bold">{unit}ก่อนอยากปรับ</span> <span className="text-ink-body">{prevNext}</span></>
            : plan.intent === undefined && intent ? `มาจากที่เขียนไว้ตอนทบทวน${unit}ก่อน` : `จะถามตอนทบทวนท้าย${unit}ว่าทำได้ไหม`}
        </p>
      </div>
    </section>
  );
}
