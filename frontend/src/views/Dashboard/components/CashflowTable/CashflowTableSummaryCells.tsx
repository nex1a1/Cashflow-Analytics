// src/views/Dashboard/components/CashflowTable/CashflowTableSummaryCells.tsx
import { formatMoney } from '@/utils/formatters';
import { summaryCellBg, renderMoMBadge } from './helpers';
import {
  SummaryTrendCellProps,
  SummaryNetCellProps,
  SummaryPctLeftCellProps,
  SummaryPctSpentCellProps,
  RowSummaryCellsProps,
} from './types';

function SummaryTrendCell({
  isExcluded, thinBorder, currentAdjustedExpense, prevAdjustedExpense,
}: SummaryTrendCellProps) {
  const expMoMJSX = !isExcluded ? renderMoMBadge(currentAdjustedExpense, prevAdjustedExpense) : null;

  return (
    <td
      data-col="trend"
      className={`px-3 py-2 font-bold border-l-2 border-l-line-strong! border-b ${thinBorder} sticky right-[250px] z-10 shadow-[-6px_0_12px_-4px_rgb(0_0_0/calc(0.35*var(--shadow-k)))] w-[155px] min-w-[155px] max-w-[155px] ${summaryCellBg(isExcluded)} ${isExcluded ? '' : 'text-expense'}`}
    >
      <div className="flex items-center justify-between gap-1">
        <div className="shrink-0">{expMoMJSX}</div>
        <span className="text-[13px] font-bold">{formatMoney(currentAdjustedExpense)}</span>
      </div>
    </td>
  );
}

function SummaryNetCell({ isExcluded, thinBorder, netAmount }: SummaryNetCellProps) {
  const isDeficit = !isExcluded && netAmount < 0;
  let netColor = '';
  if (!isExcluded) netColor = netAmount >= 0 ? 'text-emerald-400' : 'text-danger';
  let bgCls = summaryCellBg(isExcluded);
  if (isDeficit) {
    // opaque base + tint as an image: the cell is sticky, a see-through one lets scrolled numbers show under it
    bgCls += ' bg-linear-to-r from-expense/5 to-expense/5 group-hover:from-expense/10 group-hover:to-expense/10 data-colhover:from-expense/10 data-colhover:to-expense/10';
  }

  return (
    <td
      data-col="net"
      className={`px-3 py-2 font-black border-l border-b ${thinBorder} sticky right-[140px] z-10 w-[110px] min-w-[110px] max-w-[110px] ${bgCls} ${netColor} ${
        isDeficit ? 'shadow-[inset_0_0_0_1px_rgb(var(--danger)/0.2)]' : ''
      }`}
    >
      {formatMoney(netAmount)}
    </td>
  );
}

function SummaryPctLeftCell({
  isExcluded, thinBorder, currentAdjustedIncome, netAmount,
}: SummaryPctLeftCellProps) {
  let pctLeftColor = '';
  if (!isExcluded) {
    pctLeftColor = currentAdjustedIncome > 0 && netAmount < 0 ? 'text-danger' : 'text-emerald-400';
  }
  const pctLeftText =
    currentAdjustedIncome > 0 ? ((netAmount / currentAdjustedIncome) * 100).toFixed(1) + '%' : '0.0%';
  const bgCls = summaryCellBg(isExcluded);

  return (
    <td
      data-col="pct-left"
      className={`px-2 py-2 font-black border-l border-b text-center ${thinBorder} sticky right-[70px] z-10 w-[70px] min-w-[70px] max-w-[70px] ${bgCls} ${pctLeftColor}`}
    >
      {pctLeftText}
    </td>
  );
}

function SummaryPctSpentCell({
  isExcluded, thinBorder, currentAdjustedIncome, currentAdjustedExpense,
}: SummaryPctSpentCellProps) {
  let pctSpentColor = '';
  if (!isExcluded) {
    const isOverSpent = currentAdjustedIncome > 0 && currentAdjustedExpense / currentAdjustedIncome * 100 > 100;
    pctSpentColor = isOverSpent ? 'text-danger' : 'text-neutral-200';
  }
  const pctSpentText =
    currentAdjustedIncome > 0
      ? ((currentAdjustedExpense / currentAdjustedIncome) * 100).toFixed(1) + '%'
      : '-';
  const bgCls = summaryCellBg(isExcluded);

  return (
    <td
      data-col="pct-spent"
      className={`px-2 py-2 font-black border-l border-r border-b text-center ${thinBorder} sticky right-0 z-10 w-[70px] min-w-[70px] max-w-[70px] ${bgCls} ${pctSpentColor}`}
    >
      {pctSpentText}
    </td>
  );
}

export function CashflowTableRowSummaryCells({
  currentAdjustedIncome, currentAdjustedExpense, prevAdjustedExpense,
  isExcluded, thinBorder,
}: RowSummaryCellsProps) {
  const netAmount = currentAdjustedIncome - currentAdjustedExpense;

  return (
    <>
      <SummaryTrendCell
        isExcluded={isExcluded}
        thinBorder={thinBorder}
        currentAdjustedExpense={currentAdjustedExpense}
        prevAdjustedExpense={prevAdjustedExpense}
      />
      <SummaryNetCell
        isExcluded={isExcluded}
        thinBorder={thinBorder}
        netAmount={netAmount}
      />
      <SummaryPctLeftCell
        isExcluded={isExcluded}
        thinBorder={thinBorder}
        currentAdjustedIncome={currentAdjustedIncome}
        netAmount={netAmount}
      />
      <SummaryPctSpentCell
        isExcluded={isExcluded}
        thinBorder={thinBorder}
        currentAdjustedIncome={currentAdjustedIncome}
        currentAdjustedExpense={currentAdjustedExpense}
      />
    </>
  );
}
