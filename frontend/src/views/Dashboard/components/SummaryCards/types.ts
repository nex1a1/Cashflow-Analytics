// src/views/Dashboard/components/SummaryCards/types.ts
import { LucideIcon } from 'lucide-react';
import type { HabitPulse } from '@/utils/analyticsAggregation';

export interface PrevTotals {
  income: number;
  expense: number;
  txCount: number;
  /** Like-for-like comparisons: this period's sums over the compared months (the delta uses these, not the card value). */
  current?: { income: number; expense: number };
  /** Compared months (YYYY-MM), set when some months of this period had nothing to compare with. */
  months?: string[];
  /** `months` are pay-cycle keys. */
  cycle?: boolean;
}

/** Headline figures; over several months they leave out months that have not started (see buildVitalTotals). */
export interface VitalTotals {
  income: number;
  expense: number;
  savings: number;
  net: number;
  savingsRate: number;
  planned: { income: number; expense: number; savings: number };
  /** Dated after today but inside the figures above: entered ahead, not received / spent yet. */
  ahead?: { income: number; expense: number };
}

export interface RentSub {
  rent: number;
  electricity: number;
  internet: number;
  water: number;
}

export interface SubscriptionService {
  name: string;
  icon?: string;
  amount: number;
}

export interface WantCategory {
  id: string | number;
  name: string;
  icon: string;
  color?: string;
  amount: number;
  pctOfWant: number;
}

export interface PaceStatus {
  label: string;
  color: string;
  bg: string;
}

export interface EomStatus {
  label: string;
  color: string;
  bg: string;
  border: string;
}

export interface ForecastingDetails {
  currentDay: number;
  lastDayOfMonth: number;
  remainingDays: number;
  monthProgressPct: number;
  fixedTotal: number;
  variableUpToToday: number;
  projectedVariableRemaining: number;
  actualDailyVariableAvg: number;
  projectedSurplusPct: number;
  maxAllowedExpense: number;
  requiredReduction: number;
  requiredDailyReduction: number;
  actualDailySeries: number[];
  paceStatus: PaceStatus;
  eomStatus: EomStatus;
  /** Monthly bills seen in earlier months with no row yet this month: already inside fixedTotal. */
  pendingFixed: number;
  pendingFixedItems: { name: string; amount: number }[];
  /** Monthly income with no row yet this month: already inside maxAllowedExpense. */
  estimatedIncome: number;
  /** Spent on unusually big days, left out of the pace carried over the remaining days (still counted as spent). */
  oneOffExcluded: number;
  /** Rows planned ahead that the daily pace does not already cover (a bill, a trip, a lumpy group), counted once. */
  plannedAhead: number;
  /** Expense that leaves the leftover target (BUDGET_RULES.surplus.min) of income. */
  targetExpense: number;
  /** How far the forecast is above targetExpense. */
  targetShortfall: number;
  /** Per-day spending that still reaches targetExpense. */
  safeToSpendForTarget: number;
  /** Month end if the remaining days cost what they did in the units before, or what they cost now; null without enough history. Not a probability. */
  projectedRange: { low: number; high: number } | null;
}

export interface SummaryAnalytics {
  // Vitals
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  savingsRate: number;
  totalSavings: number;
  datesInPeriod?: string[];
  /** Days of the period up to today (the whole period once it is over): the divisor of every per-day average. */
  elapsedDays?: number;
  /** The whole period is still to come: every figure is plan. */
  notStarted?: boolean;
  filterPeriod?: string;
  /** NEED / WANT bills (rent, subscriptions) for the whole period: spread over every day of it. */
  billNeed?: number;
  billWant?: number;
  /** NEED / WANT habit spend (not bills) dated up to today: averaged over elapsedDays. */
  habitNeedSoFar?: number;
  habitWantSoFar?: number;
  /** No-spend days and small spends up to today. */
  habitPulse?: HabitPulse;
  prevTotals?: PrevTotals;
  vitals?: VitalTotals;
  periodLabel?: string;
  // Strategic
  /** All expense per day, rent included. */
  dailyAvg: number;
  /** Expense per day without the rent group: what the days themselves cost. */
  livingDailyAvg: number;
  foodPercentage: number | string;
  foodTotal: number;
  foodDailyAvg: number;
  /** Food dated after today: counted in foodTotal, left out of foodDailyAvg. */
  foodAhead?: number;
  foodPctOfIncome: number | string;
  foodWorkdayAvg: number;
  foodHolidayAvg: number;
  dailyWorkdayAvg: number;
  dailyHolidayAvg: number;
  maxFoodDayAmount: number;
  /** WANT spending in the period. */
  wantTotal: number;
  /** NEED spending in the period. */
  needTotal: number;
  topWantCategories?: WantCategory[];
  rentPercentage: number | string;
  rentTotal: number;
  rentSub?: RentSub;
  subscriptionTotal: number;
  subscriptionPctOfIncome: number | string;
  subscriptionPercentage: number | string;
  subscriptionCount: number;
  subscriptionSub?: Record<string, number>;
  topSubscriptionServices?: SubscriptionService[];
  // Forecasting
  showForecasting?: boolean;
  projectedExpense: number;
  safeToSpend: number;
  projectedSurplus: number;
  forecastingDetails?: ForecastingDetails;
  isSingleMonthView?: boolean;
}

export interface BreakdownEntry {
  key: string | number;
  icon?: string;
  iconColor?: string;
  label: string;
  amount: number;
  pctLabel: string;
}

export interface StrategicCardShellProps {
  icon: LucideIcon;
  /**
   * `bg-*` of a left edge bar, only when the card is in trouble (a bar, not a border: the global border lock greys
   * every border). Omitted, the card has no coloured edge — the hero number already carries its colour.
   */
  edgeClass?: string;
  label: string;
  badge?: React.ReactNode;
  thresholdRow?: React.ReactNode;
  /** Title of the detail view that covers the card on hover / keyboard focus. */
  overlayTitle?: string;
  overlayBadge?: React.ReactNode;
  overlayBody?: React.ReactNode;
  showOverlay?: boolean;
  children: React.ReactNode;
}
