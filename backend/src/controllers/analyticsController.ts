import type { Request, Response } from 'express';
import analyticsService from '../services/analyticsService';
import { dateRangeQuerySchema } from '../validations/queryValidation';

export const getDashboardAnalytics = (req: Request, res: Response) => {
  const { startDate, endDate } = dateRangeQuerySchema.parse(req.query);
  res.json({
    summary: analyticsService.getSummary(startDate, endDate),
    monthly: analyticsService.getMonthlyAggregation(startDate, endDate),
  });
};
