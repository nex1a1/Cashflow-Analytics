import { useMemo } from 'react';
import { formatMoney, hexToRgb } from '@/utils/formatters';
import { useDashboardContext } from '../context/DashboardContext';
import { isDateInFilter } from '@/utils/dateHelpers';
import { AllocationType, TransactionDisplay, CashflowGroup, Category, GroupType } from '@/types';
import { tc, ALLOCATION_COLORS } from '@/constants/theme';
interface SankeyEngineProps {
  chartViewType: string;
  sankeySortMode: string;
  sankeyMode?: string;
}

type AllocTotals = Record<AllocationType, number>;
/** Rows arrive with order_index; the sort also reads the older camelCase spelling. */
type Ordered = { orderIndex?: number };
type SankeyGroup = CashflowGroup & Ordered;
type SankeyCategory = Category & Ordered;
type CategoryWithTotal = SankeyCategory & { catTotal: number };
type CategoryWithAllocs = CategoryWithTotal & { groupType?: GroupType; allocs: AllocTotals };
interface GroupTotal extends Ordered { groupId: string; amount: number; g: SankeyGroup }

/** One link of the diagram; the tooltip reads it back from the dataset. */
export interface SankeyFlow {
  from: string;
  to: string;
  flow: number;
  color?: string | null;
  percent: string;
  allocBreakdown?: AllocTotals & { total: number; catName: string };
}

/** The part of Chart.js' scriptable context the flow colours read. */
interface FlowContext { dataset?: { data?: SankeyFlow[] }; dataIndex: number }

/** What every builder needs; each one adds to `flows`, `priority` and `column`. */
interface FlowBuilderInput {
  totalInc: number;
  isSurplus: boolean;
  labelTotalCash: string;
  flows: SankeyFlow[];
  priority: Record<string, number>;
  column: Record<string, number>;
}
interface IncomeFlowsInput extends FlowBuilderInput {
  sortedGroupTotals: GroupTotal[];
  deficitAmount: number;
  labelOverspent: string;
}
interface SpendingFlowsInput extends FlowBuilderInput {
  totalSav: number;
  netSavings: number;
  labelRemaining: string;
  categories: SankeyCategory[];
  categoryTotals: Record<string, number>;
  sankeySortMode: string;
}
interface AllocationFlowsInput extends SpendingFlowsInput {
  catAllocTotals: Record<string, AllocTotals>;
  groupMap: Record<string, SankeyGroup>;
}
interface StandardFlowsInput extends SpendingFlowsInput {
  totalExp: number;
  sortedGroupTotals: GroupTotal[];
}

// ─── Sankey layout invariants ───────────────────────────────────────────────
// `column` (0-4) is shared across every builder and must stay in lockstep with the
// 5-column layout (Income -> Total Cash -> Alloc/Expense -> Groups -> Categories).
// `priority` only has to be unique *within one render*: buildIncomeSankeyFlows always runs,
// paired with exactly one of buildAllocationSankeyFlows OR buildStandardSankeyFlows (sankeyMode
// picks one, never both) — so the ALLOC_* and STANDARD_* bands below may safely reuse the same
// numbers as each other, but must never collide with the INCOME band, which always coexists.
const SANKEY_COLUMN = {
  INCOME: 0,
  TOTAL_CASH: 1,
  ALLOCATION: 2,
  EXPENSE_MAIN: 2,
  CAT_ALLOC: 3,
  EXPENSE_GROUP: 3,
  CAT: 4,
} as const;

const SANKEY_PRIORITY = {
  INCOME_OVERSPENT: 900,
  TOTAL_CASH: 1000,
  ALLOC_NEED: 1400,
  STANDARD_SAVINGS: 1500,
  ALLOC_WANT: 1600,
  ALLOC_SAV: 1800,
  ALLOC_NEED_CATS_BASE: 2000,
  STANDARD_EXPENSE: 2000,
  ALLOC_WANT_CATS_BASE: 3000,
  STANDARD_EXPENSE_GROUPS_BASE: 3000,
  ALLOC_SAV_CATS_BASE: 4000,
  REMAINING: -1,
} as const;

