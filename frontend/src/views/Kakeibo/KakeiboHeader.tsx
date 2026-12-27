import { memo } from 'react';
import { Target } from 'lucide-react';
import { BUDGET_RULES } from '@/constants/budgetRules';
import { formatBaht, formatThaiDayMonth as day } from '@/utils/formatters';
import { periodResult, safeToSpend, type GoalVerdict, type KakeiboSummary } from '@/utils/kakeibo';
import { pctText } from './split';

const baht = (satang: number) => formatBaht(satang / 100);

// แดงเฉพาะขาดดุล; ต่ำกว่าเป้าแต่ยังเหลือเป็นส้ม
const VERDICT: Record<GoalVerdict, { label: string; sign: string; tone: string }> = {
  met: { label: 'ถึงเป้า', sign: 'เกินเป้า', tone: 'text-income' },
  short: { label: 'ต่ำกว่าเป้า', sign: 'ขาดอีก', tone: 'text-warn' },
  deficit: { label: 'ขาดดุล', sign: 'ขาด', tone: 'text-danger' },
};

interface Props {
  periodLabel: string;
  summary: KakeiboSummary;
  /** เฉพาะรายการที่เกิดขึ้นแล้วถึงวันนี้ */
  actual: KakeiboSummary;
  incomeSources: number;
  /** รอบเงินเดือน: periodLabel มีช่วงวันที่อยู่แล้ว */
  cycle: boolean;
  today: string;
  /** เป้าเงินเหลือที่ตั้งเองของช่วงนี้ (satang) */
  ownGoal?: number;
}

/** หัวกระดาษ: คำตอบก่อน (ถึงเป้าไหม) แล้วค่อยตัวเลขที่ประกอบคำตอบ — คำตัดสินหักรายจ่ายที่ลงล่วงหน้าแล้ว แต่นับเฉพาะรายรับที่เข้าแล้ว (เงินรอเข้าบอกแยก) */
const KakeiboHeader = memo(function KakeiboHeader({ periodLabel, summary: s, actual, incomeSources, cycle, today, ownGoal }: Props) {
  const plannedExpense = s.expense - actual.expense;
  const pendingIncome = s.income - actual.income;
  const hasPlan = plannedExpense !== 0 || pendingIncome !== 0;
  const closed = today > s.end;
  const { income, left, goal, result } = periodResult(s, actual, ownGoal);
  const goalNote = ownGoal === undefined ? `${BUDGET_RULES.surplus.min}%` : 'ตั้งเอง';
  const pctOf = (l: number, i: number) => pctText(Math.round((l / i) * 100));
  const safe = safeToSpend(s, actual, today, ownGoal);
  const verdict = result ? VERDICT[result.verdict] : null;

  return (
    <section aria-label="Kakeibo" className="grid grid-cols-[1.8fr_1fr_1fr_1fr] gap-px bg-line border border-line">
      <div className="flex flex-col gap-1 px-4 py-3 bg-surface">
        <h2 className="flex items-baseline gap-2 text-base font-black text-ink-display">
          {periodLabel}
          {!cycle && <span className="text-[11px] font-normal text-ink-body">{day(s.start)} – {day(s.end)}</span>}
        </h2>
        <p data-goal-result={result?.verdict ?? 'none'} className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className={`text-2xl font-black ${verdict?.tone ?? 'text-ink-muted'}`}>{verdict?.label ?? 'ยังไม่มีรายรับ'}</span>
          {/* ถึงเป้าและยังไม่จบ: ส่วนที่เกินเป้าคือ "ใช้ได้อีก" ในการ์ดข้าง ๆ ไม่ต้องพิมพ์ซ้ำ */}
          {result && verdict && (closed || result.verdict !== 'met') && (
            <span className="text-[13px] font-bold text-ink-body">
              {verdict.sign} <span className="font-mono tabular-nums text-ink-display">{baht(result.diff)}</span>
            </span>
          )}
        </p>
        <span className="text-[11px] text-ink-body">
          {income > 0
            ? <>{hasPlan ? 'ตามแผน' : closed ? '' : 'ตอนนี้'}เหลือ <span className="font-mono tabular-nums text-ink-display">{baht(left)} ({pctOf(left, income)})</span> จากเป้า <span className="font-mono tabular-nums">{baht(goal)} ({goalNote})</span>
              {income !== s.income && <> · รวมเงินรอเข้าจะเหลือ <span className="font-mono tabular-nums">{baht(s.left)} ({pctOf(s.left, s.income)})</span></>}</>
            : <>รายจ่าย <span className="font-mono tabular-nums text-ink-display">{baht(s.expense)}</span></>}
        </span>
      </div>
      <div className="flex flex-col gap-0.5 px-4 py-3 bg-surface">
        <span className="text-[11px] font-bold text-ink-muted">รายรับ</span>
        <span className="text-xl font-black font-mono tabular-nums text-income">{baht(s.income)}</span>
        <span className="text-[11px] text-ink-body">{incomeSources} แหล่ง{pendingIncome > 0 && ` · รอเข้า ${baht(pendingIncome)}`}</span>
      </div>
      <div className="flex flex-col gap-0.5 px-4 py-3 bg-surface">
        {closed || income <= 0 ? <>
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted"><Target className="w-3 h-3 text-savings" />เป้าเงินเหลือ {goalNote}</span>
          <span className="text-xl font-black font-mono tabular-nums text-ink-display">{income > 0 ? baht(goal) : '—'}</span>
          <span className="text-[11px] text-ink-body">{income > 0 ? (ownGoal === undefined ? 'ของรายรับ' : `${pctOf(goal, income)} ของรายรับ`) : 'ยังไม่มีรายรับ'}</span>
        </> : <>
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted"><Target className="w-3 h-3 text-savings" />ใช้ได้อีก</span>
          <span data-safe-to-spend className={`text-xl font-black font-mono tabular-nums ${safe.amount > 0 ? 'text-ink-display' : 'text-warn'}`}>{baht(Math.max(0, safe.amount))}</span>
          <span className="text-[11px] text-ink-body">{safe.amount > 0 ? `วันละ ${baht(safe.perDay)} · อีก ${safe.daysLeft} วัน` : 'ที่ใช้และลงแผนไว้เลยเป้าแล้ว'}</span>
        </>}
      </div>
      <div className="flex flex-col gap-0.5 px-4 py-3 bg-surface">
        <span className="text-[11px] font-bold text-ink-muted">{closed ? `ใช้ไปทั้ง${cycle ? 'รอบ' : 'เดือน'}` : 'ใช้ไปถึงวันนี้'}</span>
        <span className="text-xl font-black font-mono tabular-nums text-ink-display">{baht(actual.expense)}</span>
        <span className="text-[11px] text-ink-body">{plannedExpense !== 0 ? `ที่เหลือเป็นแผนล่วงหน้า ${baht(plannedExpense)}` : closed ? `${cycle ? 'รอบ' : 'เดือน'}นี้จบแล้ว` : 'ไม่มีรายจ่ายล่วงหน้า'}</span>
      </div>
    </section>
  );
});

export default KakeiboHeader;
