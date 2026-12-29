// src/views/Dashboard/components/SummaryCards/helpers.tsx
import React from 'react';
import { withAlpha } from '../MainChart/futureZone';
import { BUDGET_RULES, NEAR_LIMIT_AT } from '@/constants/budgetRules';

export const Shimmer = ({ className }: { className?: string }) => (
  <div className={`rounded-none animate-pulse bg-surface-elevated ${className || ''}`} />
);

// Budget thresholds live in constants/budgetRules; re-exported so the summary cards keep one import.
export { BUDGET_RULES };

/** Where a share sits against a `max` rule: past NEAR_LIMIT_AT of it warns, past it breaches. */
export type RuleLevel = 'ok' | 'warn' | 'over';

export function ruleLevel(pct: number, max: number): RuleLevel {
  if (pct > max) return 'over';
  if (pct > max * NEAR_LIMIT_AT) return 'warn';
  return 'ok';
}

/** Shape shared by every small status pill on the summary cards. */
export const PILL = 'px-1.5 py-0.5 rounded-pill border text-[11px] font-semibold leading-none whitespace-nowrap shrink-0';

/** Pill colours per level, from theme tokens only. */
export const LEVEL_PILL: Record<RuleLevel, string> = {
  ok:   'text-income border-income/30 bg-income/10',
  warn: 'text-warn border-warn/30 bg-warn/10',
  over: 'text-danger border-danger/30 bg-danger/10',
};

/** Neutral pill: a fact, not a verdict. */
export const NEUTRAL_PILL = 'text-ink-body border-line bg-surface-elevated/40';

export interface BudgetInputs {
  rentPct: number;
  /** % of income, or % of expense when there is no income (see `subscriptionExp`). */
  subscriptionPct: number;
  hasIncome: boolean;
  lifestylePct: number;
  foodPctOfExpense: number;
  surplusPct: number;
  netCashflow: number;
}

const GRADES = [
  { g: 'A', label: 'ดีเยี่ยม', cls: LEVEL_PILL.ok },
  { g: 'B', label: 'ดี',      cls: LEVEL_PILL.ok },
  { g: 'C', label: 'พอใช้',   cls: LEVEL_PILL.warn },
  { g: 'D', label: 'ต้องปรับ', cls: LEVEL_PILL.over },
] as const;

/**
 * One grade for the whole period: each breached rule costs a step, a deficit costs two.
 * Rules measured against income (rent, WANT) only count when there is income to measure against.
 */
export function gradeBudget(x: BudgetInputs) {
  const subMax = x.hasIncome ? BUDGET_RULES.subscription.max : BUDGET_RULES.subscriptionExp.max;
  const breaches = [
    x.hasIncome && x.rentPct > BUDGET_RULES.rent.max && 'ที่พัก',
    x.subscriptionPct > subMax && 'บริการรายเดือน',
    x.hasIncome && x.lifestylePct > BUDGET_RULES.lifestyle.max && 'WANT',
    x.foodPctOfExpense > BUDGET_RULES.food.max && 'ค่าอาหาร',
    x.netCashflow < 0 ? 'ขาดดุล' : x.hasIncome && x.surplusPct < BUDGET_RULES.surplus.min && 'เงินเหลือน้อย',
  ].filter(Boolean) as string[];
  const score = breaches.length + (x.netCashflow < 0 ? 1 : 0);
  return { breaches, grade: GRADES[Math.min(score, GRADES.length - 1)] };
}

/** Diagonal hatch of money entered ahead or still expected. */
export const planHatch = (color: string): React.CSSProperties => ({
  backgroundColor: withAlpha(color, 0.12),
  backgroundImage: `repeating-linear-gradient(135deg, ${withAlpha(color, 0.7)} 0 1px, transparent 1px 6px)`,
});
