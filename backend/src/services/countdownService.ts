import db from '../config/db';
import { ApiError } from '../middleware/ApiError';
import { log } from '../utils/logger';
import type { CountdownEventInput } from '../validations/countdownValidation';

export interface CountdownEvent {
  id: string;
  title: string;
  date: string;
  repeat: 'none' | 'monthly' | 'yearly';
  icon: string | null;
  color: string | null;
  note: string | null;
  pinned: boolean;
  /** due every N months after `date` (the last time it was done); null for every other kind */
  everyMonths: number | null;
}

interface Row extends Omit<CountdownEvent, 'pinned'> { pinned: number }

const REPEAT_LABEL = { none: 'ไม่ซ้ำ', monthly: 'ทุกเดือน', yearly: 'ทุกปี' } as const;

class CountdownService {
  getAll(): CountdownEvent[] {
    const rows = db.prepare('SELECT id, title, date, repeat, icon, color, note, pinned, every_months AS everyMonths FROM countdown_events ORDER BY date ASC').all() as Row[];
    return rows.map(r => ({ ...r, pinned: r.pinned === 1 }));
  }

  upsert(e: CountdownEventInput) {
    const result = db.prepare(`
      INSERT INTO countdown_events (id, title, date, repeat, icon, color, note, pinned, every_months)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        date = excluded.date,
        repeat = excluded.repeat,
        icon = excluded.icon,
        color = excluded.color,
        note = excluded.note,
        pinned = excluded.pinned,
        every_months = excluded.every_months
    `).run(e.id, e.title, e.date, e.repeat, e.icon || null, e.color || null, e.note || null, e.pinned ? 1 : 0, e.everyMonths ?? null);
    log.info('db', `วันนับถอยหลัง "${e.title}" ${e.date} (${e.everyMonths ? `ทุก ${e.everyMonths} เดือน` : REPEAT_LABEL[e.repeat]})${e.pinned ? ' ปักหมุด' : ''}`);
    return result;
  }

  delete(id: string) {
    const row = db.prepare('SELECT title FROM countdown_events WHERE id = ?').get(id) as { title: string } | undefined;
    if (!row) throw new ApiError(404, 'ไม่พบเหตุการณ์นี้ อาจถูกลบไปแล้ว');
    const result = db.prepare('DELETE FROM countdown_events WHERE id = ?').run(id);
    log.info('db', `ลบวันนับถอยหลัง "${row.title}"`);
    return result;
  }
}

export default new CountdownService();
