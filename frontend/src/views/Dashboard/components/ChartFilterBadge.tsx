import { Filter, X } from 'lucide-react';
import { useDashboardContext } from '../context/DashboardContext';

/** Shown on panels that follow the main chart's filter, so a smaller total never looks like the real one. Click clears it. */
export function ChartFilterBadge() {
  const {
    hideFixedExpenses, setHideFixedExpenses, hideWantExpenses, setHideWantExpenses, dashboardCategory, setDashboardCategory,
  } = useDashboardContext();
  const cats = Array.isArray(dashboardCategory) ? dashboardCategory : [dashboardCategory || 'ALL'];
  const parts = [
    hideFixedExpenses && 'WANT',
    hideWantExpenses && 'NEED',
    !cats.includes('ALL') && (cats.length === 1 ? cats[0] : `${cats.length} หมวด`),
  ].filter(Boolean);
  if (parts.length === 0) return null;

  const clear = () => {
    setHideFixedExpenses(false);
    setHideWantExpenses(false);
    setDashboardCategory(['ALL']);
  };

  return (
    <button
      type="button"
      onClick={clear}
      title="ตัวกรองจากกราฟมีผลกับแผงนี้ด้วย คลิกเพื่อล้างตัวกรอง"
      aria-label={`กรองเฉพาะ ${parts.join(' · ')} คลิกเพื่อล้างตัวกรอง`}
      className="flex items-center gap-1 px-1.5 py-0.5 max-w-[200px] rounded-pill border border-line bg-accent/10 text-accent-ink text-[11px] font-bold hover:bg-accent/20 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-accent-ink"
    >
      <Filter className="w-3 h-3 shrink-0" />
      <span className="truncate">กรอง: {parts.join(' · ')}</span>
      <X className="w-3 h-3 shrink-0" />
    </button>
  );
}
