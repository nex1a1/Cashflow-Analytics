// The overview has no setting for "which group is food": it reads group and category names. These are those rules,
// shared by the calculations and by Settings, which warns before a rename makes a figure stop counting.
import { RENT_KEYWORDS } from './kakeibo';

const FOOD_KEYWORDS = ['อาหาร', 'food', 'กิน'];
const SUBSCRIPTION_KEYWORDS = ['บริการรายเดือน', 'รายเดือน', 'subscription'];
const has = (name: string | null | undefined, words: readonly string[]) => {
  const lower = (name || '').toLowerCase();
  return words.some(w => lower.includes(w));
};

export const isFoodGroupName = (name?: string | null) => has(name, FOOD_KEYWORDS);
export const isRentGroupName = (name?: string | null) => has(name, RENT_KEYWORDS);
export const isSubscriptionGroupName = (name?: string | null) => has(name, SUBSCRIPTION_KEYWORDS);

export type RentPart = 'rent' | 'electricity' | 'internet' | 'water';
/** Exact names: the parts of the rent card, and the fixed costs the Ledger table leaves out. */
const RENT_PARTS: Record<string, RentPart> = {
  'ค่าเช่า/ค่าหอพัก': 'rent', 'ค่าไฟ': 'electricity', 'ค่าเน็ต': 'internet', 'ค่าน้ำ': 'water',
};
export const FIXED_COST_CATEGORIES = Object.keys(RENT_PARTS);
export const rentPartOf = (categoryName?: string | null): RentPart | undefined => RENT_PARTS[categoryName ?? ''];

export type SubscriptionPart = 'software' | 'shopping' | 'streaming' | 'other';
export const subscriptionPartOf = (categoryName?: string | null): SubscriptionPart =>
  has(categoryName, ['ซอฟต์แวร์', 'ai', 'software']) ? 'software'
    : has(categoryName, ['ช้อปปิ้ง', 'shopping', 'ส่งอาหาร']) ? 'shopping'
      : has(categoryName, ['บันเทิง', 'สตรีม', 'stream']) ? 'streaming' : 'other';

const SUBSCRIPTION_PART_LABEL: Record<SubscriptionPart, string> = { software: 'ซอฟต์แวร์/AI', shopping: 'สมาชิกช้อปปิ้ง', streaming: 'บันเทิง/สตรีมมิ่ง', other: 'อื่นๆ' };

/** What stops counting if this expense group gets the new name; null = nothing. */
export function groupRenameWarning(oldName: string, newName: string): string | null {
  const lost = [
    isFoodGroupName(oldName) && !isFoodGroupName(newName) && 'ค่าอาหาร',
    isRentGroupName(oldName) && !isRentGroupName(newName) && 'ค่าที่พัก',
    isSubscriptionGroupName(oldName) && !isSubscriptionGroupName(newName) && 'บริการรายเดือน',
  ].filter(Boolean);
  return lost.length ? `หน้าภาพรวมหายอด${lost.join(' และ')}จากชื่อกลุ่มนี้ ถ้าเปลี่ยน กลุ่มนี้จะไม่ถูกนับในยอดนั้น` : null;
}

/** Same for a category; `groupName` decides which figures it feeds. */
export function categoryRenameWarning(oldName: string, newName: string, groupName: string): string | null {
  if (rentPartOf(oldName) && rentPartOf(newName) !== rentPartOf(oldName)) {
    return `ระบบจำ "${oldName}" จากชื่อนี้ ถ้าเปลี่ยน ยอดนี้จะหายจากรายละเอียดที่พักในหน้าภาพรวม และจะถูกรวมในตารางบัญชี`;
  }
  if (!isSubscriptionGroupName(groupName)) return null;
  const was = subscriptionPartOf(oldName), now = subscriptionPartOf(newName);
  return was !== 'other' && now !== was
    ? `หน้าภาพรวมจะย้ายยอดของหมวดนี้จาก "${SUBSCRIPTION_PART_LABEL[was]}" ไปอยู่ใน "${SUBSCRIPTION_PART_LABEL[now]}"` : null;
}
