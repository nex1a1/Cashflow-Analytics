import { Transaction } from '../types';
import { bahtFromSatang } from '../utils/logger';

/** A live row with its category and group type, as the list and the search return it. */
export interface TransactionRow extends Omit<Transaction, 'is_deleted' | 'updated_at'> {
  category: string;
  group_type: 'income' | 'expense' | 'savings';
}

export const ROW_COLUMNS = `
  t.id, t.date, t.description, t.amount, t.category_id, t.created_at, t.allocation_type, t.asset_id, t.units, t.trade_side,
  c.name AS category, cg.type AS group_type`;
export const ROW_JOINS = `
  JOIN categories c ON t.category_id = c.id
  JOIN cashflow_groups cg ON c.cashflow_group_id = cg.id`;

const ALLOC_LABEL: Record<string, string> = { need: 'NEED', want: 'WANT', savings: 'ลงทุน/ออม' };

/** One saved or deleted row as a log line. */
export function describeRow(r: { date: string; description: string; amount: number; category?: string; allocation_type?: string | null; units?: number | null; trade_side?: string | null }): string {
  const parts = [r.date];
  if (r.category) parts.push(r.category);
  parts.push(`"${r.description || '-'}"`, bahtFromSatang(r.amount));
  if (r.trade_side) parts.push(`${r.trade_side === 'sell' ? 'ขาย' : 'ซื้อ'}${r.units != null ? ` ${r.units} หน่วย` : ''}`);
  else if (r.allocation_type) parts.push(ALLOC_LABEL[r.allocation_type] ?? r.allocation_type);
  return parts.join(' · ');
}
