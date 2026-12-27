import { z } from 'zod';
import { isRealIsoDate } from './isoDate';

const isoDate = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
  .refine(isRealIsoDate, 'วันที่ไม่มีอยู่จริง');

/** the same day a year later, only to compare as text (29 Feb may give a day that does not exist) */
const yearAfter = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;

export const countdownEventSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  title: z.string().trim().min(1, 'ใส่ชื่อเหตุการณ์').max(80, 'ชื่อยาวได้ไม่เกิน 80 ตัวอักษร'),
  date: isoDate,
  endDate: isoDate.nullable().optional(),
  doneThrough: isoDate.nullable().optional(),
  isTask: z.boolean().optional(),
  repeat: z.enum(['none', 'monthly', 'yearly']),
  icon: z.string().max(40).nullable().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Color must be #RRGGBB').nullable().optional(),
  note: z.string().trim().max(200, 'โน้ตยาวได้ไม่เกิน 200 ตัวอักษร').nullable().optional(),
  pinned: z.boolean().optional(),
  everyMonths: z.number().int('จำนวนเดือนต้องเป็นจำนวนเต็ม').min(1, 'ใส่ได้ 1–120 เดือน').max(120, 'ใส่ได้ 1–120 เดือน').nullable().optional(),
}).refine(e => !e.everyMonths || e.repeat === 'none', { path: ['everyMonths'], message: 'เลือกรอบซ้ำได้แบบเดียว' })
  .refine(e => !e.endDate || (e.repeat !== 'monthly' && !e.everyMonths), { path: ['endDate'], message: 'แบบช่วงใช้ได้กับไม่ซ้ำหรือทุกปีเท่านั้น' })
  .refine(e => !e.endDate || e.endDate > e.date, { path: ['endDate'], message: 'วันสิ้นสุดต้องอยู่หลังวันเริ่ม' })
  .refine(e => !e.endDate || e.repeat !== 'yearly' || e.endDate < yearAfter(e.date), { path: ['endDate'], message: 'ช่วงที่ซ้ำทุกปีต้องสั้นกว่า 1 ปี' });

export type CountdownEventInput = z.infer<typeof countdownEventSchema>;
