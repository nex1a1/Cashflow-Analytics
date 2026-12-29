// The single pass over the transactions: adds each row to the state.
import type { TransactionDisplay, CashflowGroup } from '@/types';
import { isDateInFilter, parseDateStrToObj } from '@/utils/dateHelpers';
import { rentPartOf, subscriptionPartOf } from '@/utils/nameLinks';
import { monthKeyOf } from '@/utils/payCycle';
import type { CatLookup, CashflowMap } from './types';
import { resolveTransactionContext, classifyTx, resolveFallbackGroupId, type TxContext, type TxKinds, type AggregationOptions } from './classify';
import type { AnalyticsState, Totals, StateRef } from './state';
import { SMALL_SPEND_MAX } from './dailyStats';
import { unitStartOf, calculatePeriodWindow } from './periodCompare';

function accumulateRentAndFoodTotals(amt: number, catName: string | undefined, isRent: boolean, isFood: boolean, totals: Totals) {
  if (isRent) {
    totals.rent += amt;
    const part = rentPartOf(catName);
    if (part) totals.rentSub[part] += amt;
  } else if (isFood) {
    totals.food += amt;
  }
}

function accumulateSubscriptionTotals(t: TransactionDisplay, amt: number, catName: string | undefined, catId: string, totals: Totals, isoDate: string) {
  totals.subscription += amt;
  totals.subscriptionCount += 1;
  totals.subscriptionSub[subscriptionPartOf(catName)] += amt;
  totals.subscriptionItems.push({
    id: t.id,
    date: isoDate,
    description: (t.description || '').trim() || catName || 'บริการรายเดือน',
    amount: amt,
    categoryName: catName,
    categoryId: catId
  });
}

// dashboardCategory is ['ALL'] or a list of category ids / names (MainChart category filter)
function matchesDashboardFilter(catId: string, catName: string | undefined, activeFilters: string[]) {
  return activeFilters.includes('ALL') || activeFilters.includes(catId) || (catName !== undefined && activeFilters.includes(catName));
}

type ExpenseCtx = Pick<TxContext, 'amt' | 'catId' | 'aType' | 'isWant' | 'groupObj'> & { cGroup: string };

/** The main chart's own maps: the only figures its NEED / WANT and category filters touch. */
function accumulateChartExpense(amt: number, catId: string, ym: string, isoDate: string, state: StateRef) {
  const { dailyAllMap, monthlyAllMap, dailyCatMap, monthlyCatMap } = state;
  dailyAllMap[isoDate] = (dailyAllMap[isoDate] || 0) + amt;
  monthlyAllMap[ym] = (monthlyAllMap[ym] || 0) + amt;
  const byDay = (dailyCatMap[catId] ??= {});
  byDay[isoDate] = (byDay[isoDate] || 0) + amt;
  const byMonth = (monthlyCatMap[catId] ??= {});
  byMonth[ym] = (byMonth[ym] || 0) + amt;
}

/** Category, group and NEED / WANT breakdowns: every expense, whatever the chart filters hide. */
function accumulateExpenseBreakdown(txContext: ExpenseCtx, ym: string, isoDate: string, state: StateRef) {
  const { amt, catId, aType, isWant, cGroup, groupObj } = txContext;
  const {
    catMapData, wantCatMapData, allocTotals, dailyAllocMap, monthlyAllocMap,
    allocGroupsMap, groupTotals,
  } = state;

  state.categoryTotal += amt;

  catMapData[catId] = (catMapData[catId] || 0) + amt;
  // rows dated after today are "plan" (entered ahead): tracked on the side so the proportion view can tell them apart
  if (isoDate > state.todayIso) {
    state.catPlanMapData[catId] = (state.catPlanMapData[catId] || 0) + amt;
    state.allocPlanTotals[aType] = (state.allocPlanTotals[aType] || 0) + amt;
  }
  if (isWant) {
    wantCatMapData[catId] = (wantCatMapData[catId] || 0) + amt;
  }

  allocTotals[aType] = (allocTotals[aType] || 0) + amt;
  if (dailyAllocMap[aType]) {
    dailyAllocMap[aType][isoDate] = (dailyAllocMap[aType][isoDate] || 0) + amt;
  }
  if (monthlyAllocMap[aType]) {
    monthlyAllocMap[aType][ym] = (monthlyAllocMap[aType][ym] || 0) + amt;
  }

  if (cGroup) {
    let groupEntry = allocGroupsMap[aType]?.find(g => g.id === cGroup);
    if (!groupEntry) {
      groupEntry = { id: cGroup, name: groupObj.name, icon: groupObj.icon, amount: 0, color: groupObj.color };
      if (allocGroupsMap[aType]) allocGroupsMap[aType].push(groupEntry);
    }
    if (groupEntry) groupEntry.amount += amt;
    groupTotals[cGroup] = (groupTotals[cGroup] || 0) + amt;
  }
}

