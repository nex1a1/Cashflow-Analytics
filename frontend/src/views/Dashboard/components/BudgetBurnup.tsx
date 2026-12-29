import { memo, useMemo } from 'react';
import { Wallet } from 'lucide-react';
import useBudgets from '@/hooks/useBudgets';
import useToday from '@/hooks/useToday';
import { PanelTitle } from '@/components/shared/panelParts';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { MonoText, useSvgSize } from '@/components/shared/svgChart';
import { readable, tc } from '@/constants/theme';
import { formatBahtShort, formatThaiDayMonth } from '@/utils/formatters';
import { generateDatesForPeriod } from '@/utils/dateHelpers';
import { isCyclePeriod, isSingleUnitPeriod } from '@/utils/payCycle';
import { computeEnvelopes, cumulativeSpend, type BudgetLevel, type Envelope, type EnvelopeRow } from '@/utils/budgetEnvelope';
import type { CashflowGroup } from '@/types';
import { useDashboardContext } from '../context/DashboardContext';
import { Shimmer } from './SummaryCards/helpers';

const baht = (satang: number) => formatBahtShort(Math.round(satang / 100));
// The group's own colour while inside the budget; an overrun switches to warn / danger.
const LEVEL_TEXT: Record<BudgetLevel, string> = { ok: 'text-ink-display', warn: 'text-warn', over: 'text-danger' };
const LEVEL_LINE = { warn: 'warn', over: 'danger' } as const;

const PAD = { l: 2, r: 6, t: 18, b: 18 };

interface ChartProps {
  /** Total spent by the end of each day, planned rows included (satang). */
  used: number[];
  dates: string[];
  budget: number;
  /** Index of today in `dates`; -1 before the period, the last index once it is over. */
  now: number;
  color: string;
}

