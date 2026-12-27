import { ApiError } from '../middleware/ApiError';

// What a row must satisfy before it is stored. No database access here.

/** A row to save. The category may come as an id, a name, or not at all (then it is guessed from the description). */
export interface TransactionInput {
  id?: string;
  date: string;
  /** Baht; negative = a sale, savings groups only */
  amount: number;
  description?: string | null;
  category?: string | null;
  category_id?: string | null;
  allocation_type?: string | null;
  asset_id?: string | null;
  units?: number | null;
}

export type CategoryGroup = { type: string; allocation_type: string | null; category_name?: string };

/** YYYY-MM-DD or D/M/YYYY, Gregorian or Buddhist year; anything else is a 400 (it used to be stored as-is). */
export function normalizeDate(dateStr?: string): string {
  const raw = (dateStr ?? '').trim();
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  const iso = dmy ? null : /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const bad = () => new ApiError(400, `วันที่ไม่ถูกต้อง: "${raw}" (ใช้ YYYY-MM-DD หรือ DD/MM/YYYY)`);
  if (!dmy && !iso) throw bad();

  const [d, m] = dmy ? [Number(dmy[1]), Number(dmy[2])] : [Number(iso![3]), Number(iso![2])];
  let y = Number(dmy ? dmy[3] : iso![1]);
  if (y > 2400) y -= 543; // พ.ศ. → ค.ศ.
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || y > 2400 || probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) throw bad();
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * รายรับไม่มีสัดส่วน, แถวลงทุน/ออม = SAVE เสมอ, รายจ่าย = NEED/WANT เท่านั้น (SAVE หมายถึงลงทุน):
 * ค่าของแถวเองก่อน ไม่มีหรือเป็น SAVE ให้ใช้ของกลุ่ม แล้วค่อย WANT
 */
export function resolveAllocationType(group: CategoryGroup | undefined, currentAlloc?: string | null): string | null {
  if (group?.type === 'income') return null;
  if (group?.type === 'savings') return 'savings';
  return [currentAlloc, group?.allocation_type].find(a => a === 'need' || a === 'want') ?? 'want';
}

/**
 * แถวลงทุน/ออม: จำนวนเงินติดลบ = ขาย (เงินกลับเข้ามา) เก็บค่าสัมบูรณ์ + trade_side='sell'
 * ถ้าผูกสินทรัพย์ (asset_id) ต้องมีจำนวนหน่วย > 0
 */
export function resolveTrade(tx: TransactionInput, group: CategoryGroup | undefined, assetExists: (id: string) => boolean): { amountSatang: number; assetId: string | null; units: number | null; side: 'buy' | 'sell' | null } {
  const amount = tx.amount;
  const isSavings = group?.type === 'savings';
  if (amount < 0 && !isSavings) throw new ApiError(400, 'จำนวนเงินติดลบได้เฉพาะหมวดลงทุน/ออม');

  const assetId: string | null = isSavings && tx.asset_id ? String(tx.asset_id) : null;
  let units: number | null = null;
  if (assetId) {
    if (!assetExists(assetId)) throw new ApiError(400, 'ไม่พบสินทรัพย์ที่เลือก');
    units = Number(tx.units);
    if (!Number.isFinite(units) || units <= 0) throw new ApiError(400, 'ต้องระบุจำนวนหน่วยที่มากกว่า 0 เมื่อเลือกสินทรัพย์');
  }
  const side = amount < 0 ? 'sell' : (assetId ? 'buy' : null);
  return { amountSatang: Math.round(Math.abs(amount) * 100), assetId, units, side };
}
