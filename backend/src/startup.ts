import db from './config/db';
import { initSchema } from './models/schema';
import backupService from './services/backupService';
import { log } from './utils/logger';

/** Every table, view, index and trigger as SQL text: two equal answers mean no upgrade ran in between. */
const schemaText = (): string =>
  (db.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY type, name").all() as { sql: string }[]).map(r => r.sql).join('\n');

/**
 * Backup first, then create / upgrade the tables, so the copy holds the data as it was before any migration.
 * Docker restarts a crashed server and the next start rewrites the dated backup, so when an upgrade changed the
 * schema or failed, that copy is also kept under its own pre-upgrade name.
 */
export async function prepareDatabase(): Promise<void> {
  const before = schemaText();
  let copy: string | null = null;
  if (before) { // a brand new database has nothing to save, and must not replace the copies already there
    try {
      copy = (await backupService.createBackup()).filename;
    } catch (err) {
      log.warn('backup', 'สำรองข้อมูลตอนเริ่มระบบไม่สำเร็จ:', err);
    }
  }

  let done = false;
  try {
    initSchema();
    done = true;
  } finally {
    if (copy && (!done || schemaText() !== before)) backupService.keepPreUpgradeCopy(copy);
  }
}
