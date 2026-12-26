import type { Request, Response } from 'express';
import categoryService from '../services/categoryService';
import dayTypeService from '../services/dayTypeService';
import { categorySchema } from '../validations/categoryValidation';

export const getAllCategories = (req: Request, res: Response) => {
  const rows = categoryService.getAll();
  res.json(rows);
};

export const upsertCategory = (req: Request, res: Response) => {
  const validatedData = categorySchema.parse(req.body);
  categoryService.upsert(validatedData as any);
  res.json({ success: true });
};

/** What the Settings page needs to say "in use" before a delete is tried: live rows per category, days per day type. */
export const getUsage = (_req: Request, res: Response) => {
  res.json({ categories: categoryService.usageCounts(), dayTypes: dayTypeService.usageCounts() });
};

export const deleteCategory = (req: Request<{ id: string }>, res: Response) => {
  categoryService.delete(req.params.id);
  res.json({ success: true });
};