function formatPercent(val: number, total: number, suffix = ''): string {
  if (!total || total <= 0) return '0.0' + suffix;
  const pct = (val / total) * 100;
  return (Number.isFinite(pct) ? pct.toFixed(1) : '0.0') + suffix;
}

function resolveTransactionAllocation(t: TransactionDisplay, group: CashflowGroup): AllocationType | null {
  if (group.type === 'savings') return 'savings';
  if (group.type === 'expense') {
    return t.allocation_type || group.allocation_type || 'want';
  }
  return null;
}

function recordCategoryAllocation(catAllocTotals: Record<string, AllocTotals>, catId: string, alloc: AllocationType | null, amt: number) {
  if (!alloc || !['need', 'want', 'savings'].includes(alloc)) return;
  if (!catAllocTotals[catId]) {
    catAllocTotals[catId] = { need: 0, want: 0, savings: 0 };
  }
  catAllocTotals[catId][alloc] = (catAllocTotals[catId][alloc] || 0) + amt;
}

interface TransactionTallies {
  filterPeriod: string;
  categoryMap: Map<string, SankeyCategory>;
  groupMap: Record<string, SankeyGroup>;
  categoryTotals: Record<string, number>;
  catAllocTotals: Record<string, AllocTotals>;
}

function processSankeyTransaction(
  t: TransactionDisplay & { is_deleted?: number | boolean },
  { filterPeriod, categoryMap, groupMap, categoryTotals, catAllocTotals }: TransactionTallies
) {
  if (t.is_deleted) return;
  if (!isDateInFilter(t.date, filterPeriod)) return;

  const amt = Number.parseFloat(String(t.amount)) || 0;
  const cat = t.category_id ? categoryMap.get(t.category_id) : categoryMap.get(t.category);
  if (!cat || categoryTotals[cat.id] === undefined) return;

  categoryTotals[cat.id] += amt;

  if (!cat.cashflow_group_id && !cat.cashflowGroup) return;
  const groupId = cat.cashflow_group_id || cat.cashflowGroup;
  const group = groupMap[groupId as string];
  if (!group) return;

  const alloc = resolveTransactionAllocation(t, group);
  recordCategoryAllocation(catAllocTotals, cat.id, alloc, amt);
}

function buildIncomeSankeyFlows({
  sortedGroupTotals, totalInc, deficitAmount, isSurplus,
  labelTotalCash, labelOverspent, flows, priority, column
}: IncomeFlowsInput) {
  priority[labelTotalCash] = SANKEY_PRIORITY.TOTAL_CASH;
  column[labelTotalCash] = SANKEY_COLUMN.TOTAL_CASH;
  priority[labelOverspent] = SANKEY_PRIORITY.INCOME_OVERSPENT;
  column[labelOverspent] = SANKEY_COLUMN.INCOME;

  sortedGroupTotals.filter(item => item.g.type === 'income').forEach(({ amount, g }, idx) => {
    const groupLabel = `${g.name} (${formatMoney(amount)})`;
    flows.push({
      from: groupLabel,
      to: labelTotalCash,
      flow: amount,
      color: g.color,
      percent: formatPercent(amount, totalInc, '% ของรายรับ')
    });
    priority[groupLabel] = idx + 1;
    column[groupLabel] = SANKEY_COLUMN.INCOME;
  });

  if (!isSurplus && deficitAmount > 0) {
    flows.push({
      from: labelOverspent,
      to: labelTotalCash,
      flow: deficitAmount,
      color: tc('expense'),
      percent: 'ขาดดุล'
    });
  }
}

