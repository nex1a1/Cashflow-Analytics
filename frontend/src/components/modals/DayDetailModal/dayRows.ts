import { Category, CashflowGroup, TransactionDisplay } from '@/types';

export type DayCategory = Category & { _group?: CashflowGroup };
type Row = Pick<TransactionDisplay, 'category' | 'category_id'>;

export const rowCategory = (t: Row, catMap: Record<string, DayCategory>): DayCategory | undefined =>
  (t.category_id ? catMap[t.category_id] : undefined) ?? (t.category ? catMap[t.category] : undefined);

/** A row without a known category counts as an expense, as it does in the Calendar and the overview. */
export const rowType = (t: Row, catMap: Record<string, DayCategory>): 'income' | 'expense' | 'savings' => {
  const cat = rowCategory(t, catMap);
  return cat?._group?.type ?? cat?.type ?? 'expense';
};
