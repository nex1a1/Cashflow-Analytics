// src/hooks/useCashflowGroups.ts — add, edit, delete and reorder cashflow groups
import { useState, useCallback, useRef, useEffect, type Dispatch, type SetStateAction } from 'react';
import { useToast } from '../context/ToastContext';
import { groupService } from '../services/api';
import { CashflowGroup, Category } from '../types';
import { reorderRows, serialQueue } from '../utils/reorder';

interface UseCashflowGroupsProps {
  cashflowGroups: CashflowGroup[];
  setCashflowGroups: Dispatch<SetStateAction<CashflowGroup[]>>;
  /** a group still used by one of these can't be deleted */
  categories: Category[];
  loadGroups: () => Promise<void>;
}

export default function useCashflowGroups({ cashflowGroups, setCashflowGroups, categories, loadGroups }: UseCashflowGroupsProps) {
  const { showToast: triggerToast } = useToast();
  const [inOrder] = useState(serialQueue);

  const categoriesRef = useRef(categories);
  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  const handleUpdateCashflowGroup = useCallback(async (group: Partial<CashflowGroup>, options?: { silent?: boolean }) => {
    try {
      await groupService.save(group);
      await loadGroups();
      if (!options?.silent) {
        triggerToast('อัปเดตกลุ่มสำเร็จ', 'success');
      }
    } catch (err) {
      triggerToast('ไม่สามารถอัปเดตกลุ่มได้: ' + (err as Error).message, 'error');
      throw err;
    }
  }, [loadGroups, triggerToast]);

  const handleAddCashflowGroup = useCallback(async (type: CashflowGroup['type'] = 'expense') => {
    const g = {
      id: crypto.randomUUID(),
      name: 'กลุ่มใหม่',
      type,
      order_index: Math.max(0, ...cashflowGroups.map(x => x.order_index)) + 1,
      color: type === 'expense' ? '#6366F1' : '#10B981',
      icon: 'sparkles',
      highlight_bg: 0,
      highlightBg: false,
      allocation_type: type === 'income' ? null : type === 'savings' ? 'savings' as const : 'want' as const
    };
    try {
      await groupService.save(g);
      await loadGroups();
      triggerToast('เพิ่มกลุ่มสำเร็จ', 'success');
      return g.id; // so the view can focus its name
    } catch (err) {
      triggerToast('ไม่สามารถเพิ่มกลุ่มได้: ' + (err as Error).message, 'error');
      return undefined;
    }
  }, [cashflowGroups, loadGroups, triggerToast]);

  const handleDeleteCashflowGroup = useCallback(async (id: string) => {
    if (categoriesRef.current.some(c => (c.cashflowGroup || c.cashflow_group_id) === id)) {
      triggerToast('ไม่สามารถลบได้ มีหมวดหมู่กำลังใช้งานกลุ่มนี้อยู่', 'error');
      return;
    }
    try {
      await groupService.deleteById(id);
      await loadGroups();
      triggerToast('ลบกลุ่มสำเร็จ', 'success');
    } catch (err) {
      triggerToast('ไม่สามารถลบกลุ่มได้: ' + (err as Error).message, 'error');
    }
  }, [loadGroups, triggerToast]);

  /** `ids`: some groups (those of one type, usually) in their new order. */
  const handleReorderCashflowGroups = useCallback(async (ids: string[]) => {
    const before = [...cashflowGroups].sort((a, b) => a.order_index - b.order_index);
    const updated = reorderRows(before, ids);
    if (!updated) return;
    setCashflowGroups(updated);
    try {
      await inOrder(async () => {
        for (const group of updated) {
          if (before.find(o => o.id === group.id)?.order_index !== group.order_index) await groupService.save(group);
        }
      });
    } catch (err) {
      console.error('Failed to save groups order:', err);
      triggerToast('ไม่สามารถจัดเรียงลำดับกลุ่มได้: ' + (err as Error).message, 'error');
      await loadGroups();
    }
  }, [cashflowGroups, setCashflowGroups, inOrder, loadGroups, triggerToast]);

  return {
    handleUpdateCashflowGroup,
    handleAddCashflowGroup,
    handleDeleteCashflowGroup,
    handleReorderCashflowGroups,
  };
}
