import { CashflowGroup, Category, TransactionDisplay, AllocationType, GroupType } from '../../../types';
import { monthKeyOf } from '@/utils/payCycle';

export interface CalendarDayData {
  inc: number;
  exp: number;
  items: TransactionDisplay[];
  incItems: TransactionDisplay[];
}

export interface CategoryAllocationAmount {
  need: number;
  want: number;
  savings: number;
}

/** tExp ไม่รวมแถวลงทุน/ออม (กฎเดียวกับ Dashboard) — tSav คือซื้อ − ขายสุทธิ */
export interface CalendarTotals {
  tInc: number;
  tExp: number;
  tNeed: number;
  tWant: number;
  tSav: number;
}

/** ประเภทตามกลุ่มก่อน ตกมาที่ประเภทของหมวด — ตรงกับ resolveCashflowContext ของ Dashboard */
function groupTypeOf(catObj: Category | undefined, cashflowGroups: CashflowGroup[]): GroupType {
  const groupId = catObj?.cashflowGroup || catObj?.cashflow_group_id;
  return cashflowGroups.find(g => g.id === groupId)?.type || catObj?.type || 'expense';
}

export function resolveAllocationType(
  t: TransactionDisplay,
  catObj: Category | undefined,
  cashflowGroups: CashflowGroup[]
): AllocationType {
  if (t.allocation_type) return t.allocation_type;
  const groupId = catObj?.cashflowGroup || catObj?.cashflow_group_id;
  if (!groupId) return 'want';
  // แถวกลุ่มลงทุน/ออมไม่มาถึงตรงนี้ (processCalendarTransaction ออกไปก่อน)
  return cashflowGroups.find(g => g.id === groupId)?.allocation_type || 'want';
}

/** Key of one legend row: a category inside one section (income, need, want or savings). A category split over NEED
 *  and WANT (row-level allocation) has two rows, and each hides only its own part. */
export type LegendSectionKey = 'income' | AllocationType;
export const hiddenKey = (catId: string, section: LegendSectionKey) => `${catId}:${section}`;

export function processCalendarTransaction(
  t: TransactionDisplay,
  findCategory: (t: TransactionDisplay) => Category | undefined,
  cashflowGroups: CashflowGroup[],
  /** hidden legend rows, as hiddenKey(category, section) */
  excludedCategoryIds: Set<string>,
  dayData: Record<number, CalendarDayData>,
  catAllocAmounts: Record<string, CategoryAllocationAmount>,
  totals: CalendarTotals
) {
  if (!t.date) return;
  const txD = Number.parseInt(t.date.split('-')[2], 10);
  if (!dayData[txD]) return; // also catches a malformed date (NaN)

  const catObj = findCategory(t);
  const catId = catObj ? catObj.id : (t.category_id || t.category || 'other');

  const amt = typeof t.amount === 'number' ? t.amount : (Number.parseFloat(String(t.amount)) || 0);
  const groupType = groupTypeOf(catObj, cashflowGroups);
  const aType = groupType === 'income' || groupType === 'savings' ? null : resolveAllocationType(t, catObj, cashflowGroups);
  const section: LegendSectionKey = groupType === 'income' ? 'income' : groupType === 'savings' ? 'savings' : aType!;
  if (excludedCategoryIds.has(hiddenKey(catId, section))) return;

  if (groupType === 'income') {
    dayData[txD].inc += amt;
    dayData[txD].incItems.push({ ...t, _catObj: catObj });
    totals.tInc += amt;
    return;
  }

  dayData[txD].items.push({ ...t, _catObj: catObj, group_type: groupType });

  if (groupType === 'savings') {
    totals.tSav += amt;
    if (!catAllocAmounts[catId]) catAllocAmounts[catId] = { need: 0, want: 0, savings: 0 };
    catAllocAmounts[catId].savings += amt;
    return;
  }

  dayData[txD].exp += amt;
  totals.tExp += amt;

  if (!aType) return;
  if (!catAllocAmounts[catId]) catAllocAmounts[catId] = { need: 0, want: 0, savings: 0 };
  catAllocAmounts[catId][aType] += amt;

  if (aType === 'need') totals.tNeed += amt;
  else if (aType === 'want') totals.tWant += amt;
}

export type CategoryFinder = (t: TransactionDisplay) => Category | undefined;

