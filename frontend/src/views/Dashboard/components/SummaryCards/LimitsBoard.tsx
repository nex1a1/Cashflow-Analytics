import { memo } from 'react';
import { Gauge, PiggyBank } from 'lucide-react';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { PanelTitle } from '@/components/shared/panelParts';
import { ALLOCATION_COLORS, readable, tc } from '@/constants/theme';
import type { CashflowGroup } from '@/types';
import { formatBaht, formatBahtShort } from '@/utils/formatters';
import { isFoodGroupName, isRentGroupName, isSubscriptionGroupName } from '@/utils/nameLinks';
import { BUDGET_RULES, gradeBudget, NEUTRAL_PILL, PILL, ruleLevel, Shimmer, type RuleLevel } from './helpers';
import type { SummaryAnalytics } from './types';

const num = (v: number | string | undefined) => Number.parseFloat(String(v)) || 0;
const TEXT: Record<RuleLevel, string> = { ok: 'text-ink-display', warn: 'text-warn', over: 'text-danger' };
// A rule's own colour while it holds; close to or past the ceiling the bar turns warn / danger.
const LEVEL_FILL = { warn: 'warn', over: 'danger' } as const;

/** Thin meter; `value` and `mark` are fractions of its width. The mark is where the rule sits. */
const Meter = ({ value, mark, fill, thick = false }: { value: number; mark?: number; fill: string; thick?: boolean }) => (
  <div aria-hidden="true" className={`relative w-full ${thick ? 'h-1.5' : 'h-1'}`}>
    <div className="h-full rounded-full overflow-hidden bg-surface-elevated">
      <div className="m-bar h-full w-full origin-left" style={{ backgroundColor: fill, scale: `${Math.min(1, Math.max(0, value))} 1` }} />
    </div>
    {mark !== undefined && <span className="absolute -inset-y-[3px] w-0.5 -translate-x-1/2 bg-ink-display" style={{ left: `${mark * 100}%` }} />}
  </div>
);

interface Rule {
  label: string;
  icon: string;
  /** Already readable on the panel: the icon, and the bar while the rule holds. */
  color: string;
  /** What the figure is made of, largest first (shown on hover). */
  detail?: string;
  pct: number;
  limit: number;
  /** ของรายรับ / ของรายจ่าย */
  base: string;
  /** The amount `pct` is a share of; 0 = nothing to compare with. */
  baseAmount: number;
  amount: number;
}

const levelOf = (r: Rule): RuleLevel => (r.baseAmount > 0 ? ruleLevel(r.pct, r.limit) : 'ok');
/** How much of its own ceiling a rule has used; rules with nothing to compare with go last. */
const used = (r: Rule) => (r.baseAmount > 0 ? r.pct / r.limit : -1);
/** Full width is the ceiling; once past it, full width is what was spent and the mark shows where the ceiling was. */
const RuleMeter = ({ rule: r, thick }: { rule: Rule; thick?: boolean }) => {
  const level = levelOf(r);
  return <Meter value={used(r)} mark={level === 'over' ? r.limit / r.pct : undefined} fill={level === 'ok' ? r.color : tc(LEVEL_FILL[level])} thick={thick} />;
};
/** Distance to the ceiling in baht. */
const gapText = (r: Rule) => {
  const gap = (r.baseAmount * r.limit) / 100 - r.amount;
  return `${levelOf(r) === 'over' ? 'เกิน' : 'เหลือ'} ${formatBahtShort(Math.round(Math.abs(gap)))}`;
};

const TOP_LABEL: Record<RuleLevel, string> = { ok: 'ใช้ไปมากสุดเทียบเพดาน', warn: 'ใกล้เพดานที่สุด', over: 'เกินเพดานมากที่สุด' };

/** The rule nearest to (or furthest past) its ceiling, set large. */
const TopRule = ({ rule: r }: { rule: Rule }) => {
  const level = levelOf(r);
  return (
    <li aria-label={r.label} data-level={level} title={r.detail} className="px-4 py-4 flex flex-col gap-1.5 bg-surface tabular-nums">
      <span className="text-[11px] text-ink-muted">{TOP_LABEL[level]}</span>
      <div className="flex items-baseline justify-between gap-3 whitespace-nowrap">
        <span className="flex items-center gap-2 text-2xl font-black text-ink-display leading-tight">
          <CategoryGlyph icon={r.icon} color={r.color} size={22} className="shrink-0" />{r.label}
        </span>
        <span className={`text-2xl font-black leading-tight ${TEXT[level]}`}>{gapText(r)}</span>
      </div>
      <div className="flex items-baseline justify-between gap-3 text-[13px] text-ink-body whitespace-nowrap">
        <span>ไม่เกิน {r.limit}% {r.base}</span>
        <span>ใช้ {formatBaht(r.amount)} · {r.pct.toFixed(1)}%</span>
      </div>
      <div className="pt-1.5"><RuleMeter rule={r} thick /></div>
    </li>
  );
};

