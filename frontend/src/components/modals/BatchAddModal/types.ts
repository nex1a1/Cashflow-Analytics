import { AllocationType, CashflowGroup, Category } from '@/types';

export interface PendingBatchItem {
  id: string;
  date: string;
  category: string;
  category_id?: string;
  description: string;
  amount: number;
  allocation_type?: AllocationType | null;
  dayNote?: string;
  _catObj?: Category & { _group?: CashflowGroup };
  _isInc?: boolean;
  /** หมวดลงทุน/ออม — amount เก็บเป็นค่าบวกในตะกร้า ติดลบตอนบันทึกถ้า side = 'sell' */
  _isSavings?: boolean;
  side?: 'buy' | 'sell';
  asset_id?: string | null;
  units?: number | null;
}
