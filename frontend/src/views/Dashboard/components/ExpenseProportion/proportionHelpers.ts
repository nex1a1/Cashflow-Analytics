// src/views/Dashboard/components/ExpenseProportion/proportionHelpers.ts
import { computeEnvelopes, type EnvelopeRow } from '@/utils/budgetEnvelope';
import type { TransactionDisplay } from '@/types';
import type { CategoryItemData } from './types';

/** plan (future-dated) part of one item, never more than the item itself */
export const planOf = (item: CategoryItemData): number => Math.min(item.planAmount || 0, item.amount);

/**
 * Strip order: whole groups side by side (biggest group first), biggest category first inside each, so the
 * group-shaded colours read as blocks.
 */
export function stripOrder(items: CategoryItemData[]): CategoryItemData[] {
  const groupTotal = new Map<string, number>();
  const keyOf = (c: CategoryItemData) => c.cashflow_group_id || `cat:${c.id || c.name}`;
  for (const c of items) groupTotal.set(keyOf(c), (groupTotal.get(keyOf(c)) ?? 0) + c.amount);
  return [...items].sort((a, b) =>
    groupTotal.get(keyOf(b))! - groupTotal.get(keyOf(a))! || keyOf(a).localeCompare(keyOf(b)) || b.amount - a.amount);
}

/** What each category usually costs: its average over the (up to 3) months / cycles before `period`, in Baht. Empty when there is none. */
export function usualByCategory(transactions: TransactionDisplay[], categoryIds: string[], period: string, today: string): Map<string, number> {
  const rows: EnvelopeRow[] = [];
  for (const t of transactions) {
    if (t.group_type === 'expense' && t.category_id) rows.push({ date: t.date, satang: Math.round(t.amount * 100), groupId: t.category_id });
  }
  const usual = new Map<string, number>();
  for (const e of computeEnvelopes(rows, Object.fromEntries(categoryIds.map((id) => [id, 1])), period, today)) {
    if (e.avg) usual.set(e.groupId, e.avg / 100);
  }
  return usual;
}

/** What is left if the excluded categories had cost nothing. */
export function whatIfWithout(items: CategoryItemData[], excluded: string[], income: number, net: number) {
  const saved = items.reduce((sum, c) => (excluded.includes(c.id) ? sum + c.amount : sum), 0);
  return { saved, left: net + saved, leftPct: income > 0 ? ((net + saved) / income) * 100 : null };
}