function buildAllocationSankeyFlows({
  catAllocTotals, totalSav, totalInc, netSavings, isSurplus,
  labelTotalCash, labelRemaining, flows, priority, column,
  categories, categoryTotals, groupMap, sankeySortMode
}: AllocationFlowsInput) {
  let totalNeed = 0;
  let totalWant = 0;
  let totalAllocSav = 0;

  Object.values(catAllocTotals).forEach(allocs => {
    totalNeed += allocs.need || 0;
    totalWant += allocs.want || 0;
    totalAllocSav += allocs.savings || 0;
  });
  if (totalAllocSav === 0 && totalSav > 0) totalAllocSav = totalSav;

  const labelNeed = `NEED จำเป็น (${formatMoney(totalNeed)})`;
  const labelWant = `WANT ตามใจ (${formatMoney(totalWant)})`;
  const labelSav = `SAVE ลงทุน (${formatMoney(totalAllocSav)})`;

  if (totalNeed > 0) {
    flows.push({
      from: labelTotalCash,
      to: labelNeed,
      flow: totalNeed,
      color: ALLOCATION_COLORS.need,
      percent: formatPercent(totalNeed, totalInc, '% ของรายรับ')
    });
  }

  if (totalWant > 0) {
    flows.push({
      from: labelTotalCash,
      to: labelWant,
      flow: totalWant,
      color: ALLOCATION_COLORS.want,
      percent: formatPercent(totalWant, totalInc, '% ของรายรับ')
    });
  }

  if (totalAllocSav > 0) {
    flows.push({
      from: labelTotalCash,
      to: labelSav,
      flow: totalAllocSav,
      color: ALLOCATION_COLORS.savings,
      percent: formatPercent(totalAllocSav, totalInc, '% ของรายรับ')
    });
  }

  if (isSurplus && netSavings > 0) {
    flows.push({
      from: labelTotalCash,
      to: labelRemaining,
      flow: netSavings,
      color: tc('income'),
      percent: formatPercent(netSavings, totalInc, '% ของรายรับ')
    });
  }

  priority[labelNeed] = SANKEY_PRIORITY.ALLOC_NEED;
  column[labelNeed] = SANKEY_COLUMN.ALLOCATION;
  priority[labelWant] = SANKEY_PRIORITY.ALLOC_WANT;
  column[labelWant] = SANKEY_COLUMN.ALLOCATION;
  priority[labelSav] = SANKEY_PRIORITY.ALLOC_SAV;
  column[labelSav] = SANKEY_COLUMN.ALLOCATION;
  priority[labelRemaining] = SANKEY_PRIORITY.REMAINING;
  column[labelRemaining] = SANKEY_COLUMN.ALLOCATION;

  const categoriesWithData = categories
    .map((cat): CategoryWithAllocs => {
      const groupId = cat.cashflow_group_id || cat.cashflowGroup;
      const g = groupMap[groupId as string];
      const allocs = catAllocTotals[cat.id] || { need: 0, want: 0, savings: 0 };
      const catTotal = categoryTotals[cat.id] || 0;
      // rows with an allocation outside need/want/savings were not bucketed: count the category as WANT
      if (g?.type === 'expense' && catTotal > 0 && !allocs.need && !allocs.want && !allocs.savings) {
        allocs.want = catTotal;
      }
      return { ...cat, groupType: g?.type, catTotal, allocs };
    })
    .filter(cat => cat.catTotal > 0 && (cat.groupType === 'expense' || cat.groupType === 'savings'));

  const needCategories = categoriesWithData.filter(c => c.allocs.need >= c.allocs.want && c.allocs.need > 0);
  const wantCategories = categoriesWithData.filter(c => c.allocs.want > c.allocs.need && c.allocs.want > 0);
  const savCategories = categoriesWithData.filter(c => c.groupType === 'savings' || (c.allocs.savings > 0 && c.allocs.need === 0 && c.allocs.want === 0));

  const sortCatList = (list: CategoryWithAllocs[]) => list.sort((a, b) => {
    if (sankeySortMode === 'index') return (a.order_index || a.orderIndex || 0) - (b.order_index || b.orderIndex || 0);
    return b.catTotal - a.catTotal;
  });

  sortCatList(needCategories);
  sortCatList(wantCategories);
  sortCatList(savCategories);

  const pushAllocCategoryFlows = (catList: CategoryWithAllocs[], basePriority: number) => {
    catList.forEach((cat, idx) => {
      const catLabel = `${cat.name} (${formatMoney(cat.catTotal)})`;
      priority[catLabel] = basePriority + idx;
      column[catLabel] = SANKEY_COLUMN.CAT_ALLOC;

      const breakdown = {
        need: cat.allocs.need,
        want: cat.allocs.want,
        savings: cat.allocs.savings,
        total: cat.catTotal,
        catName: cat.name
      };

      if (cat.allocs.need > 0) {
        flows.push({
          from: labelNeed,
          to: catLabel,
          flow: cat.allocs.need,
          color: cat.color || ALLOCATION_COLORS.need,
          percent: formatPercent(cat.allocs.need, totalNeed, '% ของ NEED'),
          allocBreakdown: breakdown
        });
      }
      if (cat.allocs.want > 0) {
        flows.push({
          from: labelWant,
          to: catLabel,
          flow: cat.allocs.want,
          color: cat.color || ALLOCATION_COLORS.want,
          percent: formatPercent(cat.allocs.want, totalWant, '% ของ WANT'),
          allocBreakdown: breakdown
        });
      }
    });
  };

  pushAllocCategoryFlows(needCategories, SANKEY_PRIORITY.ALLOC_NEED_CATS_BASE);
  pushAllocCategoryFlows(wantCategories, SANKEY_PRIORITY.ALLOC_WANT_CATS_BASE);

  savCategories.forEach((cat, idx) => {
    const catLabel = `${cat.name} (${formatMoney(cat.catTotal)})`;
    priority[catLabel] = SANKEY_PRIORITY.ALLOC_SAV_CATS_BASE + idx;
    column[catLabel] = SANKEY_COLUMN.CAT_ALLOC;

    flows.push({
      from: labelSav,
      to: catLabel,
      flow: cat.catTotal,
      color: cat.color || ALLOCATION_COLORS.savings,
      percent: formatPercent(cat.catTotal, totalAllocSav, '% ของเงินลงทุน'),
      allocBreakdown: {
        need: cat.allocs.need,
        want: cat.allocs.want,
        savings: cat.allocs.savings,
        total: cat.catTotal,
        catName: cat.name
      }
    });
  });
}

