import type { FourKind } from '@/utils/kakeibo';

/** สิ่งที่ตั้งใจไว้ของเดือน/รอบหนึ่ง: goal = เป้าเงินเหลือ (satang) ที่ตั้งเอง ไม่มี = ใช้ BUDGET_RULES.surplus.min %,
 *  intent = เรื่องที่ตั้งใจ, kept = ทำได้ไหม (ตอบตอนทบทวน), weeks = โน้ตรายสัปดาห์ { วันแรกของสัปดาห์: ข้อความ } */
export type Kept = 'yes' | 'partly' | 'no';
export interface MonthPlan { goal?: number; intent?: string; kept?: Kept; weeks?: Record<string, string> }
export type MonthPlans = Record<string, MonthPlan>;
/** settings.kakeibo_plans = { [period]: MonthPlan } — แยกจาก month_reflections: key ของช่วงเหมือนกัน */
export const PLANS_SETTING_KEY = 'kakeibo_plans';

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export const parsePlans = (raw: unknown): MonthPlans => {
  const out: MonthPlans = {};
  if (!isRecord(raw)) return out;
  for (const [period, e] of Object.entries(raw)) {
    if (!isRecord(e)) continue;
    const p: MonthPlan = {};
    if (Number.isSafeInteger(e.goal) && (e.goal as number) >= 0) p.goal = e.goal as number;
    if (typeof e.intent === 'string') p.intent = e.intent;
    if (e.kept === 'yes' || e.kept === 'partly' || e.kept === 'no') p.kept = e.kept;
    if (isRecord(e.weeks)) p.weeks = Object.fromEntries(Object.entries(e.weeks).filter((w): w is [string, string] => typeof w[1] === 'string'));
    out[period] = p;
  }
  return out;
};

/** "5,000" / "฿5000.50" → satang; ว่าง = undefined (กลับไปใช้ค่าเริ่มต้น); อ่านไม่ได้หรือติดลบ = null */
export const parseGoal = (text: string): number | undefined | null => {
  const s = text.replace(/[,฿\s]/g, '');
  if (!s) return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const satang = Math.round(Number(s) * 100);
  return Number.isSafeInteger(satang) ? satang : null;
};

/** settings.kakeibo_four = { [category_id]: 'culture' | 'unexpected' } — หมวดที่ไม่ได้เลือกไปตาม NEED/WANT ของแต่ละรายการ */
export type FourChoice = Record<string, Extract<FourKind, 'culture' | 'unexpected'>>;
export const FOUR_SETTING_KEY = 'kakeibo_four';
export const parseFourChoice = (raw: unknown): FourChoice =>
  Object.fromEntries(Object.entries(isRecord(raw) ? raw : {}).filter((e): e is [string, 'culture' | 'unexpected'] => e[1] === 'culture' || e[1] === 'unexpected'));
