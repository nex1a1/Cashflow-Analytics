import { z } from 'zod';

/** z.coerce reads null and '' as 0, which would save a blank amount as a real ฿0 row. */
const amountSchema = z.preprocess(
  v => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v),
  z.coerce.number('ต้องใส่จำนวนเงินเป็นตัวเลข'),
);

const transactionSchema = z.object({
  id: z.coerce.string().min(1),
  date: z.string(), 
  category: z.string().nullable().optional(),
  category_id: z.union([z.string(), z.number().transform(v => String(v))]).nullable().optional(),
  description: z.string().nullable().optional().default(''),
  amount: amountSchema, // ติดลบได้เฉพาะหมวดลงทุน/ออม (= ขาย) — service ตรวจซ้ำ
  asset_id: z.string().nullable().optional(),
  units: z.coerce.number().nullable().optional(),
  // no default here: a missing value must reach resolveAllocationType so the group's own default applies
  allocation_type: z.enum(['need', 'want', 'savings']).nullable().optional(),
  dayNote: z.string().nullable().optional().default(''),
  group_type: z.string().nullable().optional(), 
}).loose();

export const upsertTransactionSchema = z.union([
  transactionSchema,
  z.array(transactionSchema)
]);
