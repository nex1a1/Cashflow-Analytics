import { useCallback } from 'react';
import useJsonSetting from './useJsonSetting';
import { BUDGETS_SETTING_KEY, parseBudgets } from '@/utils/budgetEnvelope';

/** งบของแต่ละกลุ่มรายจ่าย (สตางค์) เก็บเป็น setting ก้อนเดียว — การโหลด/บันทึก/ถอนเมื่อพลาดอยู่ใน useJsonSetting */
export default function useBudgets() {
  const [budgets, update, ready] = useJsonSetting(BUDGETS_SETTING_KEY, parseBudgets);

  /** baht = null ลบงบของกลุ่มนั้น. คืน false เมื่อบันทึกไม่สำเร็จ ให้ผู้เรียกแสดง error ข้างช่อง */
  const setBudget = useCallback((groupId: string, baht: number | null): Promise<boolean> => update((current) => {
    const next = { ...current };
    if (baht && baht > 0) next[groupId] = Math.round(baht * 100);
    else delete next[groupId];
    return next;
  }), [update]);

  return { budgets, setBudget, ready };
}