/** Spending climbing towards the budget ceiling, over the straight line that would reach it exactly on the last day. */
const BurnChart = ({ used, dates, budget, now, color }: ChartProps) => {
  const [ref, { w, h }] = useSvgSize(480, 120);
  const n = dates.length;
  const top = Math.max(budget, ...used); // an overrun goes through the ceiling
  const x = (day: number) => PAD.l + (day / n) * (w - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((top - v) / top) * (h - PAD.t - PAD.b);
  // Spending rises on the day it happens, then stays level: a step per day, day i spanning x(i)…x(i+1).
  const steps = (from: number, to: number, start: number) => {
    let d = `M ${x(from)} ${y(start)}`;
    for (let i = from; i < to; i++) d += ` V ${y(used[i])} H ${x(i + 1)}`;
    return d;
  };
  const atNow = now >= 0 ? used[now] : 0;
  const live = now >= 0 && now < n - 1;
  const past = steps(0, now + 1, 0);

  return (
    <div ref={ref} aria-hidden="true" className="relative flex-1 min-h-[120px]">
      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 w-full h-full">
        <line x1={x(0)} y1={y(0)} x2={x(n)} y2={y(budget)} stroke={tc('ink-muted')} strokeWidth="1" strokeDasharray="4 4" />
        <line x1={x(0)} y1={y(0)} x2={x(n)} y2={y(0)} stroke={tc('line-strong')} strokeWidth="1" />
        <line x1={x(0)} y1={y(budget)} x2={x(n)} y2={y(budget)} stroke={tc('ink-body')} strokeWidth="1" />
        <MonoText x={x(0)} y={y(budget) - 5} fill={tc('ink-soft')}>งบ {baht(budget)}</MonoText>
        {now >= 0 && (
          <>
            <path d={`${past} V ${y(0)} H ${x(0)} Z`} fill={color} fillOpacity="0.16" />
            <path d={past} fill="none" stroke={color} strokeWidth="2" />
          </>
        )}
        {now < n - 1 && <path d={steps(now + 1, n, atNow)} fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="3 3" />}
        {live && (
          <>
            <line x1={x(now + 1)} y1={PAD.t} x2={x(now + 1)} y2={y(0)} stroke={tc('ink-body')} strokeWidth="1" />
            <circle cx={x(now + 1)} cy={y(atNow)} r="4" fill={color} stroke={tc('canvas')} strokeWidth="1.5" />
          </>
        )}
        <MonoText x={x(0)} y={h - 5} fill={tc('ink-muted')}>{formatThaiDayMonth(dates[0])}</MonoText>
        {live && x(now + 1) > 90 && x(now + 1) < w - 90 && <MonoText x={x(now + 1)} y={h - 5} fill={tc('ink-soft')} textAnchor="middle">วันนี้</MonoText>}
        <MonoText x={x(n)} y={h - 5} fill={tc('ink-muted')} textAnchor="end">{formatThaiDayMonth(dates[n - 1])}</MonoText>
      </svg>
    </div>
  );
};

const BudgetRow = ({ group, env, used, dates, now, unit }: {
  group: CashflowGroup; env: Envelope; used: number[]; dates: string[]; now: number; unit: string;
}) => {
  const rest = env.budget - env.spent;
  const daysLeft = dates.length - 1 - now;
  const perDay = (rest - env.planned) / Math.max(1, daysLeft);
  const color = env.level === 'ok' ? readable(group.color) : tc(LEVEL_LINE[env.level]);
  return (
    <li className="flex items-stretch gap-5 px-4 py-3.5 min-w-0 bg-canvas">
      <div className="w-[176px] shrink-0 flex flex-col justify-center gap-1.5 tabular-nums">
        <span className="flex items-center gap-1.5 min-w-0 text-[13px] font-semibold text-ink-soft" title={group.name}>
          <CategoryGlyph icon={group.icon} color={readable(group.color)} size={15} className="shrink-0" />
          <span className="truncate">{group.name}</span>
        </span>
        <span className="text-xs text-ink-body">{rest >= 0 ? 'เหลือ ' : 'เกิน '}<span data-left className={`text-2xl font-black tracking-tight leading-none ${LEVEL_TEXT[env.level]}`}>{baht(Math.abs(rest))}</span></span>
        {daysLeft > 0 && rest > 0 && (
          <span className="text-xs text-ink-body" title={env.planned > 0 ? 'หักรายการที่ลงล่วงหน้าแล้ว' : undefined}>
            {perDay > 0 ? <>ใช้ได้อีกวันละ <span className="font-semibold text-ink-display">{baht(perDay)}</span></> : 'แผนที่ลงไว้ใช้งบหมดแล้ว'}
          </span>
        )}
        <span className="text-[11px] text-ink-muted">ใช้ไป {baht(env.spent)} / {baht(env.budget)}</span>
        {env.planned > 0 && <span className="text-[11px] text-ink-muted">ในแผนอีก {baht(env.planned)}</span>}
        {env.avg != null && <span className="text-[11px] text-ink-muted" title={`เฉลี่ยของ ${env.avgUnits} ${unit}ก่อนหน้า`}>ปกติใช้ {baht(env.avg)}/{unit}</span>}
      </div>
      <BurnChart used={used} dates={dates} budget={env.budget} now={now} color={color} />
    </li>
  );
};

/** งบต่อเดือน/รอบของกลุ่มที่ตั้งงบไว้ในหน้าตั้งค่า วาดเป็นยอดใช้สะสมที่ไต่ขึ้นหาเพดานงบ — ซ่อนเมื่อดูหลายเดือน เพราะเทียบกับงบรายเดือนไม่ได้
 *  `transactions` มีข้อมูลย้อนหลัง 3 เดือน/รอบอยู่แล้วเมื่อเลือกหน่วยเดียว (ค่าเฉลี่ยจึงไม่ต้องดึงเพิ่ม) */
const BudgetBurnup = memo(function BudgetBurnup() {
  const { transactions, categories, cashflowGroups = [], filterPeriod, showSkeleton: isLoading } = useDashboardContext();
  const { budgets } = useBudgets();
  const today = useToday();
  const visible = isSingleUnitPeriod(filterPeriod);

  const groups = useMemo(
    () => [...cashflowGroups].sort((a, b) => a.order_index - b.order_index).filter((g) => budgets[g.id] > 0),
    [cashflowGroups, budgets],
  );
  const dates = useMemo(() => (visible ? generateDatesForPeriod(filterPeriod, []) : []), [visible, filterPeriod]);

  // ระหว่างโหลดช่วงใหม่ `transactions` ยังเป็นของช่วงเก่า — ไม่คำนวณ ไม่งั้นตัวเลขจะผิดไปชั่วครู่
  const stats = useMemo(() => {
    if (!visible || isLoading || groups.length === 0) return null;
    const groupOf = new Map(categories.map((c) => [c.id, c.cashflowGroup ?? c.cashflow_group_id ?? '']));
    const rows: EnvelopeRow[] = [];
    for (const t of transactions) {
      if (t.group_type !== 'expense' || !t.category_id) continue;
      rows.push({ date: t.date, satang: Math.round(t.amount * 100), groupId: groupOf.get(t.category_id) ?? '' });
    }
    return new Map(computeEnvelopes(rows, budgets, filterPeriod, today)
      .map((env) => [env.groupId, { env, used: cumulativeSpend(rows, env.groupId, dates) }]));
  }, [visible, isLoading, groups, transactions, categories, budgets, filterPeriod, today, dates]);

  if (!visible || groups.length === 0) return null;
  const unit = isCyclePeriod(filterPeriod) ? 'รอบ' : 'เดือน';
  const title = isCyclePeriod(filterPeriod) ? 'Cycle Budget' : 'Monthly Budget';
  const now = dates.filter((d) => d <= today).length - 1;

  return (
    <section aria-label={title} className="flex flex-col h-full">
      <div className="px-4 py-1 min-h-[42px] flex items-center justify-between gap-2 border-b border-line bg-surface/80">
        <div className="flex items-center gap-2"><PanelTitle icon={Wallet} title={title} /></div>
        <span className="text-[11px] text-ink-muted" title="เส้นสีอยู่ใต้เส้นประเทา แปลว่าใช้ช้ากว่างบ">เส้นสี = ใช้ไป · เส้นประเทา = ใช้เท่ากันทุกวันจนหมดพอดี</span>
      </div>
      <ul className="grid gap-px bg-line" style={{ gridTemplateColumns: `repeat(${Math.min(2, groups.length)}, minmax(0, 1fr))` }}>
        {groups.map((group) => {
          const s = stats?.get(group.id);
          return s
            ? <BudgetRow key={group.id} group={group} env={s.env} used={s.used} dates={dates} now={now} unit={unit} />
            : <li key={group.id} className="flex p-4 bg-canvas"><Shimmer className="flex-1 min-h-[110px]" /></li>;
        })}
      </ul>
    </section>
  );
});

export default BudgetBurnup;