const RuleRow = ({ rule: r }: { rule: Rule }) => {
  const level = levelOf(r);
  return (
    <li aria-label={r.label} data-level={level} title={r.detail} className="flex-1 min-h-[60px] px-4 py-2 flex flex-col justify-center gap-2 tabular-nums whitespace-nowrap hover:bg-surface-hover">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
              <CategoryGlyph icon={r.icon} color={r.color} size={15} className="shrink-0" />{r.label}
            </span>
            {level !== 'ok' && <span className={`text-[11px] font-semibold ${TEXT[level]}`}>{level === 'over' ? 'เกินเกณฑ์' : 'ใกล้เกณฑ์'}</span>}
          </span>
          <span className="text-[11px] text-ink-muted">ไม่เกิน {r.limit}% {r.base}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          {r.baseAmount > 0
            ? <span className={`text-base font-bold leading-tight ${TEXT[level]}`}>{gapText(r)}</span>
            : <span className="text-[11px] text-ink-muted">ไม่มีรายรับให้เทียบ</span>}
          <span className="text-[11px] text-ink-muted">ใช้ {formatBaht(r.amount)}{r.baseAmount > 0 && ` · ${r.pct.toFixed(1)}%`}</span>
        </div>
      </div>
      <RuleMeter rule={r} />
    </li>
  );
};

/** What is left is a floor, not a ceiling, so it closes the list instead of being ranked in it. */
const LeftRow = ({ income, net, pct }: { income: number; net: number; pct: number }) => {
  const min = BUDGET_RULES.surplus.min;
  const hasIncome = income > 0;
  const level: RuleLevel = !hasIncome ? 'ok' : pct < 0 ? 'over' : pct < min ? 'warn' : 'ok';
  const gap = formatBahtShort(Math.round(Math.abs(net - (income * min) / 100)));
  return (
    <li aria-label="เงินเหลือ" data-level={level} className="px-4 py-3 flex flex-col gap-2 bg-surface tabular-nums whitespace-nowrap">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft"><PiggyBank size={15} className="shrink-0 text-income" />เงินเหลือ</span>
          <span className="text-[11px] text-ink-muted">อย่างน้อย {min}% ของรายรับ</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className={`text-base font-bold leading-tight ${net < 0 ? 'text-danger' : level === 'ok' ? 'text-income' : TEXT[level]}`}>{formatBaht(net)}</span>
          <span className="text-[11px] text-ink-muted">
            {hasIncome ? `${pct.toFixed(1)}% · ${level === 'ok' ? 'เกินเป้า' : 'ยังไม่ถึงเป้า ขาด'} ${gap}` : 'ไม่มีรายรับให้เทียบ'}
          </span>
        </div>
      </div>
      {/* full width is the whole income, the mark is the share to keep */}
      <Meter value={hasIncome ? pct / 100 : 0} mark={hasIncome ? min / 100 : undefined} fill={tc(level === 'ok' ? 'income' : LEVEL_FILL[level])} />
    </li>
  );
};

const list = (items: { name: string; amount: number }[]) =>
  items.filter(i => i.amount > 0).map(i => `${i.name} ${formatBahtShort(Math.round(i.amount))}`).join(' · ') || undefined;

/** Icon and colour of the group a rule is about, found by name like the figure itself. */
const lookOf = (groups: CashflowGroup[], isGroup: (name?: string | null) => boolean, fallbackIcon: string) => {
  const g = groups.find(x => x.type === 'expense' && isGroup(x.name));
  return { icon: g?.icon || fallbackIcon, color: readable(g?.color || tc('info')) };
};

