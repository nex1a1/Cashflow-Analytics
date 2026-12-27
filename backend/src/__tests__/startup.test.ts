import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

// Own database and backup folder, set before the app modules load (same approach as httpApi.test.ts).
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'startup-test-'));
const backups = path.join(tmp, 'backups');
const saved = { DB_PATH: process.env.DB_PATH, BACKUP_DIR: process.env.BACKUP_DIR };
let db: typeof import('../config/db').default | undefined;
let prepareDatabase: typeof import('../startup').prepareDatabase;

const files = () => (fs.existsSync(backups) ? fs.readdirSync(backups) : []);
const kept = () => files().filter(f => f.startsWith('pre-upgrade-'));
const columnsIn = (file: string): string[] => {
  const copy = new Database(path.join(backups, file), { readonly: true });
  try {
    return (copy.prepare('PRAGMA table_info(calendar_days)').all() as { name: string }[]).map(c => c.name);
  } finally {
    copy.close();
  }
};

beforeAll(async () => {
  process.env.DB_PATH = path.join(tmp, 'startup.db');
  process.env.BACKUP_DIR = backups;
  db = (await import('../config/db')).default;
  if (path.resolve(db.name) !== path.resolve(process.env.DB_PATH)) throw new Error(`startup test would use ${db.name}`);
  ({ prepareDatabase } = await import('../startup'));
});

afterAll(() => {
  vi.restoreAllMocks();
  for (const k of ['DB_PATH', 'BACKUP_DIR'] as const) {
    if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
  db?.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('prepareDatabase', () => {
  it('makes no backup of a brand new database, so an empty file never replaces a real copy', async () => {
    await prepareDatabase();
    expect(files()).toEqual([]);
  });

  it('backs up on a normal start without keeping a pre-upgrade copy', async () => {
    await prepareDatabase();
    expect(files()).toContain('Cashflow.db');
    expect(kept()).toEqual([]);
  });

  it('keeps the data as it was before an upgrade, and a restart does not overwrite it', async () => {
    db!.exec('ALTER TABLE calendar_days DROP COLUMN note_icon'); // an older database
    await prepareDatabase();

    expect((db!.prepare('PRAGMA table_info(calendar_days)').all() as { name: string }[]).map(c => c.name)).toContain('note_icon');
    expect(kept()).toHaveLength(1);
    expect(columnsIn(kept()[0])).not.toContain('note_icon');

    await prepareDatabase(); // rewrites the dated backup with the upgraded tables
    expect(columnsIn('Cashflow.db')).toContain('note_icon');
    expect(columnsIn(kept()[0])).not.toContain('note_icon');
  });

  it('keeps a copy and still fails when the upgrade throws', async () => {
    fs.rmSync(path.join(backups, kept()[0]));
    db!.exec('ALTER TABLE calendar_days DROP COLUMN note_icon');
    const exec = vi.spyOn(db!, 'exec').mockImplementation(() => { throw new Error('upgrade broke'); });
    await expect(prepareDatabase()).rejects.toThrow('upgrade broke');
    exec.mockRestore();
    expect(kept()).toHaveLength(1);
  });

  it('starts anyway when the backup itself fails', async () => {
    const backup = vi.spyOn(db!, 'backup').mockRejectedValue(new Error('disk full'));
    await expect(prepareDatabase()).resolves.toBeUndefined();
    backup.mockRestore();
  });
});
