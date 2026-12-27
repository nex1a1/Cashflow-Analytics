// src/views/Dashboard/components/CashflowTable/types.ts
import React from 'react';
import type { DashboardAnalyticsResult } from '../../context/DashboardContext';
import { CashflowGroup, Category } from '@/types';

export interface MonthRow {
  monthStr: string;
  groups: Record<string, number>;
}

/** Alias: the table reads sortedCashflow / numMonths / monthlyCatMap */
export type Analytics = DashboardAnalyticsResult;

export interface HoveredGroupState {
  active: boolean;
  x: number;
  y: number;
  type?: 'group' | 'category';
  group: CashflowGroup;
  category?: Category;
  activeCats?: Category[];
}

export type MonthlyMap = Record<string, Record<string, number>>;

// ─── Calculation helper param types ────────────────────────────────────────────

export interface AdjustedGroupValueParams {
  groupId: string;
  row: MonthRow;
  excludedCategories: Set<string>;
  categories: Category[];
  filteredGroupMap: MonthlyMap;
  filteredCatMap: MonthlyMap;
  analytics: Analytics;
}

export interface AdjustedTotalParams {
  groups: CashflowGroup[];
  row: MonthRow | null;
  excludedGroups: Set<string>;
  excludedCategories: Set<string>;
  categories: Category[];
  filteredGroupMap: MonthlyMap;
  filteredCatMap: MonthlyMap;
  analytics: Analytics;
}

export interface ActiveMonthGroupTotalParams {
  groupId: string;
  activeMonths: MonthRow[];
  categories: Category[];
  excludedCategories: Set<string>;
  filteredGroupMap: MonthlyMap;
  filteredCatMap: MonthlyMap;
  analytics: Analytics;
}

// ─── Shared prop types ─────────────────────────────────────────────────────────

export interface BorderClasses {
  thinBorder: string;
  boundaryBorder: string;
  boxBorder: string;
}

export interface CommonTableProps extends BorderClasses {
  activeIncomeGroups: CashflowGroup[];
  activeExpenseGroups: CashflowGroup[];
  expandedGroups: Set<string>;
  toggleGroup: (groupId: string) => void;
  getActiveCatsForGroup: (groupId: string) => Category[];
  analytics: Analytics;
  handleMouseEnter: (e: React.MouseEvent<HTMLElement>, group: CashflowGroup) => void;
  handleCategoryMouseEnter?: (e: React.MouseEvent<HTMLElement>, group: CashflowGroup, category: Category) => void;
  handleMouseLeave: () => void;
  excludedMonths: Set<string>;
  toggleMonth: (monthStr: string) => void;
  excludedGroups: Set<string>;
  toggleGroupExclusion: (groupId: string) => void;
  excludedCategories: Set<string>;
  toggleCategoryExclusion: (catId: string) => void;
  categories: Category[];
  filteredCatMap: MonthlyMap;
  filteredGroupMap: MonthlyMap;
  isCycleMode: boolean;
}

export interface HeaderProps extends Omit<CommonTableProps, 'excludedMonths' | 'toggleMonth'> {
  // no additional props needed
}

export interface GroupCellsProps extends BorderClasses {
  g: CashflowGroup;
  idx: number;
  isLastGroup: boolean;
  isIncome: boolean;
  expandedGroups: Set<string>;
  getActiveCatsForGroup: (groupId: string) => Category[];
  row: MonthRow;
  excludedGroups: Set<string>;
  excludedCategories: Set<string>;
  categories: Category[];
  filteredGroupMap: MonthlyMap;
  filteredCatMap: MonthlyMap;
  analytics: Analytics;
  isExcluded: boolean;
}

export interface SummaryTrendCellProps {
  isExcluded: boolean;
  thinBorder: string;
  currentAdjustedExpense: number;
  prevAdjustedExpense: number;
}

export interface SummaryNetCellProps {
  isExcluded: boolean;
  thinBorder: string;
  netAmount: number;
}

export interface SummaryPctLeftCellProps {
  isExcluded: boolean;
  thinBorder: string;
  currentAdjustedIncome: number;
  netAmount: number;
}

export interface SummaryPctSpentCellProps {
  isExcluded: boolean;
  thinBorder: string;
  currentAdjustedIncome: number;
  currentAdjustedExpense: number;
}

export interface RowSummaryCellsProps {
  currentAdjustedIncome: number;
  currentAdjustedExpense: number;
  prevAdjustedExpense: number;
  isExcluded: boolean;
  thinBorder: string;
}

export interface RowProps extends CommonTableProps {
  row: MonthRow;
  isExcluded: boolean;
  isPartial: boolean;
  /** the month / pay cycle today falls in (still running) */
  isCurrent?: boolean;
}

export interface FooterProps extends Omit<CommonTableProps, 'toggleMonth' | 'toggleGroupExclusion' | 'toggleCategoryExclusion' | 'handleMouseEnter' | 'handleMouseLeave'> {
  // no additional props
}

export interface FilterToolbarProps {
  isFilterBarOpen: boolean;
  setIsFilterBarOpen: (updater: (prev: boolean) => boolean) => void;
  excludedAllocations: Set<string>;
  toggleAllocationFilter: (allocType: string) => void;
  resetFilters: () => void;
  totalExcludedCount: number;
}
