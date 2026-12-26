import { z } from 'zod';

/** A real calendar date: "2026-02-30" passes the regex but not this. */
const isRealIsoDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

export const countdownEventSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  title: z.string().trim().min(1, 'ใส่ชื่อเหตุการณ์').max(80, 'ชื่อยาวได้ไม่เกิน 80 ตัวอักษร'),
  date: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .refine(isRealIsoDate, 'วันที่ไม่มีอยู่จริง'),
  repeat: z.enum(['none', 'monthly', 'yearly']),
  icon: z.string().max(40).nullable().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Color must be #RRGGBB').nullable().optional(),
  note: z.string().trim().max(200, 'โน้ตยาวได้ไม่เกิน 200 ตัวอักษร').nullable().optional(),
  pinned: z.boolean().optional(),
  everyMonths: z.number().int('จำนวนเดือนต้องเป็นจำนวนเต็ม').min(1, 'ใส่ได้ 1–120 เดือน').max(120, 'ใส่ได้ 1–120 เดือน').nullable().optional(),
}).refine(e => !e.everyMonths || e.repeat === 'none', { path: ['everyMonths'], message: 'เลือกรอบซ้ำได้แบบเดียว' });

export type CountdownEventInput = z.infer<typeof countdownEventSchema>;
