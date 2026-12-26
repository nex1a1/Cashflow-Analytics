// src/hooks/useCategories.ts
import { useState, useCallback, useRef, useEffect } from 'react';
import { useToast } from '../context/ToastContext';
import { categoryService, groupService } from '../services/api';
import { Category, CashflowGroup, TransactionDisplay } from '../types';
import { reorderRows, serialQueue } from '../utils/reorder';

const TYPE_LABELS: Record<string, string> = { income: 'รายรับ', expense: 'รายจ่าย', savings: 'ลงทุน/ออม' };

export default function useCategories(
  initialCategories: Category[],
  setCashflowGroups?: (groups: CashflowGroup[]) => void
) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const { showToast } = useToast();
  const [inOrder] = useState(serialQueue);

  const categoriesRef = useRef<Category[]>(categories);
  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  const loadCategories = useCallback(async () => {
    try {
      const data = await categoryService.getAll();
      const mapped: Category[] = data.map((c): Category => ({
        id: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        cashflowGroup: c.cashflow_group_id,
        type: c.group_type,
        allocation_type: c.allocation_type,
        order_index: c.order_index || 0
      }));
      setCategories(mapped);
    } catch (err) {
      console.error('Failed to reload categories:', err);
    }
  }, []);

  const loadGroups = useCallback(async () => {
    try {
      const groups = await groupService.getAll();
      if (setCashflowGroups) setCashflowGroups(groups);
    } catch (err) {
      console.error('Failed to reload groups:', err);
    }
  }, [setCashflowGroups]);

  const handleCategoryChange = useCallback(async (catId: string, field: string, value: unknown) => {
    // 1. Update local state immediately for smooth UI
    setCategories(prev =>
      prev.map(c => {
        if (c.id !== catId) return c;
        return { ...c, [field]: value };
      })
    );

    // 2. Retrieve current category and prepare the updated version
    const cat = categoriesRef.current.find(c => c.id === catId);
    if (!cat) return;

    const updatedCat = { ...cat, [field]: value };

    // 3. Only save if name is not empty to avoid 400 errors
    if (updatedCat.name && updatedCat.name.trim() !== '') {
      const toSave = {
        id: updatedCat.id,
        name: updatedCat.name,
        icon: updatedCat.icon,
        color: updatedCat.color,
        cashflow_group_id: updatedCat.cashflowGroup || updatedCat.cashflow_group_id,
        order_index: updatedCat.order_index
      };

      try {
        await categoryService.save(toSave);
      } catch (err) {
        console.error('Failed to save category:', err);
        // Roll back only this field, and only while it still holds this edit — a newer edit (of this or another field) stays
        setCategories(prev => prev.map(c =>
          c.id === catId && c[field as keyof typeof c] === value ? { ...c, [field]: cat[field as keyof typeof cat] } : c));
        showToast('ไม่สามารถบันทึกหมวดหมู่ได้: ' + ((err as Error)?.message || 'ข้อผิดพลาด'), 'error');
        return false;
      }
    }
    return true;
  }, []);

  const handleAddCategory = useCallback(
    async (type?: string, groupId?: string) => {
      try {
        const groups = await groupService.getAll();
        // ประเภทของหมวดมาจากกลุ่ม: ต้องลงกลุ่มชนิดเดียวกันเท่านั้น ไม่ตกไปกลุ่มแรก (รายรับใหม่จะกลายเป็นรายจ่ายเงียบๆ)
        const defaultGroup = groups.find(g => g.id === groupId && (!type || g.type === type))
          ?? (type ? groups.find(g => g.type === type) : groups[0]);

        if (!defaultGroup) {
          const label = TYPE_LABELS[type ?? ''];
          showToast(label ? `กรุณาสร้างกลุ่มชนิด "${label}" ก่อนเพิ่มหมวดหมู่` : 'กรุณาสร้างกลุ่มก่อนเพิ่มหมวดหมู่', 'error');
          return;
        }

        const sameTypeCategories = categoriesRef.current.filter(c => c.type === type);
        const maxOrder =
          sameTypeCategories.length > 0
            ? Math.max(...sameTypeCategories.map(c => c.order_index || 0))
            : 0;

        const newId = crypto.randomUUID();
        const newCatBackend = {
          id: newId,
          name: type === 'income' ? 'รายรับใหม่' : type === 'savings' ? 'สินทรัพย์ลงทุนใหม่' : 'หมวดหมู่ใหม่',
          icon: type === 'income' ? 'coins' : type === 'savings' ? 'piggy-bank' : 'tag',
          color: type === 'income' || type === 'savings' ? '#10B981' : '#64748B',
          cashflow_group_id: defaultGroup.id,
          order_index: maxOrder + 1
        };

        await categoryService.save(newCatBackend);
        await loadCategories(); // Reload to get the correct group_type from server
        showToast('เพิ่มหมวดหมู่สำเร็จ', 'success');
        return newId; // Return ID so the view can focus it
      } catch (err) {
        showToast('ไม่สามารถเพิ่มหมวดหมู่ได้: ' + (err as Error).message, 'error');
        return undefined;
      }
    },
    [loadCategories, showToast]
  );

  const handleDeleteCategory = useCallback(
    async (id: string, transactions: Partial<Pick<TransactionDisplay, 'category' | 'category_id'>>[]) => {
      const catToDelete = categoriesRef.current.find(c => c.id === id);
      if (!catToDelete) return;

      if (transactions.some(t => t.category_id === id || t.category === catToDelete.name)) {
        showToast('ลบไม่ได้: ยังมีรายการที่ใช้หมวดหมู่นี้อยู่ ลบหรือเปลี่ยนหมวดของรายการเหล่านั้นก่อน', 'error');
        return;
      }

      try {
        await categoryService.deleteById(id);
        await loadCategories();
        showToast('ลบหมวดหมู่สำเร็จ', 'success');
      } catch (err) {
        // the server answers 409 with the reason (e.g. rows outside the loaded period still use this category)
        showToast('ไม่สามารถลบหมวดหมู่ได้: ' + (err as Error).message, 'error');
      }
    },
    [loadCategories, showToast]
  );

  /** `ids`: some categories of one type (one group's, usually) in their new order. */
  const handleReorderCategories = useCallback(
    async (ids: string[]) => {
      const type = categoriesRef.current.find(c => c.id === ids[0])?.type;
      const before = categoriesRef.current
        .filter(c => c.type === type)
        .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
      const after = reorderRows(before, ids);
      if (!after) return;

      // move on screen first; the rows are saved one by one, so a failure reloads from the server
      const newIndex = new Map(after.map(c => [c.id, c.order_index]));
      const apply = (list: Category[]) => list.map(c => newIndex.has(c.id) ? { ...c, order_index: newIndex.get(c.id)! } : c);
      categoriesRef.current = apply(categoriesRef.current); // a second quick move starts from this one
      setCategories(apply);
      const oldIndex = new Map(before.map(c => [c.id, c.order_index]));
      const changed = after.filter(c => oldIndex.get(c.id) !== c.order_index);
      try {
        await inOrder(async () => {
          for (const row of changed) {
            const c = categoriesRef.current.find(x => x.id === row.id) ?? row; // a rename made meanwhile stays
            await categoryService.save({
              id: c.id, name: c.name, icon: c.icon, color: c.color,
              cashflow_group_id: c.cashflowGroup || c.cashflow_group_id, order_index: row.order_index,
            });
          }
        });
      } catch (err) {
        loadCategories();
        showToast('ไม่สามารถเปลี่ยนลำดับหมวดหมู่ได้: ' + (err as Error).message, 'error');
      }
    },
    [inOrder, loadCategories, showToast]
  );

  return {
    categories,
    setCategories,
    handleCategoryChange,
    handleAddCategory,
    handleDeleteCategory,
    handleReorderCategories,
    loadCategories,
    loadGroups
  };
}