/** O(1) category lookup (by id, then by name) shared by every pass below. */
export function makeCategoryFinder(categories: Category[]): CategoryFinder {
  const byId = new Map<string, Category>();
  const byName = new Map<string, Category>();
  categories.forEach(c => {
    byId.set(c.id, c);
    if (c.name) byName.set(c.name, c);
  });
  return (t: TransactionDisplay): Category | undefined =>
    (t.category_id && byId.get(t.category_id))
    || (t.category && byName.get(t.category))
    || undefined;
}

/** One month / pay cycle of the period on screen. */
export interface CalendarUnit { key: string; dates: string[] }

/** The grid data and base totals of each unit, and their sums; hidden legend rows are left out. */
export function aggregateUnits(
  rows: TransactionDisplay[],
  units: CalendarUnit[],
  filterPeriod: string,
  findCategory: CategoryFinder,
  cashflowGroups: CashflowGroup[],
  excludedCategoryIds: Set<string>,
) {
  const unitTotals: CalendarTotals[] = units.map(() => ({ tInc: 0, tExp: 0, tNeed: 0, tWant: 0, tSav: 0 }));
  const unitCats: Record<string, CategoryAllocationAmount>[] = units.map(() => ({}));
  const unitDays = units.map(u => {
    const dayData: Record<number, CalendarDayData> = {};
    for (const iso of u.dates) dayData[Number(iso.slice(8, 10))] = { inc: 0, exp: 0, items: [], incItems: [] };
    return dayData;
  });
  const unitIndex = new Map(units.map((u, i) => [u.key, i]));

  rows.forEach(t => {
    const i = unitIndex.get(monthKeyOf(t.date ?? '', filterPeriod));
    if (i === undefined) return;
    processCalendarTransaction(t, findCategory, cashflowGroups, excludedCategoryIds, unitDays[i], unitCats[i], unitTotals[i]);
  });

  let maxDailyExpense = 0;
  for (const dayData of unitDays) {
    for (const day of Object.values(dayData)) {
      day.items.sort((a, b) => b.amount - a.amount);
      day.incItems.sort((a, b) => b.amount - a.amount);
      if (day.exp > maxDailyExpense) maxDailyExpense = day.exp;
    }
  }

  const sum = (k: keyof CalendarTotals) => unitTotals.reduce((s, t) => s + t[k], 0);
  return { unitDays, unitTotals, unitCats, monthInc: sum('tInc'), monthExp: sum('tExp'), monthNeed: sum('tNeed'), monthWant: sum('tWant'), monthSav: sum('tSav'), maxDailyExpense };
}

/** Expense per ISO date across every unit. */
export function expenseByDate(units: CalendarUnit[], unitDays: Record<number, CalendarDayData>[]): Record<string, number> {
  const map: Record<string, number> = {};
  units.forEach((u, i) => { for (const iso of u.dates) map[iso] = unitDays[i][Number(iso.slice(8, 10))].exp; });
  return map;
}

/** Rows dated after today: counted in the totals, but not spent or earned yet. */
export function sumPlannedAhead(units: CalendarUnit[], unitDays: Record<number, CalendarDayData>[], today: string) {
  const sum = { exp: 0, inc: 0 };
  units.forEach((u, i) => {
    for (const iso of u.dates) {
      if (iso <= today) continue;
      const day = unitDays[i][Number(iso.slice(8, 10))];
      sum.exp += day.exp;
      sum.inc += day.inc;
    }
  });
  return sum;
}

/** Each category's split over NEED / WANT / SAVE with nothing hidden. */
export function categoryAllocations(
  rows: TransactionDisplay[],
  periodDates: string[],
  findCategory: CategoryFinder,
  cashflowGroups: CashflowGroup[],
): Record<string, CategoryAllocationAmount> {
  const dayData: Record<number, CalendarDayData> = {};
  for (const iso of periodDates) dayData[Number(iso.slice(8, 10))] = { inc: 0, exp: 0, items: [], incItems: [] };
  const all: Record<string, CategoryAllocationAmount> = {};
  const totals: CalendarTotals = { tInc: 0, tExp: 0, tNeed: 0, tWant: 0, tSav: 0 };
  const none = new Set<string>();
  rows.forEach(t => processCalendarTransaction(t, findCategory, cashflowGroups, none, dayData, all, totals));
  return all;
}
