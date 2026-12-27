import { useState } from 'react';

const without = <T,>(map: Record<string, T>, id: string): Record<string, T> => {
  if (!(id in map)) return map;
  const { [id]: _, ...rest } = map;
  return rest;
};

/** ช่องที่บันทึกตอนออกจากช่อง (id = ช่วงเวลา:ช่อง): ข้อความที่ยังไม่ได้บันทึกหรือบันทึกพลาดอยู่ใน draft
 *  ค่าที่โหลดมาหรือ rollback จึงไม่ทับสิ่งที่ผู้ใช้พิมพ์; แต่ละช่องมีคำเตือนของตัวเอง */
export default function useFieldDrafts() {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  // เพิ่งบันทึกสำเร็จ — ขึ้น "บันทึกแล้ว" จนกว่าจะพิมพ์ต่อ
  const [saved, setSaved] = useState<Record<string, true>>({});

  // ทิ้ง draft เฉพาะถ้ายังเป็นข้อความเดิม (ระหว่างรอ ผู้ใช้อาจกลับมาพิมพ์ต่อ)
  const dropDraft = (id: string, text: string) => setDrafts((d) => (d[id] === text ? without(d, id) : d));

  const change = (id: string, text: string) => {
    setDrafts((d) => ({ ...d, [id]: text }));
    setSaved((m) => without(m, id));
  };

  /** write คืน null = บันทึกแล้ว, ข้อความ = คำเตือนใต้ช่อง (ข้อความที่พิมพ์ยังอยู่) */
  const commit = async (id: string, stored: string, write: (value: string) => Promise<string | null>) => {
    const text = drafts[id];
    if (text === undefined) return;
    const value = text.trim();
    // พิมพ์กลับเป็นข้อความที่เก็บไว้แล้ว: ไม่มีอะไรค้าง คำเตือนของครั้งก่อนจึงต้องหายด้วย
    if (value === stored) { dropDraft(id, text); setErrors((e) => without(e, id)); return; }
    const error = await write(value);
    if (error === null) {
      setErrors((e) => without(e, id));
      dropDraft(id, text);
      setSaved((m) => ({ ...m, [id]: true }));
    } else {
      setErrors((e) => ({ ...e, [id]: error }));
      setDrafts((d) => (id in d ? d : { ...d, [id]: text })); // ออกจากช่องซ้ำระหว่างรอ draft ถูกทิ้งไปแล้ว
    }
  };

  return { drafts, errors, saved, change, commit };
}

export type FieldDrafts = ReturnType<typeof useFieldDrafts>;
