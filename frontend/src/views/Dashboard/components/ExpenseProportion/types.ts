// src/views/Dashboard/components/ExpenseProportion/types.ts
export interface CategoryItemData {
  id: string;
  name: string;
  icon?: string;
  color: string;
  amount: number;
  /** part of `amount` dated after today (entered ahead) */
  planAmount?: number;
  percentage: string | number;
  cashflow_group_id?: string;
  order_index?: number;
}