function accumulateSavingsItem(amt: number, isoDate: string, ym: string, cGroup: string, groupObj: Partial<CashflowGroup>, state: StateRef) {
  state.totals.savings += amt;
  state.cashflowMap[ym].totalSav += amt;
  state.allocTotals.savings += amt;

  state.dailyAllocMap.savings[isoDate] = (state.dailyAllocMap.savings[isoDate] || 0) + amt;
  state.monthlyAllocMap.savings[ym] = (state.monthlyAllocMap.savings[ym] || 0) + amt;

  if (cGroup) {
    let groupEntry = state.allocGroupsMap.savings.find(g => g.id === cGroup);
    if (!groupEntry) {
      groupEntry = { id: cGroup, name: groupObj.name, icon: groupObj.icon, amount: 0, color: groupObj.color };
      state.allocGroupsMap.savings.push(groupEntry);
    }
    groupEntry.amount += amt;
  }
}

/** Rent is a lump on the day it is paid, so it stays out of the work-day / day-off split (it would just mark that weekday as heavier). */
function accumulateDayOfWeekStats(amt: number, isoDate: string, isFood: boolean, isRent: boolean, totals: Totals) {
  const dateObj = parseDateStrToObj(isoDate);
  const dow = dateObj.getDay();
  totals.dayOfWeekMap[dow] += amt;
  totals.expenseDailyMap[isoDate] = (totals.expenseDailyMap[isoDate] || 0) + amt;
  if (isRent) return;
  totals.livingDailyMap[isoDate] = (totals.livingDailyMap[isoDate] || 0) + amt;
  if (dow === 0 || dow === 6) {
    totals.weekend += amt;
    if (isFood) totals.foodWeekend += amt;
  } else {
    totals.weekday += amt;
    if (isFood) totals.foodWeekday += amt;
  }
  if (isFood) {
    totals.foodDailyMap[isoDate] = (totals.foodDailyMap[isoDate] || 0) + amt;
  }
}

function trackTrendAndGlobal(isoDate: string, txContext: TxContext, kinds: TxKinds, startPrev: string | null, endPrev: string | null, state: AnalyticsState, period: string) {
  const { amt, isExp, isInc, cGroupId } = txContext;
  const { globalDailySum, globalLivingDailySum, globalLivingGroupDailySum, prevTotals } = state;
  if (isExp) {
    globalDailySum[isoDate] = (globalDailySum[isoDate] || 0) + amt;
    if (!kinds.isRent && !kinds.isSubscription) {
      globalLivingDailySum[isoDate] = (globalLivingDailySum[isoDate] || 0) + amt;
      const groupDays = (globalLivingGroupDailySum[cGroupId || 'none'] ??= {});
      groupDays[isoDate] = (groupDays[isoDate] || 0) + amt;
    }
  }
  if (startPrev && endPrev && isoDate >= startPrev && isoDate <= endPrev) {
    prevTotals.txCount = (prevTotals.txCount || 0) + 1;
    if (isInc) prevTotals.income += amt;
    else if (isExp) prevTotals.expense += amt;
    const m = (state.prevByMonth[monthKeyOf(isoDate, period)] ??= { income: 0, expense: 0, txCount: 0 });
    m.txCount += 1;
    if (isInc) m.income += amt;
    else if (isExp) m.expense += amt;
  }
}

/** Rent and subscriptions are paid once however many days are left: fixed for the whole unit, rows dated ahead included. */
function trackForecasting(
  isoDate: string, txContext: TxContext, kinds: TxKinds,
  isCurrentMonth: boolean, todayStr: string, forecastRef: AnalyticsState['forecastRef'],
) {
  const { amt, isExp } = txContext;
  if (!isCurrentMonth || !isExp) return;
  const isFixed = kinds.isRent || kinds.isSubscription;
  if (isFixed) forecastRef.fixedTotal += amt;
  if (isoDate <= todayStr) {
    forecastRef.expenseUpToToday += amt;
    if (isFixed) forecastRef.fixedUpToToday += amt;
  }
}

function ensureCashflowMonth(cashflowMap: CashflowMap, ym: string, cashflowGroups: CashflowGroup[]) {
  if (!cashflowMap[ym]) {
    const groups: Record<string, number> = {};
    for (const g of cashflowGroups) {
      groups[g.id] = 0;
    }
    cashflowMap[ym] = { monthStr: ym, totalExp: 0, income: 0, totalSav: 0, groups };
  }
}

function checkExpenseFilterPass(isNeed: boolean, isWant: boolean, catId: string, catName: string | undefined, opts: AggregationOptions) {
  if (opts.hideFixedExpenses && isNeed) return false;
  if (opts.hideWantExpenses && isWant) return false;
  return matchesDashboardFilter(catId, catName, opts.activeFilters);
}

