import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import db from '../config/db';
import { initSchema } from '../models/schema';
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
    expect(row()).toEqual({ id: ID, title: 'ต่อประกันรถ', date: '2027-03-15', repeat: 'yearly', icon: null, color: '#3B82F6', note: null, pinned: true });
    countdownService.upsert(countdownEventSchema.parse({ id: ID, title: 'ต่อประกันรถ', date: '2027-03-16', repeat: 'none', note: 'กรมธรรม์ 123' }));
    expect(row()).toMatchObject({ date: '2027-03-16', repeat: 'none', note: 'กรมธรรม์ 123', color: null, pinned: false });
  });

  it('rejects impossible dates, empty titles and unknown repeats', () => {
    expect(countdownEventSchema.safeParse({ id: ID, title: 'x', date: '2027-02-30', repeat: 'none' }).success).toBe(false);
    expect(countdownEventSchema.safeParse({ id: ID, title: '  ', date: '2027-02-01', repeat: 'none' }).success).toBe(false);
    expect(countdownEventSchema.safeParse({ id: ID, title: 'x', date: '2027-02-01', repeat: 'weekly' }).success).toBe(false);
    expect(countdownEventSchema.safeParse({ id: ID, title: 'x', date: '2027-02-01', repeat: 'none', color: 'red' }).success).toBe(false);
  });

  it('deletes, and a second delete answers 404', () => {
    countdownService.delete(ID);
    expect(row()).toBeUndefined();
    expect(() => countdownService.delete(ID)).toThrow(/ไม่พบ/);
  });
});
