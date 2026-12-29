// src/views/Dashboard/components/MainChart/MainChartToolbarControls.tsx
import { memo } from 'react';
import { Layers } from 'lucide-react';
import { tc } from '@/constants/theme';
import { SEG_GROUP, segBtn } from '@/components/shared/panelParts';
import {
  ToolbarToggleSwitchProps,
  ToolbarViewModesProps,
  ToolbarAllocationSelectorProps,
} from './types';

// ==========================================
// SUBCOMPONENTS: TOOLBAR CONTROLS (leaf atoms)
// ==========================================

export const ToolbarToggleSwitch = memo(({ isActive, activeColor = 'bg-accent' }: ToolbarToggleSwitchProps) => (
  <div className={`relative w-7 h-4 rounded-none shrink-0 transition-colors duration-200 ${
    isActive ? `${activeColor} shadow-[inset_0_1px_2px_rgb(0_0_0/calc(0.15*var(--shadow-k)))]` : 'bg-canvas border border-line'
  }`}>
    <div className={`absolute top-1/2 -translate-y-1/2 left-[2px] w-2.5 h-2.5 rounded-none ease-out transition-[transform,background-color] duration-200 ${
      isActive ? 'bg-white translate-x-3.5 shadow-md' : 'bg-surface-elevated'
    }`} />
  </div>
));
ToolbarToggleSwitch.displayName = 'ToolbarToggleSwitch';

export const ToolbarViewModes = memo(({
  showSkeleton,
  isBreakdown,
  setIsBreakdown
}: ToolbarViewModesProps) => (
  <div className="flex gap-px bg-surface-elevated/60 p-px rounded-none shadow-[inset_0_1px_3px_rgb(0_0_0/calc(0.3*var(--shadow-k)))] bg-neutral-900 shrink-0">
    <button
      disabled={showSkeleton}
      onClick={() => setIsBreakdown(!isBreakdown)}
      aria-pressed={isBreakdown}
      title="แจกแจงแยกตามหมวดหมู่ค่าใช้จ่าย"
      className={`group px-3 py-1.5 rounded-none text-[11px] font-bold select-none flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed ${
        isBreakdown
          ? 'm-pick bg-accent/25 text-accent-ink shadow-xs'
          : 'bg-canvas text-slate-400 hover:text-slate-200 hover:bg-surface-elevated/50'
      }`}
    >
      <Layers className={`w-3.5 h-3.5 transition-colors duration-200 ${isBreakdown ? 'text-accent-ink' : 'text-slate-400'}`} />
      <span>แจกแจง</span>
      <ToolbarToggleSwitch isActive={isBreakdown} activeColor="bg-accent" />
    </button>
  </div>
));
ToolbarViewModes.displayName = 'ToolbarViewModes';

export const ToolbarAllocationSelector = memo(({
  showSkeleton,
  hideFixedExpenses, setHideFixedExpenses,
  hideWantExpenses, setHideWantExpenses
}: ToolbarAllocationSelectorProps) => {
  const isAll = !hideFixedExpenses && !hideWantExpenses;
  const isWantOnly = hideFixedExpenses && !hideWantExpenses;
  const isNeedOnly = !hideFixedExpenses && hideWantExpenses;

  return (
    <div role="group" aria-label="แสดงเฉพาะ" className={SEG_GROUP}>
      <button
        type="button"
        disabled={showSkeleton}
        aria-pressed={isAll}
        onClick={() => { setHideFixedExpenses(false); setHideWantExpenses(false); }}
        className={segBtn(isAll)}
        title="แสดงค่าใช้จ่ายทั้งหมด (NEED + WANT)"
      >
        ทั้งหมด
      </button>
      <button
        type="button"
        disabled={showSkeleton}
        aria-pressed={isNeedOnly}
        onClick={() => { setHideFixedExpenses(false); setHideWantExpenses(true); }}
        style={isNeedOnly ? { ['--tint-border-color' as string]: tc('alloc-need', 0.3) } : undefined}
        className={segBtn(isNeedOnly, 'bg-rose-950/40 text-rose-400 shadow-xs border tint-border')}
        title="ดูเฉพาะรายจ่ายจำเป็น (NEED)"
      >
        NEED
      </button>
      <button
        type="button"
        disabled={showSkeleton}
        aria-pressed={isWantOnly}
        onClick={() => { setHideFixedExpenses(true); setHideWantExpenses(false); }}
        style={isWantOnly ? { ['--tint-border-color' as string]: tc('warn', 0.3) } : undefined}
        className={segBtn(isWantOnly, 'bg-amber-950/40 text-amber-400 shadow-xs border tint-border')}
        title="ดูเฉพาะรายจ่ายตามใจ (WANT)"
      >
        WANT
      </button>
    </div>
  );
});
ToolbarAllocationSelector.displayName = 'ToolbarAllocationSelector';
