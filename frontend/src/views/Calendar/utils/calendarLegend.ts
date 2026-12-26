// The numbers behind the calendar's right column: categories by group, and their NEED / WANT / SAVE rows.
import type { CashflowGroup, Category, TransactionDisplay } from '@/types';
import { tc } from '@/constants/theme';
import { hiddenKey, type CategoryAllocationAmount, type CategoryFinder } from './calendarAggregates';

export type LegendSortMode = 'structure' | 'amount';

export interface LegendCategoryItem {
  id: string;
  name: string;
  color?: string | null;
  type?: string;
  order_index?: number;
  cashflowGroup?: string | null;
  cashflow_group_id?: string | null;
}

export interface LegendGroupItem {
  groupObj: {
    id: string;
    name: string;
    type: string;
    icon?: string | null;
    color?: string | null;
    order_index?: number;
  };
  categories: LegendCategoryItem[];
  groupTotal: number;
}

export interface AllocCatItem {
  /** the row's hide key, hiddenKey(category, section); missing on a summary row (the leftover "เงินเก็บ") */
  id?: string;
  /** the category behind the row: in the combined list its NEED and WANT rows become one */
  catId?: string;
  /** a merged row's hide keys (NEED + WANT parts): it hides or shows them together */
  ids?: string[];
  name: string;
  groupName: string;
  amount: number;
  color: string;
  groupOrder?: number;
  catOrder?: number;
  /** hidden from the calendar: the row stays, dimmed, so it can be shown again */
  excluded?: boolean;
}

export interface AllocationTotals {
  need: number;
  want: number;
  savings: number;
  totalExpense: number;
  needPct: number;
  wantPct: number;
  savingsPct: number;
  needCats: AllocCatItem[];
  wantCats: AllocCatItem[];
  savingsCats: AllocCatItem[];
  /** this month invested more than it had left (old money went in): SAVE's rows add up to more than its total */
  savingsOverLeftover?: boolean;
}

/** The period's categories under their groups, with the amount of each. */
export function buildLegendGroups(
  rows: TransactionDisplay[],
  findCategory: CategoryFinder,
  cashflowGroups: CashflowGroup[],
  legendSortMode: LegendSortMode,
) {
  const catsMap = new Map<string, Category>();
  const catAmounts: Record<string, number> = {};

  rows.forEach(t => {
    const catObj = findCategory(t);
    const amt = typeof t.amount === 'number' ? t.amount : (Number.parseFloat(String(t.amount)) || 0);
    const catId = catObj ? catObj.id : (t.category_id || t.category || 'other');

    if (!catsMap.has(catId)) {
      if (catObj) {
        catsMap.set(catId, catObj);
      } else {
        catsMap.set(catId, {
          id: catId,
          name: t.category || 'อื่นๆ',
          color: tc('ink-body'),
          type: 'expense',
          cashflowGroup: null
        });
      }
    }
    catAmounts[catId] = (catAmounts[catId] || 0) + amt;
  });

  const activeCatsArray = Array.from(catsMap.values());
  const groupsMap: Record<string, LegendGroupItem> = {};
  const getGroupObj = (groupId: string | null | undefined, categoryType: string | undefined) => {
    const type = categoryType || 'expense';
    const fallbackId = `uncategorized_${type}`;
    if (groupId && groupId !== 'uncategorized') {
      const found = cashflowGroups.find(g => g.id === groupId);
      if (found) return found;
    }
    return {
      id: (groupId && groupId !== 'uncategorized') ? groupId : fallbackId,
      name: type === 'income' ? 'รายรับอื่นๆ' : (type === 'savings' ? 'เงินออมอื่นๆ' : 'หมวดหมู่อื่นๆ'),
      type: type,
      icon: type === 'income' ? 'coins' : (type === 'savings' ? 'piggy-bank' : 'tag'),
      color: tc('ink-muted'),
      order_index: 9999
    };
  };

  activeCatsArray.forEach(cat => {
    const effectiveType = cat.type || 'expense';
    const rawGroupId = cat.cashflowGroup || cat.cashflow_group_id;
    const groupId = (!rawGroupId || rawGroupId === 'uncategorized')
      ? `uncategorized_${effectiveType}`
      : rawGroupId;
    // key = กลุ่มเท่านั้น: หมวดที่ type ไม่ตรงกับกลุ่ม (กลุ่มชนะ) ต้องไม่แตกเป็นแถวซ้ำ · กลุ่มสำรองมี type อยู่ใน id แล้ว
    const groupKey = groupId;
    const amt = catAmounts[cat.id] || 0;

    if (!groupsMap[groupKey]) {
      groupsMap[groupKey] = {
        groupObj: getGroupObj(rawGroupId, effectiveType),
        categories: [],
        groupTotal: 0
      };
    }
    groupsMap[groupKey].categories.push(cat);
    groupsMap[groupKey].groupTotal += amt;
  });

  Object.values(groupsMap).forEach((gData: LegendGroupItem) => {
    gData.categories.sort((a, b) => {
      if (legendSortMode === 'amount') {
        const amtA = catAmounts[a.id] || 0;
        const amtB = catAmounts[b.id] || 0;
        if (amtB !== amtA) return amtB - amtA;
        return (a.name || '').localeCompare(b.name || '', 'th');
      } else {
        const catIdxA = a.order_index ?? 999;
        const catIdxB = b.order_index ?? 999;
        if (catIdxA !== catIdxB) return catIdxA - catIdxB;
        return (a.name || '').localeCompare(b.name || '', 'th');
      }
    });
  });

  const sortedGroups = Object.values(groupsMap).sort((a, b) => {
    const typeOrder: Record<string, number> = { income: 0, savings: 1, expense: 2 };
    const typeA = typeOrder[a.groupObj.type] ?? 9;
    const typeB = typeOrder[b.groupObj.type] ?? 9;
    if (typeA !== typeB) return typeA - typeB;

    const idxA = a.groupObj.order_index ?? 9999;
    const idxB = b.groupObj.order_index ?? 9999;
    if (idxA !== idxB) return idxA - idxB;

    return (a.groupObj.name || '').localeCompare(b.groupObj.name || '', 'th');
  });

  return { sortedGroups, catAmounts };
}

