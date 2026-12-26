// Headline totals, percentages and the backend summary that can replace the client-side sums.
import { isSingleUnitPeriod } from '@/utils/payCycle';
import type { AnalyticsSummary, CashflowMap } from './types';
import type { Totals } from './state';
import { sumOver } from './dailyStats';

export function applyBackendSummaryTotals(totals: Totals, summaryData: AnalyticsSummary | null | undefined) {
  if (!summaryData?.summary) return;
  totals.income = summaryData.summary.income;
  totals.expense = summaryData.summary.expense;
  totals.savings = summaryData.summary.savings;
}

export function applyBackendMonthlyCashflow(cashflowMap: CashflowMap, summaryData: AnalyticsSummary | null | undefined) {
  if (!summaryData?.monthly) return;
  summaryData.monthly.forEach(m => {
    cashflowMap[m.month] = {
      monthStr: m.month, income: m.income, totalExp: m.expense, totalSav: m.savings, groups: m.groups || {}
    };
  });
}

/** Top of the spend heat scale: the 90th-percentile day, so one huge day does not wash out the rest. */
export function calculateGlobalMaxThreshold(globalDailySum: Record<string, number>) {
  const globalValues = Object.values(globalDailySum).filter(v => v > 0).sort((a, b) => a - b);
  if (globalValues.length === 0) return 100;
  const p90Index = Math.floor(globalValues.length * 0.9);
  return globalValues[p90Index] || globalValues[globalValues.length - 1];
}

export function calculateSavingsMetrics(totals: Totals, uniqueMonthsSet: Set<string>) {
  const actualSavings = totals.income - totals.expense;
  const numMonths = uniqueMonthsSet.size || 1;
  const savingsRate = totals.income > 0 ? Number.parseFloat(((actualSavings / totals.income) * 100).toFixed(1)) : 0;
  return { numMonths, savingsRate };
}

export function calculateFinancialPercentages(totals: Totals) {
  const hasExp = totals.expense > 0;
  const hasInc = totals.income > 0;
  return {
    foodPercentage: hasExp ? ((totals.food / totals.expense) * 100).toFixed(1) : 0,
    foodPctOfIncome: hasInc ? ((totals.food / totals.income) * 100).toFixed(1) : 0,
    rentPercentage: hasInc ? ((totals.rent / totals.income) * 100).toFixed(1) : 0,
    subscriptionPercentage: hasExp ? ((totals.subscription / totals.expense) * 100).toFixed(1) : 0,
    subscriptionPctOfIncome: hasInc ? ((totals.subscription / totals.income) * 100).toFixed(1) : 0,
  };
}

export interface VitalTotals {
  income: number; expense: number; savings: number; net: number; savingsRate: number;
  /** Rows entered ahead in months / cycles that have not started, left out of the figures above. */
  planned: { income: number; expense: number; savings: number };
  /** Rows dated after today that ARE in the figures above: entered ahead, not received / spent yet. */
  ahead: { income: number; expense: number };
}

/**
 * The headline cards over several months count what has happened (months that have started), like the table footer.
 * A single month, or a period wholly in the future, keeps everything: there the rows ahead are the point.
 */
export function buildVitalTotals(
  totals: Totals, planTotals: VitalTotals['planned'], filterPeriod: string, datesInPeriod: string[], todayIso: string,
  incomeByDay: Record<string, number>,
): VitalTotals {
  const hasPlan = planTotals.income !== 0 || planTotals.expense !== 0 || planTotals.savings !== 0;
  const split = hasPlan && !isSingleUnitPeriod(filterPeriod) && datesInPeriod.length > 0 && datesInPeriod[0] <= todayIso;
  const planned = split ? planTotals : { income: 0, expense: 0, savings: 0 };
  const income = totals.income - planned.income;
  const expense = totals.expense - planned.expense;
  const savings = (totals.savings || 0) - planned.savings;
  const net = income - expense;
  const savingsRate = income > 0 ? Number.parseFloat(((net / income) * 100).toFixed(1)) : 0;
  const later = datesInPeriod.filter(d => d > todayIso);
  const ahead = {
    income: sumOver(incomeByDay, later) - planned.income,
    expense: sumOver(totals.expenseDailyMap, later) - planned.expense,
  };
  return { income, expense, savings, net, savingsRate, planned, ahead };
}

