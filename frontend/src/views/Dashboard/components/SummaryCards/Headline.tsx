import { memo, useState, type CSSProperties, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import { BUDGET_RULES } from '@/constants/budgetRules';
import { tc } from '@/constants/theme';
import { calculatePeriodDelta, formatBaht, formatBahtShort, THAI_MONTHS_SHORT } from '@/utils/formatters';
import { isCyclePeriod } from '@/utils/payCycle';
import { LEVEL_PILL, NEUTRAL_PILL, PILL, planHatch, Shimmer } from './helpers';
import type { SummaryAnalytics } from './types';

const SLIDER_STEP = 10;
const short = (baht: number) => formatBahtShort(Math.round(baht));

type Delta = ReturnType<typeof calculatePeriodDelta>;
interface Part { key: string; label: string; amount: number; style: CSSProperties; title?: string }

const monthShort = (ym: string) => THAI_MONTHS_SHORT[Number(ym.slice(5, 7)) - 1];

/** "มิ.ย.–พ.ย." for a run of months, otherwise each month listed. */
const monthsLabel = (months: string[]) => {
  const toIdx = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
  const contiguous = months.every((m, i) => i === 0 || toIdx(m) === toIdx(months[i - 1]) + 1);
  return contiguous && months.length > 1
    ? `${monthShort(months[0])}–${monthShort(months[months.length - 1])}`
    : months.map(monthShort).join(', ');
};

const DeltaText = ({ delta }: { delta: Delta }) => (
  <span className={`${PILL} cursor-default ${delta.cls}`} title={delta.tooltipText}>{delta.text}</span>
);

/** One side of the scale: label and amount on the left, its bar on the shared scale. */
const FlowRow = ({ label, value, valueClass, foot, delta, parts, pct, children }: {
  label: string; value: number; valueClass: string; foot: ReactNode; delta: Delta;
  parts: Part[]; pct: (v: number) => string; children?: ReactNode;
}) => (
  <div className="grid grid-cols-[230px_minmax(0,1fr)] items-center gap-5">
    <div className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-body">{label}</span>
        <DeltaText delta={delta} />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className={`text-xl font-black tabular-nums tracking-tight leading-none ${valueClass}`}>{formatBaht(value)}</span>
        <span className="text-[11px] text-ink-muted tabular-nums truncate">{foot}</span>
      </div>
    </div>
    <div className="flex flex-col gap-1 min-w-0">
      <div aria-hidden="true" className="relative flex h-5 bg-surface-elevated/40">
        {parts.map(p => <span key={p.key} className="h-full shrink-0" style={{ ...p.style, width: pct(p.amount) }} />)}
        {children}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 min-h-4 text-[11px] text-ink-muted tabular-nums">
        {parts.filter(p => p.amount > 0).map(p => (
          <span key={p.key} className="flex items-center gap-1.5 whitespace-nowrap" title={p.title}>
            <span aria-hidden="true" className="w-2.5 h-2.5 shrink-0" style={p.style} />
            {p.label} <span className="font-semibold text-ink-soft">{short(p.amount)}</span>
          </span>
        ))}
      </div>
    </div>
  </div>
);

/**
 * The top of the page as one picture: what is left, and the income and spending bars (same scale) it comes from.
 * In the current month / pay cycle the spending bar runs on to the end of it, and the row below answers
 * "does it last?" for the real pace or a trial one (utils/analytics/forecast).
 */
export const Headline = memo(({ analytics, showSkeleton }: { analytics: SummaryAnalytics; showSkeleton?: boolean }) => {
  /** null = the real pace */
  const [trialText, setTrialText] = useState<string | null>(null);
  const { datesInPeriod, dailyAvg, prevTotals, periodLabel, vitals, filterPeriod, forecastingDetails, projectedExpense, safeToSpend } = analytics;
  const totalIncome = vitals?.income ?? analytics.totalIncome;
  const totalExpense = vitals?.expense ?? analytics.totalExpense;
  const net = vitals?.net ?? analytics.netCashflow;
  const savingsRate = vitals?.savingsRate ?? analytics.savingsRate;
  const invested = vitals?.savings ?? analytics.totalSavings;
  const planned = vitals?.planned ?? { income: 0, expense: 0, savings: 0 };
  const ahead = vitals?.ahead ?? { income: 0, expense: 0 };

  const cycle = isCyclePeriod(filterPeriod ?? '');
  const unit = cycle ? 'รอบ' : 'เดือน';
  const target = BUDGET_RULES.surplus.min;

  // ── Change against the period before ──
  const hasPriorData = Boolean(prevTotals && prevTotals.txCount > 0);
  const label = periodLabel === 'MoM' && cycle ? 'CoC' : periodLabel || 'PoP';
  // Quarter / half / year compare only the months both periods have: the delta reads those sums, not the shown value.
  const cmpIncome = prevTotals?.current?.income ?? totalIncome;
  const cmpExpense = prevTotals?.current?.expense ?? totalExpense;
  const scope = prevTotals?.months?.length
    ? ` · เทียบเฉพาะ${prevTotals.cycle ? 'รอบ' : 'เดือน'} ${monthsLabel(prevTotals.months)} ที่มีข้อมูลทั้งสองช่วง`
    : '';
  const deltaOf = (type: 'income' | 'expense' | 'net', current: number, prev: number): Delta => {
    const d = calculatePeriodDelta({ current, prev, hasPriorData, periodLabel: label, type });
    return scope && d.hasDelta ? { ...d, tooltipText: d.tooltipText + scope } : d;
  };
  const prevIncome = prevTotals?.income ?? 0;
  const prevExpense = prevTotals?.expense ?? 0;

  // ── Month end ──
  const d = analytics.showForecasting ? forecastingDetails : undefined;
  const lasts = d && d.maxAllowedExpense > 0 ? d : undefined;
  const days = d?.remainingDays ?? 0;
  const actualPace = d?.actualDailyVariableAvg ?? 0;
  const pace = trialText !== null && trialText !== '' ? Number(trialText) : actualPace;
  const projected = projectedExpense + (pace - actualPace) * days;
  const left = (lasts?.maxAllowedExpense ?? 0) - projected;
  const upcoming = d ? Math.max(0, projectedExpense - d.spentSoFar - actualPace * days) : 0;

  const incomeParts: Part[] = [
    { key: 'in', label: 'รับแล้ว', amount: totalIncome - ahead.income, style: { backgroundColor: tc('income') } },
    { key: 'ahead', label: 'แผน', amount: ahead.income, style: planHatch(tc('income')), title: 'ลงล่วงหน้า ยังไม่ถึงวันที่ แต่นับในยอดนี้แล้ว' },
    { key: 'expected', label: 'ยังไม่ลง คาดจากเดือนก่อน', amount: lasts?.estimatedIncome ?? 0, style: planHatch(tc('ink-body')) },
  ];
  const spentPart = (amount: number): Part => ({ key: 'spent', label: 'จ่ายแล้ว', amount, style: { backgroundColor: tc('expense') } });
  const expenseParts: Part[] = lasts ? [
    spentPart(lasts.spentSoFar),
    {
      key: 'upcoming', label: 'บิลและแผนที่รออยู่', amount: upcoming, style: planHatch(tc('expense')),
      title: lasts.pendingFixedItems.length ? `รวมบิลที่ยังไม่ได้ลง คาดจากเดือนก่อน: ${lasts.pendingFixedItems.map(i => `${i.name} ${formatBaht(i.amount)}`).join(', ')}` : undefined,
    },
    { key: 'daily', label: `ใช้รายวันอีก ${days} วัน`, amount: pace * days, style: { backgroundColor: tc('ink-body') } },
  ] : [
    spentPart(totalExpense - ahead.expense),
    { key: 'ahead', label: 'แผน', amount: ahead.expense, style: planHatch(tc('expense')), title: 'ลงล่วงหน้า ยังไม่ถึงวันที่ แต่นับในยอดนี้แล้ว' },
  ];
  const sum = (parts: Part[]) => parts.reduce((s, p) => s + Math.max(0, p.amount), 0);
  const inTotal = sum(incomeParts);
  const outTotal = sum(expenseParts);
  const span = Math.max(inTotal, outTotal, 1);
  const pct = (v: number) => `${(Math.max(0, v) / span) * 100}%`;
  const gap = inTotal - outTotal;

  const perDay = totalIncome > 0 ? analytics.totalIncome / Math.max(1, datesInPeriod?.length ?? 1) : 0;
  const withPlan = (base: string, amount: number) => (amount !== 0
    ? <span title="แผนในเดือนที่ยังไม่ถึง ไม่นับในยอดนี้">{base} · + แผน {formatBahtShort(amount)}</span>
    : base);

  const isDeficit = net < 0;
  const surplusLevel = isDeficit ? 'over' : savingsRate < target ? 'warn' : 'ok';

  const level = left < 0 ? 'over' : left < ((lasts?.maxAllowedExpense ?? 0) * target) / 100 ? 'warn' : 'ok';
  const verdict = {
    ok: { word: 'พอ', cls: 'text-ink-display', Icon: CheckCircle2 },
    warn: { word: 'พอ แต่เหลือน้อย', cls: 'text-warn', Icon: AlertTriangle },
    over: { word: 'ไม่พอ', cls: 'text-danger', Icon: AlertTriangle },
  }[level];
  // Room to drag well past the current pace; a larger amount can still be typed.
  const sliderMax = Math.max(500, Math.ceil((actualPace * 4) / 100) * 100);
  const sliderValue = Math.min(sliderMax, pace);

  if (showSkeleton) {
    return (
      <section aria-label="เงินเหลือ" className="grid grid-cols-[minmax(300px,22%)_minmax(0,1fr)] gap-px border border-line bg-line">
        <div className="p-4 bg-surface"><Shimmer className="h-12 w-56" /></div>
        <div className="p-4 flex flex-col gap-3 bg-canvas"><Shimmer className="h-9" /><Shimmer className="h-9" /></div>
      </section>
    );
  }

  return (
    <section aria-label="เงินเหลือ" className="grid grid-cols-[minmax(300px,22%)_minmax(0,1fr)] gap-px border border-line bg-line">
      <div className="flex flex-col justify-center gap-1.5 px-4 py-2.5 bg-surface min-w-0">
        <h2 className="text-xs font-semibold text-ink-body">เงินเหลือ</h2>
        <span className={`text-4xl font-black tabular-nums tracking-tight leading-none whitespace-nowrap ${isDeficit ? 'text-danger' : 'text-income'}`}>{formatBaht(net)}</span>
        <div className="flex flex-wrap items-center gap-2">
          {totalIncome > 0 ? (
            <span className={`${PILL} ${LEVEL_PILL[surplusLevel]}`} title={`เงินเหลือ % ของรายรับ · เกณฑ์ ≥ ${target}%`}>
              เหลือ {savingsRate.toFixed(1)}%{surplusLevel === 'warn' && ' · ต่ำกว่าเกณฑ์'}
            </span>
          ) : (
            <span className={`${PILL} ${NEUTRAL_PILL}`}>ไม่มีรายรับให้เทียบ</span>
          )}
          <DeltaText delta={deltaOf('net', cmpIncome - cmpExpense, prevIncome - prevExpense)} />
        </div>
        {/* Investing (SAVE) is not an expense: it sits inside what is left. */}
        <span className={`text-xs tabular-nums ${isDeficit ? 'text-danger font-semibold' : 'text-ink-muted'}`}>
          {withPlan(isDeficit ? 'ขาดดุล' : invested > 0 ? `ในนั้นลงทุน ${formatBaht(invested)}` : 'ยังไม่มีเงินลงทุน', planned.income - planned.expense)}
        </span>
      </div>

      <div className="flex flex-col justify-center gap-2.5 px-4 py-2.5 bg-canvas min-w-0">
        <FlowRow
          label="รายรับ" value={totalIncome} valueClass="text-income" parts={incomeParts} pct={pct}
          foot={withPlan(`เฉลี่ย ${short(perDay)}/วัน`, planned.income)}
          delta={deltaOf('income', cmpIncome, prevIncome)}
        />
        <FlowRow
          label="รายจ่าย" value={totalExpense} valueClass="text-expense" parts={expenseParts} pct={pct}
          foot={withPlan(`เฉลี่ย ${short(dailyAvg)}/วัน`, planned.expense)}
          delta={deltaOf('expense', cmpExpense, prevExpense)}
        >
          {gap > span * 0.16 && (
            <span className="flex-1 flex items-center justify-center text-xs font-semibold text-ink-soft tabular-nums whitespace-nowrap">
              {lasts ? `สิ้น${unit}เหลือ` : 'เหลือ'} {short(gap)}
            </span>
          )}
          {gap < 0 && inTotal > 0 && <span className="absolute -inset-y-1 w-0.5 bg-ink-display" style={{ left: pct(inTotal) }} title="รายรับหมดตรงนี้" />}
        </FlowRow>
      </div>

      {d && !lasts && (
        <p className="col-span-2 px-4 py-2 bg-canvas text-sm text-ink-body">{unit}นี้ยังไม่มีรายรับ จึงยังบอกไม่ได้ว่าพอไหม · จ่ายไปแล้ว {formatBaht(d.spentSoFar)}</p>
      )}
      {lasts && (
        <>
          <div className="px-4 py-1.5 flex items-center gap-2.5 bg-surface" aria-live="polite">
            <verdict.Icon className={`w-5 h-5 shrink-0 ${verdict.cls}`} />
            <div className="flex flex-col min-w-0">
              <span className="text-xs text-ink-body">ใช้แบบนี้ สิ้น{unit} <span className={`text-base font-black leading-tight ${verdict.cls}`}>{verdict.word}</span></span>
              <span className="text-xs text-ink-body tabular-nums">
                {left < 0 ? 'ขาด' : 'เหลือ'} <span className="font-bold text-ink-display">{formatBaht(Math.abs(left))}</span>
                {left >= 0 && ` (${((left / lasts.maxAllowedExpense) * 100).toFixed(0)}%)`} · จ่ายทั้ง{unit} {short(projected)}
              </span>
            </div>
          </div>
          {days > 0 ? (
            <div className="px-4 py-1.5 flex items-center gap-5 bg-canvas text-xs text-ink-muted tabular-nums">
              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="month-end-pace" className="font-semibold text-ink-soft">ถ้าใช้วันละ</label>
                <input
                  id="month-end-pace"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={trialText ?? actualPace.toFixed(0)}
                  onChange={e => {
                    const next = e.target.value.replace(/,/g, '');
                    if (/^(\d{1,7}(\.\d{0,2})?)?$/.test(next)) setTrialText(next);
                  }}
                  onBlur={() => { if (trialText === '') setTrialText(null); }}
                  className="w-20 px-2 py-0.5 bg-surface border border-line rounded-pill text-right text-sm text-ink-display font-bold focus:outline-none focus-visible:ring-1 focus-visible:ring-accent-ink"
                />
                <span>บาท</span>
              </div>
              <input
                type="range" min={0} max={sliderMax} step={SLIDER_STEP} value={sliderValue}
                aria-label="ลองปรับยอดใช้ต่อวัน" aria-valuetext={`วันละ ${short(pace)}`}
                onChange={e => setTrialText(e.target.value)}
                className="range-slider flex-1 min-w-32" style={{ '--range-fill': sliderValue / sliderMax } as CSSProperties}
              />
              {trialText !== null ? (
                <button type="button" onClick={() => setTrialText(null)} className="shrink-0 flex items-center gap-1 py-0.5 text-ink-body hover:text-ink-display">
                  <RotateCcw className="w-3 h-3" /> ใช้จริง {short(actualPace)}
                </button>
              ) : (
                <span className="shrink-0" title="เฉลี่ยค่าใช้จ่ายประจำวัน ไม่รวมบิลและของชิ้นใหญ่ที่นานๆ ซื้อที">อัตราที่ใช้จริงตอนนี้</span>
              )}
              <span className="shrink-0">ไม่ติดลบ ≤ <span className="font-semibold text-ink-soft">{short(safeToSpend)}</span>/วัน</span>
              <span className="shrink-0">
                {lasts.safeToSpendForTarget > 0
                  ? <>เหลือ {target}% ≤ <span className="font-semibold text-ink-soft">{short(lasts.safeToSpendForTarget)}</span>/วัน</>
                  : `เหลือ ${target}%: ไม่ทันแล้ว`}
              </span>
            </div>
          ) : (
            <p className="px-4 py-1.5 flex items-center bg-canvas text-xs text-ink-body">วันสุดท้ายของ{unit}แล้ว</p>
          )}
        </>
      )}
    </section>
  );
});

Headline.displayName = 'Headline';
