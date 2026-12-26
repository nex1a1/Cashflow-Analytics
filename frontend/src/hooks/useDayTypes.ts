// src/hooks/useDayTypes.ts — the type and note of each day, and the list of day types itself
import { useState, useCallback, useRef, useEffect } from 'react';
import { useToast } from '../context/ToastContext';
import { calendarService, dayTypeService } from '../services/api';
import { DEFAULT_DAY_TYPES } from '../constants';
import { DayNote, DayType } from '../types';
import { parseDateStrToObj } from '../utils/dateHelpers';
import { resolveDefaultDayTypeId } from '../utils/dayTypes';
import { reorderRows, serialQueue } from '../utils/reorder';

export default function useDayTypes() {
  const { showToast: triggerToast } = useToast();
  const [inOrder] = useState(serialQueue);

  const [dayTypes, setDayTypes] = useState<Record<string, string>>({});
  const [dayNotes, setDayNotes] = useState<Record<string, DayNote>>({});
  const [dayTypeConfig, setDayTypeConfig] = useState<DayType[]>(DEFAULT_DAY_TYPES);

  const dayTypesRef = useRef(dayTypes);
  useEffect(() => {
    dayTypesRef.current = dayTypes;
  }, [dayTypes]);

  const handleDayTypeChange = useCallback(async (dateStr: string, type: string) => {
    const before = dayTypesRef.current[dateStr]; // undefined = the day had no explicit type
    setDayTypes(prev => ({ ...prev, [dateStr]: type }));
    try {
      await calendarService.save(dateStr, type);
    } catch (err) {
      console.error('Failed to save day type to DB:', err);
      setDayTypes(prev => {
        if (prev[dateStr] !== type) return prev; // a newer change owns this day now
        const next = { ...prev };
        if (before === undefined) delete next[dateStr];
        else next[dateStr] = before;
        return next;
      });
      triggerToast('บันทึกประเภทวันไม่สำเร็จ: ' + (err as Error).message, 'error');
    }
  }, [triggerToast]);

  // โน้ตต้องผูกกับแถว calendar_days (day_type_id NOT NULL) จึงส่งประเภทวันที่หน้าจอแสดงอยู่ไปด้วยเสมอ
  const handleDayNoteChange = useCallback(async (dateStr: string, text: string, icon: string): Promise<boolean> => {
    const next: DayNote = { text: text.trim(), icon: text.trim() ? icon : '' }; // ไอคอนอยู่ได้เฉพาะโน้ตที่มีข้อความ
    const before: DayNote = dayNotes[dateStr] ?? { text: '', icon: '' };
    if (next.text === before.text && next.icon === before.icon) return true;

    const dow = parseDateStrToObj(dateStr).getDay();
    const typeId = dayTypes[dateStr] || resolveDefaultDayTypeId(dayTypeConfig, dow === 0 || dow === 6);
    if (!typeId) return false;

    const apply = (value: DayNote, onlyIf?: DayNote) => setDayNotes(prev => {
      const cur = prev[dateStr] ?? { text: '', icon: '' };
      if (onlyIf && (cur.text !== onlyIf.text || cur.icon !== onlyIf.icon)) return prev; // a newer note owns this day now
      const map = { ...prev };
      if (value.text) map[dateStr] = value;
      else delete map[dateStr];
      return map;
    });

    apply(next);
    try {
      await calendarService.save(dateStr, typeId, next.text, next.icon);
      return true;
    } catch (err) {
      console.error('Failed to save day note to DB:', err);
      apply(before, next);
      return false;
    }
  }, [dayNotes, dayTypes, dayTypeConfig]);

  const handleDayTypeConfigChange = useCallback(async (id: string, field: string, value: unknown) => {
    const dt = dayTypeConfig.find(d => d.id === id);
    if (!dt) return false;
    const updatedDt = { ...dt, [field]: value };
    setDayTypeConfig(prev => prev.map(d => (d.id === id ? updatedDt : d)));
    try {
      await dayTypeService.save(updatedDt);
      return true;
    } catch (err) {
      // roll back only this field, and only while it still holds this edit
      setDayTypeConfig(prev => prev.map(d =>
        (d.id === id && d[field as keyof typeof d] === value ? { ...d, [field]: dt[field as keyof typeof dt] } : d)));
      triggerToast('อัปเดตประเภทวันไม่สำเร็จ: ' + (err as Error).message, 'error');
      return false;
    }
  }, [dayTypeConfig, triggerToast]);

  const handleAddDayType = useCallback(async () => {
    const newDt: DayType = {
      id: crypto.randomUUID(),
      label: 'ประเภทวันใหม่',
      color: '#64748B',
      name: '',
      order_index: dayTypeConfig.length + 1
    };
    try {
      await dayTypeService.save(newDt);
      setDayTypeConfig(prev => [...prev, newDt]);
      triggerToast('เพิ่มประเภทวันสำเร็จ', 'success');
    } catch (err) {
      triggerToast('ไม่สามารถเพิ่มประเภทวันได้: ' + (err as Error).message, 'error');
    }
  }, [dayTypeConfig.length, triggerToast]);

  const handleDeleteDayType = useCallback(async (id: string) => {
    try {
      await dayTypeService.deleteById(id);
      setDayTypeConfig(prev => prev.filter(d => d.id !== id));
      triggerToast('ลบประเภทวันสำเร็จ', 'success');
    } catch (err) {
      triggerToast('ไม่สามารถลบประเภทวันได้: ' + (err as Error).message, 'error');
    }
  }, [triggerToast]);

  const handleReorderDayTypes = useCallback(async (ids: string[]) => {
    const updated = reorderRows(dayTypeConfig, ids);
    if (!updated) return;
    setDayTypeConfig(updated);
    try {
      await inOrder(async () => {
        for (const dt of updated) {
          if (dayTypeConfig.find(o => o.id === dt.id)?.order_index !== dt.order_index) await dayTypeService.save(dt);
        }
      });
    } catch (err) {
      triggerToast('ไม่สามารถบันทึกลำดับได้: ' + (err as Error).message, 'error');
      // rows are saved one by one: the ones before the failure are already stored, so show the server's order
      const fresh = await dayTypeService.getAll().catch(() => null);
      setDayTypeConfig(fresh?.length ? fresh : dayTypeConfig);
    }
  }, [dayTypeConfig, inOrder, triggerToast]);

  return {
    dayTypes,
    setDayTypes,
    dayNotes,
    setDayNotes,
    dayTypeConfig,
    setDayTypeConfig,
    handleDayTypeChange,
    handleDayNoteChange,
    handleDayTypeConfigChange,
    handleAddDayType,
    handleDeleteDayType,
    handleReorderDayTypes,
  };
}