/** Every percentage rule in one place, the one closest to breaking first, with the page's only grade. */
export const LimitsBoard = memo(({ analytics: a, groups = [], showSkeleton }: { analytics: SummaryAnalytics; groups?: CashflowGroup[]; showSkeleton?: boolean }) => {
  const { totalIncome: income, totalExpense: expense, netCashflow, savingsRate, rentSub: rent } = a;
  const hasIncome = income > 0;
  const share = (v: number) => (hasIncome ? (v / income) * 100 : 0);
  const subPct = num(hasIncome ? a.subscriptionPctOfIncome : a.subscriptionPercentage);
  const { breaches, grade } = gradeBudget({
    rentPct: num(a.rentPercentage),
    subscriptionPct: subPct,
    hasIncome,
    lifestylePct: share(a.wantTotal),
    foodPctOfExpense: num(a.foodPercentage),
    surplusPct: savingsRate,
    netCashflow,
  });

  const ofIncome = { base: 'ของรายรับ', baseAmount: income };
  const ofExpense = { base: 'ของรายจ่าย', baseAmount: expense };
  const rules: Rule[] = [
    { label: 'NEED', icon: 'shield-check', color: ALLOCATION_COLORS.need, pct: share(a.needTotal), limit: BUDGET_RULES.need.max, amount: a.needTotal, ...ofIncome },
    { label: 'WANT', icon: 'shopping-bag', color: ALLOCATION_COLORS.want, pct: share(a.wantTotal), limit: BUDGET_RULES.lifestyle.max, amount: a.wantTotal, ...ofIncome, detail: list((a.topWantCategories ?? []).slice(0, 4)) },
    {
      label: 'ที่พัก', ...lookOf(groups, isRentGroupName, 'home'), pct: num(a.rentPercentage), limit: BUDGET_RULES.rent.max, amount: a.rentTotal, ...ofIncome,
      detail: rent && list([
        { name: 'ค่าเช่า', amount: rent.rent }, { name: 'ไฟ', amount: rent.electricity }, { name: 'เน็ต', amount: rent.internet }, { name: 'น้ำ', amount: rent.water },
      ]),
    },
    // With no income the share falls back to expense, against its own (looser) rule.
    {
      label: 'บริการรายเดือน', ...lookOf(groups, isSubscriptionGroupName, 'receipt'), pct: subPct, amount: a.subscriptionTotal, ...(hasIncome ? ofIncome : ofExpense),
      limit: hasIncome ? BUDGET_RULES.subscription.max : BUDGET_RULES.subscriptionExp.max,
      detail: list((a.topSubscriptionServices ?? []).slice(0, 4)),
    },
    { label: 'อาหาร', ...lookOf(groups, isFoodGroupName, 'utensils'), pct: num(a.foodPercentage), limit: BUDGET_RULES.food.max, amount: a.foodTotal, ...ofExpense },
  ];
  rules.sort((x, y) => used(y) - used(x));
  // nothing spent yet: no rule is "closest", so all five stay plain rows
  const top = used(rules[0]) > 0 ? rules[0] : null;

  return (
    <section aria-label="Spending Limits" className="flex flex-col min-w-0 border border-line bg-canvas">
      <div className="px-3 py-1 min-h-[38px] flex items-center justify-between gap-3 border-b border-line bg-surface/80">
        <div className="flex items-center gap-2 shrink-0"><PanelTitle icon={Gauge} title="Spending Limits" titleClassName="whitespace-nowrap" /></div>
        {!showSkeleton && (a.notStarted ? (
          <span className={`${PILL} ${NEUTRAL_PILL}`} title="ให้เกรดเมื่อช่วงนี้เริ่มแล้ว">ยังไม่เริ่ม · ตัวเลขจากแผน</span>
        ) : (
          <span className="flex items-center gap-2 min-w-0 text-[11px] text-ink-muted">
            {breaches.length > 0 && <span className="min-w-0 truncate" title={breaches.join(' · ')}>เกินเกณฑ์ [ {breaches.join(' · ')} ]</span>}
            <span className={`${PILL} px-2 font-bold shrink-0 ${grade.cls}`} title={breaches.length ? `เกินเกณฑ์ ${breaches.length} ด้าน` : 'ทุกด้านอยู่ในเกณฑ์'}>
              เกรด {grade.g} · {grade.label}
            </span>
          </span>
        ))}
      </div>
      {showSkeleton ? <Shimmer className="flex-1 min-h-[300px] m-3" /> : (
        <ul aria-label="เกณฑ์ เรียงจากใช้ไปมากสุดเทียบเพดาน" className="flex-1 flex flex-col divide-y divide-line">
          {top && <TopRule rule={top} />}
          {rules.filter(r => r !== top).map(r => <RuleRow key={r.label} rule={r} />)}
          <LeftRow income={income} net={netCashflow} pct={savingsRate} />
        </ul>
      )}
    </section>
  );
});

LimitsBoard.displayName = 'LimitsBoard';
