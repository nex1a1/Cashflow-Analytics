import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Database from 'better-sqlite3';
import db from '../config/db';
import { initSchema } from '../models/schema';
import { ensureCountdownSchema } from '../models/migrations';
import countdownService from '../services/countdownService';
import { countdownEventSchema } from '../validations/countdownValidation';

const ID = 'test-countdown-1';
const cleanup = () => db.prepare('DELETE FROM countdown_events WHERE id = ?').run(ID);

describe('countdown events', () => {
  beforeAll(() => { initSchema(); cleanup(); });
  afterAll(cleanup);

  const row = () => countdownService.getAll().find(e => e.id === ID);

  it('saves, edits and reads back an event with pinned as a boolean', () => {
    countdownService.upsert(countdownEventSchema.parse({ id: ID, title: ' ต่อประกันรถ ', date: '2027-03-15', repeat: 'yearly', color: '#3B82F6', pinned: true }));
    expect(row()).toEqual({ id: ID, title: 'ต่อประกันรถ', date: '2027-03-15', repeat: 'yearly', icon: null, color: '#3B82F6', note: null, pinned: true, everyMonths: null, endDate: null, doneThrough: null, isTask: false });
    countdownService.upsert(countdownEventSchema.parse({ id: ID, title: 'ต่อประกันรถ', date: '2027-03-16', repeat: 'none', note: 'กรมธรรม์ 123' }));
    expect(row()).toMatchObject({ date: '2027-03-16', repeat: 'none', note: 'กรมธรรม์ 123', color: null, pinned: false });
  });

  it('rejects impossible dates, empty titles and unknown repeats', () => {
    expect(countdownEventSchema.safeParse({ id: ID, title: 'x', date: '2027-02-30', repeat: 'none' }).success).toBe(false);
    expect(countdownEventSchema.safeParse({ id: ID, title: '  ', date: '2027-02-01', repeat: 'none' }).success).toBe(false);
    expect(countdownEventSchema.safeParse({ id: ID, title: 'x', date: '2027-02-01', repeat: 'weekly' }).success).toBe(false);
    expect(countdownEventSchema.safeParse({ id: ID, title: 'x', date: '2027-02-01', repeat: 'none', color: 'red' }).success).toBe(false);
  });

  it('saves an every-N-months job, and clears the interval when the kind changes', () => {
    const job = { id: ID, title: 'ขูดหินปูน', date: '2026-12-05', repeat: 'none' };
    countdownService.upsert(countdownEventSchema.parse({ ...job, everyMonths: 6 }));
    expect(row()).toMatchObject({ date: '2026-12-05', repeat: 'none', everyMonths: 6 });
    countdownService.upsert(countdownEventSchema.parse({ ...job, repeat: 'yearly', everyMonths: null }));
    expect(row()).toMatchObject({ repeat: 'yearly', everyMonths: null });
    for (const bad of [{ everyMonths: 0 }, { everyMonths: 121 }, { everyMonths: 1.5 }, { everyMonths: 6, repeat: 'monthly' }]) {
      expect(countdownEventSchema.safeParse({ ...job, ...bad }).success).toBe(false);
    }
  });

  it('saves a range, clears it again, and rejects ranges that make no sense', () => {
    const tax = { id: ID, title: 'ยื่นภาษี', date: '2027-01-01', repeat: 'yearly' };
    countdownService.upsert(countdownEventSchema.parse({ ...tax, endDate: '2027-04-08', doneThrough: '2027-04-08', isTask: true }));
    expect(row()).toMatchObject({ date: '2027-01-01', endDate: '2027-04-08', repeat: 'yearly', doneThrough: '2027-04-08', isTask: true });
    countdownService.upsert(countdownEventSchema.parse({ ...tax, endDate: null }));
    expect(row()).toMatchObject({ endDate: null, doneThrough: null });
    for (const bad of [
      { endDate: '2027-01-01' }, { endDate: '2026-12-31' }, { endDate: '2027-02-30' }, { endDate: '2028-01-01' },
      { endDate: '2027-01-05', repeat: 'monthly' }, { endDate: '2027-01-05', repeat: 'none', everyMonths: 6 },
    ]) expect(countdownEventSchema.safeParse({ ...tax, ...bad }).success).toBe(false);
    expect(countdownEventSchema.safeParse({ ...tax, repeat: 'none', endDate: '2029-01-01' }).success).toBe(true);
  });

  it('adds the newer columns to an older table without touching its rows', () => {
    const old = new Database(':memory:');
    old.exec(`CREATE TABLE countdown_events (id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL,
      repeat TEXT NOT NULL DEFAULT 'none', icon TEXT, color TEXT, note TEXT, pinned INTEGER NOT NULL DEFAULT 0, created_at TEXT) STRICT;
      INSERT INTO countdown_events (id, title, date, repeat, color, pinned) VALUES ('a', 'วันเกิด', '2027-03-18', 'yearly', '#D7A2EB', 1);`);
    ensureCountdownSchema(old);
    ensureCountdownSchema(old); // runs on every start
    expect(old.prepare('SELECT id, title, date, repeat, color, pinned, every_months, end_date, done_through, is_task FROM countdown_events').all())
      .toEqual([{ id: 'a', title: 'วันเกิด', date: '2027-03-18', repeat: 'yearly', color: '#D7A2EB', pinned: 1, every_months: null, end_date: null, done_through: null, is_task: 0 }]);
    old.close();
  });

  it('deletes, and a second delete answers 404', () => {
    countdownService.delete(ID);
    expect(row()).toBeUndefined();
    expect(() => countdownService.delete(ID)).toThrow(/ไม่พบ/);
  });
});