function accumulateExpenseItem(
  t: TransactionDisplay, txContext: TxContext, ym: string, isoDate: string, cGroup: string,
  flags: { isFood: boolean; isRent: boolean; isSubscription: boolean },
  opts: AggregationOptions, state: AnalyticsState,
) {
  const { amt, catId, catObj, aType, isNeed, isWant, groupObj } = txContext;
  const { totals, cashflowMap, dayExpenseMap, stateRef } = state;
  totals.expense += amt;
  cashflowMap[ym].totalExp += amt;
  dayExpenseMap[isoDate] = (dayExpenseMap[isoDate] || 0) + amt;

  accumulateRentAndFoodTotals(amt, catObj.name, flags.isRent, flags.isFood, totals);
  if (flags.isSubscription) {
    accumulateSubscriptionTotals(t, amt, catObj.name, catId, totals, isoDate);
  }

  if (isNeed) {
    totals.fixed += amt;
  } else if (isWant) {
    totals.variable += amt;
  }
  // Habit spend (everything but rent and subscriptions), kept by date so only the days that have passed count.
  if ((isNeed || isWant) && !flags.isRent && !flags.isSubscription) {
    const side = isNeed ? 'need' : 'want';
    totals.habitDaily[side][isoDate] = (totals.habitDaily[side][isoDate] || 0) + amt;
    if (amt > 0 && amt <= SMALL_SPEND_MAX) {
      const day = totals.smallDaily[isoDate] ?? (totals.smallDaily[isoDate] = { count: 0, amount: 0 });
      day.count += 1;
      day.amount += amt;
    }
  }

  accumulateExpenseBreakdown({ amt, catId, aType, isWant, cGroup, groupObj }, ym, isoDate, stateRef);
  if (checkExpenseFilterPass(isNeed, isWant, catId, catObj.name, opts)) {
    accumulateChartExpense(amt, catId, ym, isoDate, stateRef);
  }
}

function processAnalyticsTx(t: TransactionDisplay, isoDate: string, txContext: TxContext, kinds: TxKinds, opts: AggregationOptions, state: AnalyticsState) {
  if (!isDateInFilter(isoDate, opts.filterPeriod)) return false;

  const { amt, catId, cGroupId, groupObj, isInc, isSav, isExp } = txContext;
  const { groupMeta } = opts;
  const { isFood, isRent } = kinds;
  const { totals, cashflowMap, cashflowCatMap, dayIncomeMap } = state;
  const ym = monthKeyOf(isoDate, opts.filterPeriod);
  state.uniqueMonthsSet.add(ym);

  ensureCashflowMonth(cashflowMap, ym, opts.cashflowGroups);

  // A month / pay cycle that has not started yet holds only rows entered ahead: kept apart so the headline totals
  // match the cashflow table's footer, which leaves such units out.
  if (unitStartOf(ym, opts.filterPeriod) > state.stateRef.todayIso) {
    if (isInc) state.planTotals.income += amt;
    else if (isSav) state.planTotals.savings += amt;
    else state.planTotals.expense += amt;
  }

  const cGroup = resolveFallbackGroupId(cGroupId, isInc, isSav, groupMeta);
  if (cashflowMap[ym].groups[cGroup] !== undefined) {
    cashflowMap[ym].groups[cGroup] += amt;
  }
  const catMonths = (cashflowCatMap[catId] ??= {});
  catMonths[ym] = (catMonths[ym] || 0) + amt;

  if (isInc) {
    totals.income += amt;
    cashflowMap[ym].income += amt;
    dayIncomeMap[isoDate] = (dayIncomeMap[isoDate] || 0) + amt;
  } else if (isSav) {
    accumulateSavingsItem(amt, isoDate, ym, cGroup, groupObj, state.stateRef);
  } else {
    accumulateExpenseItem(t, txContext, ym, isoDate, cGroup, kinds, opts, state);
  }

  if (isExp) {
    accumulateDayOfWeekStats(amt, isoDate, isFood, isRent, totals);
  }

  return true;
}

export function executeTransactionAggregation(
  transactions: TransactionDisplay[],
  catMapLookup: CatLookup,
  windowMeta: ReturnType<typeof calculatePeriodWindow>,
  opts: AggregationOptions,
  state: AnalyticsState,
) {
  const { startPrev, endPrev, isCurrentMonth, todayStr } = windowMeta;

  transactions.forEach(t => {
    const isoDate = t.date;
    if (!isoDate) return;

    const txContext = resolveTransactionContext(t, catMapLookup, opts.cashflowGroups, opts.groupMeta.fallbackExpId);
    const kinds = classifyTx(txContext, opts.groupMeta);
    trackTrendAndGlobal(isoDate, txContext, kinds, startPrev, endPrev, state, opts.filterPeriod);

    if (processAnalyticsTx(t, isoDate, txContext, kinds, opts, state)) {
      trackForecasting(isoDate, txContext, kinds, isCurrentMonth, todayStr, state.forecastRef);
    }
  });
}

