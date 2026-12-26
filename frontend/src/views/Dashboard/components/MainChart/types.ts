// src/views/Dashboard/components/MainChart/types.ts
import React from 'react';
import { Category } from '@/types';

export interface ChartGroupBySwitcherProps {
  chartGroupBy: string;
  setChartGroupBy: (v: string) => void;
}

export interface ViewTypeSwitcherProps {
  chartViewType: string;
  setChartViewType: (v: string) => void;
  setIsBreakdown: (v: boolean | ((prev: boolean) => boolean)) => void;
  isSingleMonth?: boolean;
}

export interface SankeyControlsProps {
  sankeyMode: string;
  setSankeyMode: (v: string) => void;
  sankeySortMode: string;
  setSankeySortMode: (v: string) => void;
  showSkeleton?: boolean;
}

export interface MainChartHeaderProps {
  chartViewType: string;
  setChartViewType: (v: string) => void;
  chartGroupBy: string;
  setChartGroupBy: (v: string) => void;
  setIsBreakdown: (v: boolean | ((prev: boolean) => boolean)) => void;
  filterPeriod: string;
  mainChartType?: string;
  isBreakdown: boolean;
  dailyDisabled?: boolean;
}

export interface MainChartCategorySelectorProps {
  dashboardCategory: string | string[];
  setDashboardCategory: (v: string[]) => void;
  categories: Category[];
  categoriesWithData: Set<string>;
  searchQuery: string;
  setSearchQuery: (v: string) => void;
}

export interface MainChartFilterMenuProps {
  showSkeleton?: boolean;
  showCatMenu: boolean;
  setShowCatMenu: (v: boolean | ((prev: boolean) => boolean)) => void;
  filterMenuRef: React.RefObject<HTMLDivElement | null>;
  dashboardCategory: string | string[];
  setDashboardCategory: (v: string[]) => void;
  categories: Category[];
  categoriesWithData: Set<string>;
  isLogScale: boolean;
  setIsLogScale: (v: boolean | ((prev: boolean) => boolean)) => void;
  hideFixedExpenses: boolean;
  setHideFixedExpenses: (v: boolean) => void;
  hideWantExpenses: boolean;
  setHideWantExpenses: (v: boolean) => void;
}

export interface BreakdownLegendItemProps {
  category: Category;
  isActive: boolean;
  onToggle: (catName: string) => void;
}

export interface BreakdownLegendProps {
  categories: Category[];
  categoriesWithData: Set<string>;
  dashboardCategory: string | string[];
  setDashboardCategory: (v: string[]) => void;
}

/** One series of the main chart, before the plan look is applied. */
export interface ChartSeries {
  label?: string;
  type?: string;
  data?: number[];
  borderColor?: string;
  backgroundColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  tension?: number;
  fill?: boolean;
  pointRadius?: number;
  pointBackgroundColor?: string;
  pointBorderColor?: string;
  pointBorderWidth?: number;
  yAxisID?: string;
  hidden?: boolean;
}

type PerPoint<T> = T | ((ctx: { dataIndex: number }) => T);

/** After applyPlanStyle: colours of a series with a "now" are picked per point. */
export interface PlannedSeries extends Omit<ChartSeries, 'backgroundColor' | 'pointBackgroundColor' | 'pointBorderColor'> {
  backgroundColor?: PerPoint<string | CanvasPattern | undefined>;
  pointBackgroundColor?: PerPoint<string | undefined>;
  pointBorderColor?: PerPoint<string | undefined>;
  segment?: { borderDash: (ctx: { p1DataIndex: number }) => number[] | undefined };
}

export type LegendDataset = PlannedSeries;

export interface StandardLegendItemProps {
  dataset: LegendDataset;
  isHidden: boolean;
  onToggle: (label: string) => void;
}

export interface StandardLegendProps {
  legendDatasets: LegendDataset[];
  hiddenDatasets: string[];
  setHiddenDatasets: React.Dispatch<React.SetStateAction<string[]>>;
}

export interface MainChartLegendProps {
  legendDatasets: LegendDataset[];
  hiddenDatasets: string[];
  setHiddenDatasets: React.Dispatch<React.SetStateAction<string[]>>;
  isBreakdown: boolean;
  dashboardCategory: string | string[];
  setDashboardCategory: (v: string[]) => void;
  categories: Category[];
  categoriesWithData: Set<string>;
  /** the chart has future (plan) points → show the plan key */
  hasPlan?: boolean;
}

export interface ToolbarToggleSwitchProps {
  isActive: boolean;
  activeColor?: string;
}

export interface ToolbarViewModesProps {
  showSkeleton?: boolean;
  isBreakdown: boolean;
  setIsBreakdown: (v: boolean | ((prev: boolean) => boolean)) => void;
}

export interface ToolbarAllocationSelectorProps {
  showSkeleton?: boolean;
  hideFixedExpenses: boolean;
  setHideFixedExpenses: (v: boolean) => void;
  hideWantExpenses: boolean;
  setHideWantExpenses: (v: boolean) => void;
}

export interface MainChartToolbarProps {
  chartViewType: string;
  showSkeleton?: boolean;
  isBreakdown: boolean;
  setIsBreakdown: (v: boolean | ((prev: boolean) => boolean)) => void;
  isLogScale: boolean;
  setIsLogScale: (v: boolean | ((prev: boolean) => boolean)) => void;
  hideFixedExpenses: boolean;
  setHideFixedExpenses: (v: boolean) => void;
  hideWantExpenses: boolean;
  setHideWantExpenses: (v: boolean) => void;
  sankeyMode: string;
  setSankeyMode: (v: string) => void;
  sankeySortMode: string;
  setSankeySortMode: (v: string) => void;
  showCatMenu: boolean;
  setShowCatMenu: (v: boolean | ((prev: boolean) => boolean)) => void;
  filterMenuRef: React.RefObject<HTMLDivElement | null>;
  dashboardCategory: string | string[];
  setDashboardCategory: (v: string[]) => void;
  categories: Category[];
  categoriesWithData: Set<string>;
}