/** The NEED / WANT / SAVE sections: totals of what is shown, and a row for every category, hidden ones included. */
export function buildAllocationTotals({
  sortedGroups, fullCatAllocAmounts, monthInc, monthExp, monthNeed, monthWant, excludedCategoryIds, legendSortMode,
}: {
  sortedGroups: LegendGroupItem[];
  fullCatAllocAmounts: Record<string, CategoryAllocationAmount>;
  monthInc: number;
  monthExp: number;
  monthNeed: number;
  monthWant: number;
  excludedCategoryIds: Set<string>;
  legendSortMode: LegendSortMode;
}): AllocationTotals {
  const needCats: AllocCatItem[] = [];
  const wantCats: AllocCatItem[] = [];
  const savingsCats: AllocCatItem[] = [];

  // every category that has rows this period, the ones without a category (yet) included
  for (const { groupObj, categories: groupCats } of sortedGroups) {
    if (groupObj.type === 'income') continue;
    for (const cat of groupCats) {
      const allocs = fullCatAllocAmounts[cat.id];
      if (!allocs) continue;
      const base = {
        name: cat.name,
        groupName: groupObj.name,
        groupOrder: groupObj.order_index ?? 9999,
        catOrder: cat.order_index ?? 9999,
        color: cat.color || groupObj.color || tc('ink-body'),
      };
      // one row per category and section: hiding food under WANT leaves food under NEED shown
      const rowOf = (section: 'need' | 'want' | 'savings', amount: number): AllocCatItem => {
        const id = hiddenKey(cat.id, section);
        return { ...base, id, catId: cat.id, amount, excluded: excludedCategoryIds.has(id) };
      };
      if (allocs.need > 0) needCats.push(rowOf('need', allocs.need));
      if (allocs.want > 0) wantCats.push(rowOf('want', allocs.want));
      if (allocs.savings > 0) savingsCats.push(rowOf('savings', allocs.savings));
    }
  }

  // เงินเหลือ = รายรับ − รายจ่าย (เหมือน Dashboard) — เงินลงทุน/ออมอยู่ในนี้ จึงแสดงเป็นรายการย่อยของเงินเหลือ
  // ลงทุนเกินเงินเหลือ (เช่น เอาเงินเก่ามาลงทุน): รายการย่อยบวกกันเกินยอด จึงมีหมายเหตุบอกไว้
  const netCashflow = monthInc - monthExp;
  const netSavingsActual = Math.max(0, netCashflow);
  const totalAllocation = monthNeed + monthWant + netSavingsActual;

  const investedListed = savingsCats.reduce((sum, c) => sum + (c.excluded ? 0 : c.amount), 0);
  // investing more than this month left (old money): the rows stay, so each can still be hidden, with a note
  const savingsOverLeftover = investedListed > netSavingsActual;
  if (!savingsOverLeftover && netSavingsActual > investedListed) {
    savingsCats.push({
      name: 'เงินเก็บ',
      groupName: 'กระแสเงินสด',
      amount: netSavingsActual - investedListed,
      color: tc('income'),
      groupOrder: -1,
      catOrder: -1
    });
  }

  const sortFn = (a: AllocCatItem, b: AllocCatItem) => {
    if (legendSortMode === 'amount') {
      return b.amount - a.amount;
    }
    const gA = a.groupOrder ?? 9999;
    const gB = b.groupOrder ?? 9999;
    if (gA !== gB) return gA - gB;
    const cA = a.catOrder ?? 9999;
    const cB = b.catOrder ?? 9999;
    if (cA !== cB) return cA - cB;
    return a.name.localeCompare(b.name, 'th');
  };

  needCats.sort(sortFn);
  wantCats.sort(sortFn);
  savingsCats.sort(sortFn);

  return {
    need: monthNeed,
    want: monthWant,
    savings: netSavingsActual,
    totalExpense: totalAllocation,
    needPct: totalAllocation > 0 ? Math.round((monthNeed / totalAllocation) * 100) : 0,
    wantPct: totalAllocation > 0 ? Math.round((monthWant / totalAllocation) * 100) : 0,
    savingsPct: totalAllocation > 0 ? Math.round((netSavingsActual / totalAllocation) * 100) : 0,
    needCats,
    wantCats,
    savingsCats,
    savingsOverLeftover,
  };
}

/** How many of the hidden rows this period actually has. */
export function countHiddenRows(allocationTotals: AllocationTotals, sortedGroups: LegendGroupItem[], excludedCategoryIds: Set<string>): number {
  const present = new Set<string>();
  for (const r of [...allocationTotals.needCats, ...allocationTotals.wantCats, ...allocationTotals.savingsCats]) if (r.id) present.add(r.id);
  for (const { groupObj, categories: cats } of sortedGroups) {
    if (groupObj.type === 'income') for (const c of cats) present.add(hiddenKey(c.id, 'income'));
  }
  let n = 0;
  for (const key of excludedCategoryIds) if (present.has(key)) n++;
  return n;
}