function buildStandardSankeyFlows({
  totalExp, totalSav, totalInc, netSavings, isSurplus,
  labelTotalCash, labelRemaining, flows, priority, column,
  sortedGroupTotals, categories, categoryTotals, sankeySortMode
}: StandardFlowsInput) {
  const labelTotalExp = `รายจ่ายรวม (${formatMoney(totalExp)})`;
  const labelTotalSav = `ลงทุนรวม (${formatMoney(totalSav)})`;

  if (totalExp > 0) {
    flows.push({
      from: labelTotalCash,
      to: labelTotalExp,
      flow: totalExp,
      color: tc('ink-muted'),
      percent: formatPercent(totalExp, totalInc, '% ของรายรับ')
    });
  }

  if (totalSav > 0) {
    flows.push({
      from: labelTotalCash,
      to: labelTotalSav,
      flow: totalSav,
      color: tc('income'),
      percent: formatPercent(totalSav, totalInc, '% ของรายรับ')
    });
  }

  if (isSurplus && netSavings > 0) {
    flows.push({
      from: labelTotalCash,
      to: labelRemaining,
      flow: netSavings,
      color: tc('income'),
      percent: formatPercent(netSavings, totalInc, '% ของรายรับ')
    });
  }

  priority[labelTotalExp] = SANKEY_PRIORITY.STANDARD_EXPENSE;
  column[labelTotalExp] = SANKEY_COLUMN.EXPENSE_MAIN;
  priority[labelTotalSav] = SANKEY_PRIORITY.STANDARD_SAVINGS;
  column[labelTotalSav] = SANKEY_COLUMN.EXPENSE_MAIN;
  priority[labelRemaining] = SANKEY_PRIORITY.REMAINING;
  column[labelRemaining] = SANKEY_COLUMN.EXPENSE_MAIN;

  const pushGroupAndCategoryFlows = (type: GroupType, parentLabel: string, parentTotal: number, percentLabel: (name: string) => string) => {
    sortedGroupTotals.filter(item => item.g.type === type).forEach(({ groupId, amount, g }) => {
      const groupLabel = `${g.name} (${formatMoney(amount)})`;
      flows.push({
        from: parentLabel,
        to: groupLabel,
        flow: amount,
        color: g.color,
        percent: formatPercent(amount, parentTotal, percentLabel(g.name))
      });

      const groupCategories = categories.filter(c => (c.cashflow_group_id || c.cashflowGroup) === groupId)
        .map((cat): CategoryWithTotal => ({ ...cat, catTotal: categoryTotals[cat.id] }))
        .filter(c => c.catTotal > 0)
        .sort((a, b) => {
          if (sankeySortMode === 'index') return (a.order_index || a.orderIndex || 0) - (b.order_index || b.orderIndex || 0);
          return b.catTotal - a.catTotal;
        });

      groupCategories.forEach(cat => {
        const catLabel = `${cat.name} (${formatMoney(cat.catTotal)})`;
        flows.push({
          from: groupLabel,
          to: catLabel,
          flow: cat.catTotal,
          color: cat.color,
          percent: formatPercent(cat.catTotal, amount, `% ของ${g.name}`)
        });
      });
    });
  };

  pushGroupAndCategoryFlows('expense', labelTotalExp, totalExp, () => '% ของรายจ่ายรวม');
  pushGroupAndCategoryFlows('savings', labelTotalSav, totalSav, () => '% ของเงินลงทุน');

  const expenses = sortedGroupTotals.filter(item => item.g.type === 'expense' || item.g.type === 'savings');
  expenses.sort((a, b) => {
    if (a.g.type === 'savings' && b.g.type !== 'savings') return -1;
    if (a.g.type !== 'savings' && b.g.type === 'savings') return 1;
    if (sankeySortMode === 'index') return (a.orderIndex || 0) - (b.orderIndex || 0);
    return b.amount - a.amount;
  });

  const expensePriorityBase = SANKEY_PRIORITY.STANDARD_EXPENSE_GROUPS_BASE;
  expenses.forEach((item, gIdx) => {
    const groupLabel = `${item.g.name} (${formatMoney(item.amount)})`;
    priority[groupLabel] = expensePriorityBase + gIdx;
    column[groupLabel] = SANKEY_COLUMN.EXPENSE_GROUP;

    const cats = categories.filter(c => (c.cashflow_group_id || c.cashflowGroup) === item.groupId)
      .map((cat): CategoryWithTotal => ({ ...cat, catTotal: categoryTotals[cat.id] }))
      .filter(c => c.catTotal > 0)
      .sort((a, b) => {
        if (sankeySortMode === 'index') return (a.order_index || a.orderIndex || 0) - (b.order_index || b.orderIndex || 0);
        return b.catTotal - a.catTotal;
      });

    cats.forEach((cat, cIdx) => {
      const catLabel = `${cat.name} (${formatMoney(cat.catTotal)})`;
      priority[catLabel] = expensePriorityBase + (gIdx * 100) + cIdx + 1;
      column[catLabel] = SANKEY_COLUMN.CAT;
    });
  });
}

