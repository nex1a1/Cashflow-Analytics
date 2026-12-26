// Sorted lists for the cards: categories, groups, NEED / WANT / SAVE, top wants and subscriptions.
import type { Category, CashflowGroup } from '@/types';
import { BUDGET_RULES } from '@/constants/budgetRules';
import { tc, ALLOCATION_COLORS } from '@/constants/theme';
import type { CatLookup } from './types';
import type { AllocGroupEntry, SubscriptionItem, Totals } from './state';

// catMapData already holds only rows that passed the dashboard filter; rows of a deleted category are left out
export function buildSortedCategories(catMapData: Record<string, number>, catMapLookup: CatLookup, chartTotal: number, categories: Category[], catPlanMapData: Record<string, number> = {}) {
  return Object.entries(catMapData)
    .map(([catId, amount]) => {
      const catObj: Partial<Category> = catMapLookup[catId] || { name: 'อื่นๆ', icon: 'package', color: tc('ink-body'), order_index: 999 };
      return {
        id: catId,
        name: catObj.name,
        icon: catObj.icon || 'package',
        color: catObj.color || tc('ink-body'),
        amount: Number(amount),
        planAmount: Math.min(Number(amount), catPlanMapData[catId] || 0),
        percentage: chartTotal > 0 ? ((Number(amount) / chartTotal) * 100).toFixed(1) : '0.0',
        cashflow_group_id: catObj.cashflowGroup || catObj.cashflow_group_id,
        order_index: catObj.order_index ?? 999
      };
    })
    .filter(c => categories.some(fc => fc.id === c.id))
    .sort((a, b) => b.amount - a.amount);
}

interface GroupCategoryEntry {
  id: string;
  name: string;
  amount: number;
  icon?: string | null;
  color?: string | null;
  order_index: number;
  relativePercentage?: string | number;
}

export function buildGroupBreakdown(
  catMapData: Record<string, number>,
  catMapLookup: CatLookup,
  groupTotals: Record<string, number>,
  cashflowGroups: CashflowGroup[],
  numMonths: number,
  chartTotal: number
) {
  const groupCatsMap: Record<string, GroupCategoryEntry[]> = {};
  Object.entries(catMapData).forEach(([catId, amount]) => {
    const catObj = catMapLookup[catId];
    if (catObj?.type !== 'expense') return;
    const gId = catObj.cashflowGroup;
    if (!gId || groupTotals[gId] === undefined) return;

    if (!groupCatsMap[gId]) groupCatsMap[gId] = [];
    groupCatsMap[gId].push({
      id: catId,
      name: catObj.name,
      amount,
      icon: catObj.icon,
      color: catObj.color,
      order_index: catObj.order_index || 999
    });
  });

  Object.keys(groupCatsMap).forEach(gId => {
    const total = groupTotals[gId] || 0;
    groupCatsMap[gId] = groupCatsMap[gId]
      .map(c => ({
        ...c,
        relativePercentage: total > 0 ? ((c.amount / total) * 100).toFixed(0) : 0
      }))
      .sort((a, b) => (a.order_index - b.order_index) || (b.amount - a.amount));
  });

  const sortedGroups = cashflowGroups
    .filter(g => g.type === 'expense' && (groupTotals[g.id] || 0) > 0)
    .map(g => ({
      id: g.id,
      name: g.name,
      amount: groupTotals[g.id],
      percentage: chartTotal > 0 ? ((groupTotals[g.id] / chartTotal) * 100).toFixed(1) : 0,
      avgPerMonth: groupTotals[g.id] / numMonths,
      icon: g.icon,
      color: g.color || tc('ink-muted'),
      allocation_type: g.allocation_type,
      order_index: g.order_index || 999,
      categories: groupCatsMap[g.id] || []
    }))
    .sort((a, b) => (a.order_index - b.order_index) || (b.amount - a.amount));

  return { sortedGroups };
}

