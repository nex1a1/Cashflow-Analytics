import type { Request, Response } from 'express';
import calendarService from '../services/calendarService';
import { calendarDaySchema } from '../validations/calendarValidation';

export const getAllCalendarDays = (_req: Request, res: Response) => {
    const rows = calendarService.getAll();
    const data = rows.map(row => ({
        date: row.date,
        type_id: row.day_type_id,
        note: row.note,
        note_icon: row.note_icon,
        type_label: row.type_label,
        type_color: row.type_color
    }));
    res.json(data);
};

export const upsertCalendarDay = (req: Request, res: Response) => {
    const validatedData = calendarDaySchema.parse(req.body);
    calendarService.upsert(validatedData.date, validatedData.type_id, validatedData.note, validatedData.note_icon);
    res.json({ success: true });
};