/**
 * Net total per group (a sell row is negative, so a savings group = buys − sells, same as every other view).
 * Only groups that net above zero become flows — a Sankey link can't carry a negative amount.
 */
export function computeGroupTotals(categories: Pick<Category, 'id' | 'cashflow_group_id' | 'cashflowGroup'>[], categoryTotals: Record<string, number>): Record<string, number> {
  const net: Record<string, number> = {};
  categories.forEach(cat => {
    const groupId = cat.cashflow_group_id || cat.cashflowGroup;
    if (groupId && categoryTotals[cat.id]) net[groupId] = (net[groupId] || 0) + categoryTotals[cat.id];
  });
  return Object.fromEntries(Object.entries(net).filter(([, amount]) => amount > 0));
}

/** End-column labels that fit the chart's height without overlapping; the rest of a long list is merged per group. */
const MAX_END_CATEGORIES = 14;

/**
 * A year has more categories than the last column can label. Past MAX_END_CATEGORIES, the smaller ones of each group
 * become one "อื่นๆ" category (two or more per group: merging a single one saves nothing). Totals per group and per
 * allocation stay the same.
 */
export function mergeSmallCategories(
  categories: SankeyCategory[],
  categoryTotals: Record<string, number>,
  catAllocTotals: Record<string, AllocTotals>,
  groupMap: Record<string, Pick<CashflowGroup, 'name' | 'type' | 'color'>>
) {
  const groupOf = (c: SankeyCategory) => (c.cashflow_group_id || c.cashflowGroup) as string;
  const shown = categories
    .filter(c => categoryTotals[c.id] > 0 && ['expense', 'savings'].includes(groupMap[groupOf(c)]?.type))
    .sort((a, b) => categoryTotals[b.id] - categoryTotals[a.id]);
  const small: Record<string, SankeyCategory[]> = {};
  shown.slice(MAX_END_CATEGORIES).forEach(c => { (small[groupOf(c)] ??= []).push(c); });

  const merged = new Set<string>();
  const others: SankeyCategory[] = [];
  const totals = { ...categoryTotals };
  const allocs = { ...catAllocTotals };
  Object.entries(small).forEach(([groupId, cats]) => {
    if (cats.length < 2) return;
    const id = `others-${groupId}`;
    const g = groupMap[groupId];
    others.push({ id, name: `อื่นๆ ใน${g.name}`, color: g.color, cashflow_group_id: groupId, order_index: Number.MAX_SAFE_INTEGER });
    totals[id] = 0;
    allocs[id] = { need: 0, want: 0, savings: 0 };
    cats.forEach(c => {
      merged.add(c.id);
      totals[id] += categoryTotals[c.id];
      (['need', 'want', 'savings'] as const).forEach(k => { allocs[id][k] += catAllocTotals[c.id]?.[k] || 0; });
    });
  });
  if (!others.length) return { categories, categoryTotals, catAllocTotals };
  merged.forEach(id => { delete allocs[id]; });
  return { categories: [...categories.filter(c => !merged.has(c.id)), ...others], categoryTotals: totals, catAllocTotals: allocs };
}

