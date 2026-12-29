// What one transaction is: its category, group, NEED / WANT / SAVE side, and whether it is food, rent or a subscription.
import type { TransactionDisplay, Category, CashflowGroup } from '@/types';
import { isFoodGroupName, isRentGroupName, isSubscriptionGroupName } from '@/utils/nameLinks';
import type { CatLookup } from './types';

export function resolveTransactionContext(t: TransactionDisplay, catMapLookup: CatLookup, cashflowGroups: CashflowGroup[], fallbackExpId: string) {
  const amt = Number.parseFloat(String(t.amount)) || 0;
  const catId = t.category_id || (catMapLookup[t.category]?.id) || 'unknown';
  const catObj: Partial<Category> = catMapLookup[catId] || { type: 'expense', cashflowGroup: fallbackExpId };

  const cGroupId = catObj.cashflowGroup;
  const groupObj: Partial<CashflowGroup> = cashflowGroups?.find(g => g.id === cGroupId) || {};
  const groupType = groupObj.type || catObj.type || 'expense';
  const groupName = (groupObj.name || '').toLowerCase();

  const isInc = groupType === 'income';
  const isSav = groupType === 'savings';
  const isExp = !isInc && !isSav;

  const aType: string = t.allocation_type || groupObj.allocation_type || (isInc ? 'savings' : 'want');
  const isNeed = aType === 'need';
  const isWant = aType === 'want';

  return { amt, catId, catObj, cGroupId, groupObj, groupType, groupName, isInc, isSav, isExp, aType, isNeed, isWant };
}

type GroupId = string | null | undefined;

function isFoodCategory(cGroupId: GroupId, foodGroupId: string | undefined, groupName: string) {
  if (cGroupId && cGroupId === foodGroupId) return true;
  return isFoodGroupName(groupName);
}

function isRentCategory(cGroupId: GroupId, rentGroupId: string | undefined, groupName: string) {
  if (cGroupId && cGroupId === rentGroupId) return true;
  return isRentGroupName(groupName);
}

function isSubscriptionCategory(cGroupId: GroupId, subscriptionGroupId: string | undefined, groupName: string, catName: string = '') {
  if (cGroupId && cGroupId === subscriptionGroupId) return true;
  const lowerCatName = (catName || '').toLowerCase();
  if (isSubscriptionGroupName(groupName)) return true;
  if (lowerCatName.includes('ซอฟต์แวร์') || lowerCatName.includes('สมาชิกช้อปปิ้ง') || lowerCatName.includes('สตรีมมิ่ง') || lowerCatName.includes('subscription')) return true;
  return false;
}

export function classifyTx({ cGroupId, groupName, catObj }: Pick<TxContext, 'cGroupId' | 'groupName' | 'catObj'>, groupMeta: GroupMeta) {
  return {
    isFood: isFoodCategory(cGroupId, groupMeta.foodGroupId, groupName),
    isRent: isRentCategory(cGroupId, groupMeta.rentGroupId, groupName),
    isSubscription: isSubscriptionCategory(cGroupId, groupMeta.subscriptionGroupId, groupName, catObj?.name),
  };
}

export function resolveFallbackGroupId(cGroupId: GroupId, isInc: boolean, isSav: boolean, groupMeta: GroupMeta) {
  if (cGroupId) return cGroupId;
  if (isInc) return groupMeta.fallbackIncId;
  if (isSav) return groupMeta.fallbackSavId;
  return groupMeta.fallbackExpId;
}

export function resolveCashflowGroups(cashflowGroups: CashflowGroup[]) {
  const groups = cashflowGroups || [];
  const fallbackIncId = groups.find(g => g.type === 'income')?.id || 'cg_bonus';
  const fallbackSavId = groups.find(g => g.type === 'savings')?.id || 'cg_savings';
  const fallbackExpId = groups.find(g => g.type === 'expense')?.id || 'cg_variable';

  const foodGroup = groups.find(g => isFoodGroupName(g.name));
  const rentGroup = groups.find(g => isRentGroupName(g.name));
  const subscriptionGroup = groups.find(g => isSubscriptionGroupName(g.name));

  return {
    fallbackIncId,
    fallbackSavId,
    fallbackExpId,
    foodGroupId: foodGroup?.id,
    rentGroupId: rentGroup?.id,
    subscriptionGroupId: subscriptionGroup?.id,
  };
}

/** Categories whose rows are bills (rent, utilities, subscriptions), by the same rules as the overview's bills. */
export function billCategoryIds(categories: Category[], cashflowGroups: CashflowGroup[]): Set<string> {
  const groupMeta = resolveCashflowGroups(cashflowGroups);
  const nameOf = new Map(cashflowGroups.map(g => [g.id, (g.name || '').toLowerCase()]));
  return new Set(categories.filter(catObj => {
    const cGroupId = catObj.cashflowGroup || catObj.cashflow_group_id;
    const kinds = classifyTx({ cGroupId, groupName: nameOf.get(cGroupId ?? '') ?? '', catObj }, groupMeta);
    return kinds.isRent || kinds.isSubscription;
  }).map(c => c.id));
}

export type TxContext = ReturnType<typeof resolveTransactionContext>;

export type GroupMeta = ReturnType<typeof resolveCashflowGroups>;
export type TxKinds = ReturnType<typeof classifyTx>;

export interface AggregationOptions {
  filterPeriod: string;
  cashflowGroups: CashflowGroup[];
  groupMeta: GroupMeta;
  hideFixedExpenses: boolean;
  hideWantExpenses: boolean;
  activeFilters: string[];
}
