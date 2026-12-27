// src/views/Dashboard/components/CashflowTable/CashflowTableGroupCells.tsx
import React from 'react';
import { formatMoney, hexToRgb } from '@/utils/formatters';
import { calculateAdjustedGroupValue, groupTintColor } from './helpers';
import { GROUP_COL_CLS, CAT_COL_CLS } from './constants';
import { GroupCellsProps } from './types';

import { tc, readable } from '@/constants/theme';
export function CashflowTableGroupCells({
  g, isLastGroup, isIncome, expandedGroups, getActiveCatsForGroup,
  row, excludedGroups, excludedCategories, categories,
  filteredGroupMap, filteredCatMap, analytics,
  thinBorder, boundaryBorder, boxBorder, isExcluded,
}: GroupCellsProps) {
  const isExpanded = expandedGroups.has(g.id);
  const cats = getActiveCatsForGroup(g.id);
  const isGroupExcluded = excludedGroups.has(g.id);
  const isCellFaded = isExcluded || isGroupExcluded;

  const adjustedGroupVal = calculateAdjustedGroupValue({
    groupId: g.id, row, excludedCategories, categories, filteredGroupMap, filteredCatMap, analytics,
  });

  const defaultColor = isIncome ? tc('income') : tc('gray-300');
  const groupTextColor = isCellFaded ? undefined : readable(g.color || defaultColor);
  const boundaryCls = isLastGroup && !isExpanded ? boundaryBorder : '';

  return (
    <React.Fragment>
      <td
        data-col={`g-${g.id}`}
        className={`px-3 py-2 truncate ${isIncome ? 'font-semibold' : 'font-medium'} border-l border-b ${isExpanded ? boxBorder : thinBorder} ${boundaryCls} ${GROUP_COL_CLS} ${
          isCellFaded ? 'opacity-40 select-none text-neutral-400 line-through bg-canvas' : 'cashflow-tint'
        }`}
        style={{ color: groupTextColor, '--cell-rgb': hexToRgb(groupTintColor(g)) } as React.CSSProperties}
      >
        {adjustedGroupVal > 0 ? formatMoney(adjustedGroupVal) : <span className="text-neutral-600 font-normal select-none">-</span>}
      </td>
      {isExpanded && cats.map((c, cIdx) => {
        const amt = filteredCatMap[c.id]?.[row.monthStr] ?? (analytics.monthlyCatMap?.[c.id]?.[row.monthStr] || 0);
        const isCatExcluded = excludedCategories?.has(c.id);
        const isCatFaded = isCellFaded || isCatExcluded;
        const catBoundaryCls = cIdx === cats.length - 1 && isLastGroup ? boundaryBorder : thinBorder;

        return (
          <td
            key={c.id}
            data-col={`c-${c.id}`}
            className={`px-2 py-2 text-[11px] tabular-nums font-black truncate border-l border-b ${catBoundaryCls} ${CAT_COL_CLS} ${
              isCatFaded ? 'opacity-40 select-none text-neutral-400 line-through bg-canvas' : 'cashflow-tint cashflow-tint-sub'
            }`}
            style={{ color: isCatFaded ? undefined : (c.color ? readable(c.color) : undefined), '--cell-rgb': hexToRgb(c.color || groupTintColor(g)) } as React.CSSProperties}
          >
            {amt > 0 ? formatMoney(amt) : <span className="text-neutral-600 font-normal select-none">-</span>}
          </td>
        );
      })}
    </React.Fragment>
  );
}
