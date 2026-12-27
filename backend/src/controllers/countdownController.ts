import type { Request, Response } from 'express';
import countdownService from '../services/countdownService';
import { countdownEventSchema } from '../validations/countdownValidation';

export const getAllCountdowns = (_req: Request, res: Response) => {
  res.json(countdownService.getAll());
};

export const upsertCountdown = (req: Request, res: Response) => {
  countdownService.upsert(countdownEventSchema.parse(req.body));
  res.json({ success: true });
};

export const deleteCountdown = (req: Request<{ id: string }>, res: Response) => {
  countdownService.delete(req.params.id);
  res.json({ success: true });
};
