import { describe, it, expect, afterEach, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import Database from 'better-sqlite3';

// db.ts opens its file at import time, so each test points DB_PATH at its own throwaway file BEFORE a fresh import.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schema-test-'));
const savedPath = process.env.DB_PATH;
let open: Database.Database | undefined;

afterEach(() => {
  open?.close();
  open = undefined;
  if (savedPath === undefined) delete process.env.DB_PATH;
  else process.env.DB_PATH = savedPath;
  vi.resetModules();
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { force: true });
});

async function load(name: string, sql?: string) {
  const file = path.join(dir, name);
  if (sql) { const d = new Database(file); d.exec(sql); d.close(); }
  process.env.DB_PATH = file;
  vi.resetModules();
  const { default: db } = await import('../config/db');
  expect(db.name).toBe(file); // never run a migration on the real database
  open = db;
  const { initSchema } = await import('../models/schema');
  return { db, initSchema };
}

const columns = (db: Database.Database, table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(c => c.name);

/** The shape of the oldest backup kept (Cashflow-2026-09.db): STRICT, verified, no trades, note icons or countdowns. */
const SEPTEMBER = `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT) STRICT;
  CREATE TABLE cashflow_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'savings')), allocation_type TEXT DEFAULT 'want', order_index INTEGER DEFAULT 0, color TEXT, icon TEXT, highlight_bg INTEGER DEFAULT 0) STRICT;
  CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT, color TEXT, order_index INTEGER DEFAULT 0, cashflow_group_id TEXT NOT NULL REFERENCES cashflow_groups(id)) STRICT;
  CREATE TABLE day_types (id TEXT PRIMARY KEY, name TEXT NOT NULL, label TEXT NOT NULL, color TEXT, order_index INTEGER DEFAULT 0) STRICT;
  CREATE TABLE calendar_days (date TEXT PRIMARY KEY, day_type_id TEXT NOT NULL REFERENCES day_types(id), note TEXT) STRICT;
  CREATE TABLE transactions (id TEXT PRIMARY KEY, date TEXT NOT NULL, description TEXT, amount INTEGER NOT NULL, category_id TEXT NOT NULL REFERENCES categories(id), allocation_type TEXT, is_deleted INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP) STRICT;
  INSERT INTO settings VALUES ('schema_verified', 'true');
  INSERT INTO cashflow_groups (id, name, type, allocation_type) VALUES ('inc', 'รายได้', 'income', 'want'), ('inv', 'ลงทุน', 'expense', 'savings');
  INSERT INTO categories (id, name, cashflow_group_id) VALUES ('c1', 'บริการรายเดือน', 'inv');
  INSERT INTO day_types (id, name, label) VALUES ('dt1', 'workday', 'ทำงาน');
  INSERT INTO calendar_days VALUES ('2026-09-01', 'dt1', 'วันเกิด');
  INSERT INTO transactions (id, date, description, amount, category_id) VALUES ('t1', '2026-09-01', 'netflix', 12345, 'c1');
`;

describe('initSchema', () => {
  it('upgrades the oldest kept backup without losing or renaming anything', async () => {
    const { db, initSchema } = await load('september.db', SEPTEMBER);
    initSchema();
    initSchema(); // every start runs it again

    expect(columns(db, 'transactions')).toEqual(expect.arrayContaining(['asset_id', 'trade_side', 'units']));
    expect(columns(db, 'calendar_days')).toContain('note_icon');
    expect(columns(db, 'countdown_events')).toContain('every_months');
    expect(db.prepare('SELECT id, type, allocation_type FROM cashflow_groups ORDER BY id').all()).toEqual([
      { id: 'inc', type: 'income', allocation_type: null },
      { id: 'inv', type: 'savings', allocation_type: 'savings' },
    ]);
    expect(db.prepare('SELECT id, name FROM categories').all()).toEqual([{ id: 'c1', name: 'บริการรายเดือน' }]);
    expect(db.prepare('SELECT amount, category_id FROM transactions').all()).toEqual([{ amount: 12345, category_id: 'c1' }]);
    expect(db.prepare('SELECT savings_satang AS s FROM v_monthly_summary').get()).toEqual({ s: 12345 });
  });

  it('refuses a pre-STRICT database and leaves it untouched', async () => {
    const { db, initSchema } = await load('old.db', "CREATE TABLE day_types (id TEXT PRIMARY KEY, label TEXT); INSERT INTO day_types VALUES ('a', 'x');");
    expect(() => initSchema()).toThrow(/day_types/);
    expect(db.prepare('SELECT name FROM sqlite_schema WHERE type = ?').all('table')).toEqual([{ name: 'day_types' }]);
  });

  it('starts a new database with default groups that use icon keys, once', async () => {
    const { db, initSchema } = await load('new.db');
    initSchema();
    const groups = db.prepare('SELECT name, type, allocation_type, icon FROM cashflow_groups ORDER BY order_index').all() as { name: string; icon: string }[];
    expect(groups).toHaveLength(4);
    expect(groups[0]).toMatchObject({ type: 'income', allocation_type: null });
    const icons = [...groups, ...db.prepare('SELECT icon FROM categories').all() as { icon: string }[]].map(r => r.icon);
    expect(icons).toHaveLength(7);
    for (const icon of icons) expect(icon).toMatch(/^[a-z-]+$/);

    db.prepare('DELETE FROM day_types WHERE name = ?').run('ot');
    initSchema();
    expect(db.prepare('SELECT COUNT(*) AS n FROM day_types').get()).toEqual({ n: 9 }); // a deleted default stays deleted
  });
});
