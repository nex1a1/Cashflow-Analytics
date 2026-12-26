// Shapes shared by the analytics files.
import type { Category } from '@/types';
import type { CashflowMonthData } from '@/utils/analyticsHelpers';

/** Backend `/analytics/summary` answer (calendar-month grouped). */
export interface AnalyticsSummary {
  summary?: { income: number; expense: number; savings: number };
  monthly?: Array<{ month: string; income: number; expense: number; savings: number; groups?: Record<string, number> }>;
}

export type CatLookup = Record<string, Category>;
export type CashflowMap = Record<string, CashflowMonthData>;
