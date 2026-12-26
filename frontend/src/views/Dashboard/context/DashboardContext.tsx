import { createContext, use, ReactNode } from 'react';
import { TransactionDisplay, Category, CashflowGroup, DayType } from '@/types';
import type { AnalyticsResult } from '@/hooks/useAnalytics';

/** Partial: the first render and the tests may lack some figures */
export type DashboardAnalyticsResult = Partial<AnalyticsResult>;

export interface DashboardContextValue {
  transactions: TransactionDisplay[];
  categories: Category[];
  cashflowGroups?: CashflowGroup[];
  filterPeriod: string;
  getFilterLabel: (period?: string) => string;
  hideFixedExpenses: boolean;
  setHideFixedExpenses: React.Dispatch<React.SetStateAction<boolean>>;
  hideWantExpenses: boolean;
  setHideWantExpenses: React.Dispatch<React.SetStateAction<boolean>>;
  dashboardCategory: string | string[];
  setDashboardCategory: React.Dispatch<React.SetStateAction<string[]>>;
  chartGroupBy: string;
  setChartGroupBy: React.Dispatch<React.SetStateAction<string>>;
  /** false when the period is too long for the รายวัน chart (chartGroupBy is then already 'monthly') */
  dailyChartAllowed?: boolean;
  topXLimit: number;
  setTopXLimit: React.Dispatch<React.SetStateAction<number>>;
  analytics: DashboardAnalyticsResult;
  isLoading: boolean;
  dayTypeConfig: DayType[];
  dayTypes: Record<string, string>;
  showSkeleton?: boolean;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export interface DashboardProviderProps {
  children: ReactNode;
  value: DashboardContextValue;
}

export const DashboardProvider = ({ children, value }: DashboardProviderProps) => {
  return (
    <DashboardContext value={value}>
      {children}
    </DashboardContext>
  );
};

export const useDashboardContext = () => {
  const context = use(DashboardContext);
  if (!context) {
    throw new Error('useDashboardContext must be used within a DashboardProvider');
  }
  return context;
};