export function buildAllocationBreakdown(
  allocPlanTotals: Record<string, number>,
  allocTotals: Record<string, number>,
  allocGroupsMap: Record<string, AllocGroupEntry[]>,
  totals: Totals,
  netCashflow: number
) {
  Object.keys(allocGroupsMap).forEach(key => {
    const total = allocTotals[key] || 0;
    allocGroupsMap[key] = allocGroupsMap[key]
      .map(g => ({
        ...g,
        relativePercentage: total > 0 ? ((g.amount / total) * 100).toFixed(0) : 0
      }))
      .sort((a, b) => b.amount - a.amount);
  });

  const explicitSavings = allocTotals.savings || 0;
  // netCashflow = income − expense still contains the money that was invested (savings is its own group type,
  // not an expense), so only what is left after the savings rows is "unspent" — otherwise it is counted twice
  const unspentSurplus = Math.max(0, netCashflow - (totals.savings || 0));
  const totalSavingsActual = explicitSavings + unspentSurplus;

  const allocationItems = [
    { id: 'needs', name: 'NEED', planAmount: allocPlanTotals.need || 0, amount: allocTotals.need, color: ALLOCATION_COLORS.need, icon: 'home', target: 50, groups: allocGroupsMap.need },
    { id: 'wants', name: 'WANT', planAmount: allocPlanTotals.want || 0, amount: allocTotals.want, color: ALLOCATION_COLORS.want, icon: 'shopping-bag', target: 30, groups: allocGroupsMap.want },
    { id: 'savings', name: 'SAVE', planAmount: 0, amount: Math.max(0, totalSavingsActual), color: ALLOCATION_COLORS.savings, icon: 'landmark', target: BUDGET_RULES.surplus.min, groups: allocGroupsMap.savings }
  ];

  let allocationTotal = totals.income;
  const totalAllocated = allocTotals.need + allocTotals.want + totalSavingsActual;
  if (totals.income <= 0 || totals.income < totalAllocated) {
    allocationTotal = totalAllocated;
  }
  const sortedAllocation = allocationItems.map(item => ({
    ...item,
    percentage: allocationTotal > 0 ? ((item.amount / allocationTotal) * 100).toFixed(1) : 0
  }));

  return { sortedAllocation };
}

export function calculateTopWantCategories(wantCatMapData: Record<string, number>, catMapLookup: CatLookup, variableTotal: number) {
  return Object.entries(wantCatMapData)
    .map(([catId, amount]) => {
      const catObj: Partial<Category> = catMapLookup[catId] || { name: 'อื่นๆ', icon: 'shopping-bag', color: tc('warn') };
      return {
        id: catId,
        name: catObj.name,
        icon: catObj.icon || 'shopping-bag',
        color: catObj.color || tc('warn'),
        amount: Number(amount),
        allocation_type: 'want',
        pctOfWant: variableTotal > 0 ? ((Number(amount) / variableTotal) * 100).toFixed(0) : '0'
      };
    })
    .filter(c => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 4);
}

interface SubscriptionService {
  name: string;
  amount: number;
  count: number;
  icon: string;
  categoryName?: string;
}

export function calculateTopSubscriptionServices(subscriptionItems: SubscriptionItem[], catMapLookup: CatLookup) {
  const map: Record<string, SubscriptionService> = {};
  (subscriptionItems || []).forEach(item => {
    const key = (item.description || item.categoryName || 'บริการรายเดือน').trim();
    if (!map[key]) {
      let icon = 'repeat';
      const lowerKey = key.toLowerCase();
      const catObj = catMapLookup[item.categoryId];
      if (catObj?.icon) {
        icon = catObj.icon;
      } else if (lowerKey.includes('ai') || lowerKey.includes('gpt') || lowerKey.includes('gemini') || lowerKey.includes('claude') || lowerKey.includes('bot')) {
        icon = 'bot';
      } else if (lowerKey.includes('netflix') || lowerKey.includes('youtube') || lowerKey.includes('spotify') || lowerKey.includes('disney')) {
        icon = 'popcorn';
      } else if (lowerKey.includes('shopee') || lowerKey.includes('lazada') || lowerKey.includes('lineman') || lowerKey.includes('grab')) {
        icon = 'shopping-bag';
      }

      map[key] = {
        name: key,
        amount: 0,
        count: 0,
        icon,
        categoryName: item.categoryName
      };
    }
    map[key].amount += item.amount;
    map[key].count += 1;
  });

  return Object.values(map)
    .filter(s => s.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 4);
}