export type SankeyChartData = NonNullable<ReturnType<typeof useSankeyEngine>>;

export function useSankeyEngine({ chartViewType, sankeySortMode, sankeyMode = 'standard' }: SankeyEngineProps) {
  const { transactions, analytics, categories, cashflowGroups, filterPeriod } = useDashboardContext();

  return useMemo(() => {
    if (chartViewType !== 'sankey' || !analytics || !transactions || !cashflowGroups) return null;
    const flows: SankeyFlow[] = [];

    const groupMap = cashflowGroups.reduce<Record<string, SankeyGroup>>((acc, g) => { acc[g.id] = g; return acc; }, {});

    const categoryMap = new Map<string, SankeyCategory>();
    const categoryTotals: Record<string, number> = {};
    categories.forEach(cat => {
      categoryMap.set(cat.id, cat);
      categoryMap.set(cat.name, cat);
      categoryTotals[cat.id] = 0;
    });

    const catAllocTotals: Record<string, AllocTotals> = {};
    transactions.forEach(t => {
      processSankeyTransaction(t, { filterPeriod, categoryMap, groupMap, categoryTotals, catAllocTotals });
    });

    const groupTotals = computeGroupTotals(categories, categoryTotals);

    let totalInc = 0;
    let totalExp = 0;
    let totalSav = 0;

    const sortedGroupTotals = Object.entries(groupTotals)
      .map(([groupId, amount]): GroupTotal => ({ groupId, amount, g: groupMap[groupId] }))
      .filter(item => item.g)
      .sort((a, b) => {
        if (a.g.type === 'income' && b.g.type !== 'income') return -1;
        if (a.g.type !== 'income' && b.g.type === 'income') return 1;
        if (sankeySortMode === 'index') return (a.g.order_index || a.g.orderIndex || 0) - (b.g.order_index || b.g.orderIndex || 0);
        return b.amount - a.amount;
      });

    sortedGroupTotals.forEach(item => {
      if (item.g.type === 'income') totalInc += item.amount;
      else if (item.g.type === 'expense') totalExp += item.amount;
      else if (item.g.type === 'savings') totalSav += item.amount;
    });

    const netSavings = totalInc - totalExp - totalSav;
    const isSurplus = totalInc >= (totalExp + totalSav);
    const deficitAmount = isSurplus ? 0 : (totalExp + totalSav - totalInc);

    const labelTotalCash = `เงินเข้าทั้งหมด (${formatMoney(totalInc)})`;
    const labelRemaining = `คงเหลือสุทธิ (${formatMoney(netSavings)})`;
    const labelOverspent = `ใช้เกินรายรับ (${formatMoney(deficitAmount)})`;

    const drawn = mergeSmallCategories(categories, categoryTotals, catAllocTotals, groupMap);

    const priority: Record<string, number> = {};
    const column: Record<string, number> = {};

    buildIncomeSankeyFlows({
      sortedGroupTotals, totalInc, deficitAmount, isSurplus,
      labelTotalCash, labelOverspent, flows, priority, column
    });

    if (sankeyMode === 'allocation') {
      buildAllocationSankeyFlows({
        totalSav, totalInc, netSavings, isSurplus,
        labelTotalCash, labelRemaining, flows, priority, column,
        ...drawn, groupMap, sankeySortMode
      });
    } else {
      buildStandardSankeyFlows({
        totalExp, totalSav, totalInc, netSavings, isSurplus,
        labelTotalCash, labelRemaining, flows, priority, column,
        sortedGroupTotals, ...drawn, sankeySortMode
      });
    }

    const lastColumn = Math.max(...Object.values(column));

    return {
      datasets: [{
        data: flows,
        priority,
        column,
        colorFrom: (c: FlowContext) => {
          const color = c.dataset?.data?.[c.dataIndex]?.color || tc('ink-muted');
          return `rgba(${hexToRgb(color)}, 0.45)`;
        },
        colorTo: (c: FlowContext) => {
          const color = c.dataset?.data?.[c.dataIndex]?.color || tc('ink-muted');
          return `rgba(${hexToRgb(color)}, 0.45)`;
        },
        hoverColorFrom: (c: FlowContext) => {
          const color = c.dataset?.data?.[c.dataIndex]?.color || tc('ink-muted');
          return `rgba(${hexToRgb(color)}, 0.9)`;
        },
        hoverColorTo: (c: FlowContext) => {
          const color = c.dataset?.data?.[c.dataIndex]?.color || tc('ink-muted');
          return `rgba(${hexToRgb(color)}, 0.9)`;
        },
        colorMode: 'gradient',
        size: 'max',
        // Labels of the left-half columns sit right of their node, the middle column and everything
        // after it sit left. sankey 0.19's 'auto' compares the node's pixel x with the chart centre,
        // and the middle column lands a hair left of it, so its labels flipped right and ran into
        // the next column's labels. Decide by column index instead. The total-cash bar spans the full
        // height, so its label goes above it: beside it, it shares a gap with the next column's labels.
        nodeLabels: {
          color: tc('ink-display'),
          font: { family: "'Inter', 'Bai Jamjuree', sans-serif", size: 11, weight: 'bold' },
          position: (node: { key: string }) => {
            if (node.key === labelTotalCash) return 'top';
            return (column[node.key] ?? 0) * 2 >= lastColumn ? 'left' : 'right';
          },
        },
        nodeWidth: 15,
        nodePadding: 22,
      }]
    };
  }, [chartViewType, analytics, transactions, categories, cashflowGroups, filterPeriod, sankeySortMode, sankeyMode]);
}
