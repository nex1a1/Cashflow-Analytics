// src/views/Dashboard/index.tsx
import { useEffect, useMemo, useState } from 'react';
import { Inbox, RotateCcw, WifiOff } from 'lucide-react';
import { DashboardProvider, type DashboardAnalyticsResult } from './context/DashboardContext';
import DashboardSkeleton from './components/DashboardSkeleton';

// Components
import SummaryCards, { DailyHabits, Limits, SpendingPlan } from './components/SummaryCards';
import SankeyPanel from './components/SankeyPanel';
import ExpenseProportion from './components/ExpenseProportion';
import MainChart from './components/MainChart';
import CashflowTable from './components/CashflowTable';
import PortfolioSnapshot from './components/PortfolioSnapshot';
import { effectiveChartGroupBy, isDailyChartAllowed } from '@/utils/chartGrouping';
import { TransactionDisplay, Category, CashflowGroup } from '../../types';

export interface DashboardViewProps {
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
  analytics: DashboardAnalyticsResult;
  isLoading: boolean;
  showPortfolio?: boolean;
  /** The last row load failed: `transactions` is empty because nothing arrived, not because nothing was recorded. */
  loadFailed?: boolean;
  onRetryLoad?: () => Promise<void>;
}

function LoadError({ onRetry }: { onRetry?: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    await onRetry?.();
    setRetrying(false);
  };
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 py-32 border border-line bg-surface text-center">
      <WifiOff className="w-12 h-12 text-danger" />
      <p className="text-lg font-bold text-ink-display">โหลดข้อมูลไม่สำเร็จ</p>
      <p className="text-sm text-ink-body">ข้อมูลที่บันทึกไว้ไม่ได้หายไป แอปติดต่อฐานข้อมูลไม่ได้ ตรวจว่า Docker เปิดอยู่แล้วลองอีกครั้ง</p>
      {onRetry && (
        <button
          type="button"
          onClick={retry}
          disabled={retrying}
          className="mt-1 flex items-center gap-2 px-4 py-2 text-sm font-bold bg-accent text-on-accent hover:bg-accent-active disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
        >
          <RotateCcw className="w-4 h-4" /> {retrying ? 'กำลังลองใหม่…' : 'ลองใหม่'}
        </button>
      )}
    </div>
  );
}

export default function DashboardView(props: DashboardViewProps) {
  const { transactions, isLoading } = props;
  
  // ── Logic: Smooth Loading Transition (Cold boot vs filter changes) ──
  const isInitialBoot = isLoading && (!transactions || transactions.length === 0);
  // Period loads are usually instant: swapping every widget to a skeleton and back read as a flicker.
  // Keep the previous numbers on screen and only show skeletons if the load is actually slow.
  const [slowLoad, setSlowLoad] = useState(false);
  useEffect(() => {
    if (!isLoading) { setSlowLoad(false); return; }
    const t = setTimeout(() => setSlowLoad(true), 400);
    return () => clearTimeout(t);
  }, [isLoading]);
  const showSkeleton = isLoading && slowLoad;

  // Memoize the context value to avoid recreating it on every single render
  const dailyChartAllowed = isDailyChartAllowed(props.filterPeriod);
  const dashboardContextValue = useMemo(() => ({
    ...props,
    // a saved "daily" choice waits (monthly shown) while the period is too long for it
    chartGroupBy: effectiveChartGroupBy(props.chartGroupBy, props.filterPeriod),
    dailyChartAllowed,
    showSkeleton
  }), [
    dailyChartAllowed,
    props.transactions,
    props.categories,
    props.cashflowGroups,
    props.filterPeriod,
    props.getFilterLabel,
    props.hideFixedExpenses,
    props.setHideFixedExpenses,
    props.hideWantExpenses,
    props.setHideWantExpenses,
    props.dashboardCategory,
    props.setDashboardCategory,
    props.chartGroupBy,
    props.setChartGroupBy,
    props.analytics,
    props.isLoading,
    showSkeleton
  ]);

  // Case 1: Initial Boot (No transactions loaded yet) -> Full Page Skeleton
  if (isInitialBoot) {
    return <DashboardSkeleton />;
  }

  // Case 2: The load failed -> say so; the empty state below would read as lost data
  if (props.loadFailed && transactions.length === 0) {
    return <LoadError onRetry={props.onRetryLoad} />;
  }

  // Case 3: Truly Empty State (Not loading and no transactions)
  if (transactions.length === 0 && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-32 border border-line bg-surface text-center">
        <Inbox className="w-12 h-12 text-ink-muted" />
        <p className="text-lg font-bold text-ink-display">ยังไม่มีข้อมูลสำหรับการวิเคราะห์</p>
        <p className="text-sm text-ink-body">เพิ่มรายการแรกด้วยปุ่ม "เพิ่มข้อมูลด่วน" ด้านบน หรือนำเข้าไฟล์ CSV จากเมนู "ข้อมูล"</p>
      </div>
    );
  }

  return (
    <DashboardProvider value={dashboardContextValue}>
      <div className="w-full pb-10 flex flex-col gap-4">

        <SummaryCards />
        <div className="grid grid-cols-[minmax(0,1fr)_440px] gap-4">
          <SankeyPanel />
          <Limits />
        </div>
        {/* keyed: a picked category or a what-if belongs to the period it was made in */}
        <ExpenseProportion key={props.filterPeriod} />

        <SpendingPlan />
        <div className="flex gap-4">
          <div className="flex-1 min-w-0"><MainChart /></div>
          <DailyHabits />
        </div>
        {props.showPortfolio !== false && <PortfolioSnapshot />}
        <CashflowTable />

      </div>
    </DashboardProvider>
  );
}
