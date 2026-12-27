// src/views/Dashboard/components/CashflowTable/CashflowTableFooter.tsx
import React, { useMemo } from 'react';
import { formatMoney } from '@/utils/formatters';
import { calculateAdjustedGroupsTotal, calculateActiveMonthGroupTotal } from './helpers';
import { MONTH_COL_CLS, GROUP_COL_CLS, CAT_COL_CLS } from './constants';
import { FooterProps, MonthRow } from './types';

import { tc, readable } from '@/constants/theme';
export const CashflowTableFooter = React.memo(({
  activeIncomeGroups, activeExpenseGroups, expandedGroups,
  getActiveCatsForGroup, analytics, thinBorder, boundaryBorder, boxBorder,
  excludedMonths, excludedGroups, excludedCategories, categories,
  filteredCatMap = {}, filteredGroupMap = {},
}: FooterProps) => {
  const activeMonths = useMemo(
    () => (analytics.sortedCashflow as MonthRow[]).filter((r) => !excludedMonths.has(r.monthStr)),
    [analytics.sortedCashflow, excludedMonths],
  );

  // Fix #3: pre-compute per-month totals once instead of calling getAdjusted* twice in reduce
  const { totalActiveIncome, totalActiveExpense } = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const r of activeMonths) {
      income += calculateAdjustedGroupsTotal({
        groups: activeIncomeGroups, row: r, excludedGroups, excludedCategories, categories,
        filteredGroupMap, filteredCatMap, analytics,
      });
      expense += calculateAdjustedGroupsTotal({
        groups: activeExpenseGroups, row: r, excludedGroups, excludedCategories, categories,
        filteredGroupMap, filteredCatMap, analytics,
      });
    }
    return { totalActiveIncome: income, totalActiveExpense: expense };
  }, [activeMonths, activeIncomeGroups, activeExpenseGroups, excludedGroups, excludedCategories, categories, filteredGroupMap, filteredCatMap, analytics]);

  // Fix #13: แสดง message แทนการหาย เมื่อมีแค่เดือนเดียว (moved after hooks — Rules of Hooks)
  if ((analytics.numMonths as number) <= 1) {
    return (
      <tfoot>
        <tr>
          <td
            colSpan={999}
            className={`px-4 py-2 text-center text-[11px] text-neutral-500 italic border-t ${thinBorder} bg-surface`}
          >
            ยอดรวมจะแสดงเมื่อมีข้อมูลมากกว่า 1 เดือน
          </td>
        </tr>
      </tfoot>
    );
  }

  const totalActiveNet = totalActiveIncome - totalActiveExpense;
  const activeSavingsRate =
    totalActiveIncome > 0 ? ((totalActiveNet / totalActiveIncome) * 100).toFixed(1) : '0.0';
  const activePctSpent =
    totalActiveIncome > 0 ? ((totalActiveExpense / totalActiveIncome) * 100).toFixed(1) : '0.0';

  return (
    <tfoot className={`font-bold border-t ${thinBorder} sticky bottom-0 z-20 shadow-[0_-2px_10px_rgb(0_0_0/calc(0.1*var(--shadow-k)))]`}>
      <tr className="text-slate-200">
        <td
          data-col="month"
          className={`px-3 py-2.5 text-center sticky left-0 z-30 border-l border-r border-b ${thinBorder} shadow-[4px_0_8px_-4px_rgb(0_0_0/calc(0.15*var(--shadow-k)))] ${MONTH_COL_CLS} bg-canvas data-colhover:bg-surface-hover`}
        >
          รวมทั้งหมด
        </td>
        {activeIncomeGroups.map((g, idx) => {
          const isExpanded = expandedGroups.has(g.id);
          const cats = getActiveCatsForGroup(g.id);
          const isLastIncome = idx === activeIncomeGroups.length - 1;
          const isGroupExcluded = excludedGroups.has(g.id);

          return (
            <React.Fragment key={g.id}>
              <td
                data-col={`g-${g.id}`}
                className={`px-3 py-2.5 truncate border-l border-b ${isExpanded ? boxBorder : thinBorder} ${isLastIncome && !isExpanded ? boundaryBorder : ''} ${GROUP_COL_CLS} bg-canvas data-colhover:bg-surface-hover ${isGroupExcluded ? 'opacity-40 select-none text-neutral-400 line-through' : ''}`}
                style={{ color: isGroupExcluded ? undefined : readable(g.color || tc('income')) }}
              >
                {formatMoney(calculateActiveMonthGroupTotal({
                  groupId: g.id, activeMonths, categories, excludedCategories, filteredGroupMap, filteredCatMap, analytics,
                }))}
              </td>
              {isExpanded && cats.map((c, cIdx) => {
                const isCatExcluded = excludedCategories?.has(c.id);
                const isCatFaded = isGroupExcluded || isCatExcluded;

                return (
                  <td
                    key={c.id}
                    data-col={`c-${c.id}`}
                    className={`px-2 py-2.5 text-[11px] font-black uppercase truncate border-l border-b ${cIdx === cats.length - 1 && isLastIncome ? boundaryBorder : thinBorder} ${CAT_COL_CLS} bg-canvas data-colhover:bg-surface-hover ${isCatFaded ? 'opacity-40 select-none text-neutral-400 line-through' : ''}`}
                    style={{ color: isCatFaded ? tc('ink-muted') : (c.color ? readable(c.color) : undefined) }}
                  >
                    {formatMoney(
                      activeMonths.reduce(
                        (s, r) =>
                          s + (filteredCatMap[c.id]?.[r.monthStr] ?? (analytics.monthlyCatMap?.[c.id]?.[r.monthStr] || 0)),
                        0,
                      ),
                    )}
                  </td>
                );
              })}
            </React.Fragment>
          );
        })}

        {activeExpenseGroups.map((g) => {
          const isExpanded = expandedGroups.has(g.id);
          const cats = getActiveCatsForGroup(g.id);
          const isGroupExcluded = excludedGroups.has(g.id);

          return (
            <React.Fragment key={g.id}>
              <td
                data-col={`g-${g.id}`}
                className={`px-3 py-2.5 truncate border-l border-b ${isExpanded ? boxBorder : thinBorder} ${GROUP_COL_CLS} bg-canvas data-colhover:bg-surface-hover ${isGroupExcluded ? 'opacity-40 select-none text-neutral-400 line-through' : ''}`}
                style={{ color: isGroupExcluded ? undefined : readable(g.color || tc('gray-300')) }}
              >
                {formatMoney(calculateActiveMonthGroupTotal({
                  groupId: g.id, activeMonths, categories, excludedCategories, filteredGroupMap, filteredCatMap, analytics,
                }))}
              </td>
              {isExpanded && cats.map((c) => {
                const isCatExcluded = excludedCategories?.has(c.id);
                const isCatFaded = isGroupExcluded || isCatExcluded;

                return (
                  <td
                    key={c.id}
                    data-col={`c-${c.id}`}
                    className={`px-2 py-2.5 text-[11px] font-black uppercase truncate border-l border-b ${thinBorder} ${CAT_COL_CLS} bg-canvas data-colhover:bg-surface-hover ${isCatFaded ? 'opacity-40 select-none text-neutral-400 line-through' : ''}`}
                    style={{ color: isCatFaded ? tc('ink-muted') : (c.color ? readable(c.color) : undefined) }}
                  >
                    {formatMoney(
                      activeMonths.reduce(
                        (s, r) =>
                          s + (filteredCatMap[c.id]?.[r.monthStr] ?? (analytics.monthlyCatMap?.[c.id]?.[r.monthStr] || 0)),
                        0,
                      ),
                    )}
                  </td>
                );
              })}
            </React.Fragment>
          );
        })}

        <td
          data-col="trend"
          className={`px-3 py-2.5 border-l border-l-line-strong! border-b ${thinBorder} text-expense sticky right-[250px] z-30 shadow-[-6px_0_12px_-4px_rgb(0_0_0/calc(0.35*var(--shadow-k)))] w-[155px] min-w-[155px] max-w-[155px] bg-canvas data-colhover:bg-surface-hover`}
        >
          {formatMoney(totalActiveExpense)}
        </td>
        <td
          data-col="net"
          className={`px-3 py-2.5 border-l border-b ${thinBorder} sticky right-[140px] z-30 w-[110px] min-w-[110px] max-w-[110px] bg-canvas data-colhover:bg-surface-hover ${totalActiveNet >= 0 ? 'text-emerald-400' : 'text-danger'}`}
        >
          {formatMoney(totalActiveNet)}
        </td>
        <td
          data-col="pct-left"
          className={`px-2 py-2.5 border-l border-b ${thinBorder} text-center text-emerald-400 sticky right-[70px] z-30 w-[70px] min-w-[70px] max-w-[70px] bg-canvas data-colhover:bg-surface-hover`}
        >
          {totalActiveIncome > 0 ? `${activeSavingsRate}%` : '0%'}
        </td>
        <td
          data-col="pct-spent"
          className={`px-2 py-2.5 border-l border-r border-b ${thinBorder} text-center text-neutral-200 sticky right-0 z-30 w-[70px] min-w-[70px] max-w-[70px] bg-canvas data-colhover:bg-surface-hover`}
        >
          {totalActiveIncome > 0 ? `${activePctSpent}%` : '0%'}
        </td>
      </tr>
    </tfoot>
  );
});

CashflowTableFooter.displayName = 'CashflowTableFooter';
