import type Database from 'better-sqlite3';
import db from '../config/db';
import { log } from '../utils/logger';
import { recreateViews } from './views';

// Upgrades for databases created by older versions. Called from initSchema (schema.ts).

/**
 * Tables from before STRICT mode (2026-09) are no longer upgraded here. Stop before touching such a file:
 * open it once with commit 2fea233, which still converts it, then come back to this version.
 */
export const refusePreStrictDatabase = (): void => {
  const old = (db.prepare(`
    SELECT name, sql FROM sqlite_schema WHERE type = 'table'
    AND name IN ('settings', 'transactions', 'calendar_days', 'categories', 'day_types', 'cashflow_groups')
  `).all() as { name: string; sql: string }[]).filter(r => !/\bstrict\b/i.test(r.sql)).map(r => r.name);
  if (old.length > 0) {
    throw new Error(`ฐานข้อมูลนี้เป็นรุ่นเก่า (ตาราง ${old.join(', ')} ยังไม่เป็น STRICT) ต้องเปิดด้วยโค้ดที่ commit 2fea233 หนึ่งครั้งก่อน`);
  }
};

/** รายรับไม่ใช้ NEED/WANT — ล้างค่า default 'want' ที่ค้างอยู่ในกลุ่มรายรับ (idempotent) */
export const clearIncomeAllocation = (): void => {
  try {
    const r = db.prepare("UPDATE cashflow_groups SET allocation_type = NULL WHERE type = 'income' AND allocation_type IS NOT NULL").run();
    if (r.changes > 0) log.info('schema', `ล้าง allocation_type ของกลุ่มรายรับ ${r.changes} กลุ่ม`);
  } catch {
    // ครั้งแรกที่ยังไม่มีตาราง — จะถูกเรียกอีกครั้งหลัง seed
  }
};

/**
 * กลุ่มรายจ่ายที่จัดสรรเป็น SAVE (เช่น "ลงทุน/ออม") ย้ายไปเป็นชนิด 'savings' แยกจากรายจ่าย
 * รันครั้งเดียว (ผู้ใช้ยังตั้งกลุ่มรายจ่ายเป็น SAVE เองได้ภายหลังโดยไม่ถูกย้ายซ้ำ)
 */
export const promoteSavingsGroups = (): void => {
  try {
    const done = db.prepare("SELECT value FROM settings WHERE key = 'savings_groups_promoted'").get();
    if (done) return;
    const r = db.prepare("UPDATE cashflow_groups SET type = 'savings' WHERE type = 'expense' AND allocation_type = 'savings'").run();
    db.prepare("INSERT INTO settings (key, value) VALUES ('savings_groups_promoted', 'true')").run();
    if (r.changes > 0) log.info('schema', `ย้ายกลุ่มลงทุน/ออม ${r.changes} กลุ่ม ออกจากรายจ่ายเป็นชนิด savings`);
  } catch {
    // ตาราง cashflow_groups ยังไม่มี (DB ใหม่) — ไม่มีอะไรต้องย้าย
  }
};

/**
 * โน้ตประจำวันมีไอคอนได้: เพิ่มคอลัมน์ note_icon ให้ DB เดิม (idempotent)
 * ต้องรันทุกครั้งที่เปิดระบบ — verifyTableColumns ถูกข้ามเมื่อ schema_verified แล้ว DB เดิมจึงไม่เคยได้คอลัมน์นี้
 * DB ใหม่ยังไม่มีตาราง (จะถูกสร้างพร้อมคอลัมน์ใน initSchema) จึงข้ามเงียบๆ
 */
export const ensureCalendarNoteIcon = (database: Database.Database = db): void => {
  const cols = (database.prepare('PRAGMA table_info(calendar_days)').all() as { name: string }[]).map(c => c.name);
  if (cols.length > 0 && !cols.includes('note_icon')) {
    database.exec('ALTER TABLE calendar_days ADD COLUMN note_icon TEXT');
    log.info('schema', 'เพิ่มคอลัมน์ note_icon ในตารางบันทึกปฏิทินวัน (Calendar Days) เรียบร้อย');
  }
};

/**
 * แท็บนับวัน: วันสำคัญ / วันหมดอายุ / วันต่ออายุ (idempotent, รันทุกครั้งที่เปิดระบบ — DB เดิมที่ verified แล้วก็ได้ตารางนี้)
 * date = วันตั้งต้น (ISO); repeat 'monthly' / 'yearly' หมุนไปรอบถัดไปฝั่ง frontend — เก็บแค่วันตั้งต้น ไม่เขียนทับ
 * end_date = วันสุดท้ายของรายการแบบช่วง (date คือวันเริ่ม) ใช้ได้กับ 'none' / 'yearly' เท่านั้น; NULL = วันเดียว
 * done_through = รอบที่จบไม่เกินวันนี้ทำแล้ว ให้นับรอบถัดไป (เฉพาะรายการที่ซ้ำ); NULL = ยังไม่ได้กดทำแล้ว
 * is_task = รายการที่ซ้ำและต้องลงมือทำ (จ่ายบัตร ต่อภาษี) จึงมีปุ่มทำแล้ว; วันเกิด เงินเดือน = 0
 * every_months = งานที่ต้องทำทุก N เดือน (repeat เป็น 'none'): date คือวันที่ทำครั้งล่าสุด ครบกำหนด = date + N เดือน และเลยกำหนดได้จนกว่าจะกดทำแล้ว
 */
export const ensureCountdownSchema = (database: Database.Database = db): void => {
  database.exec(`
    CREATE TABLE IF NOT EXISTS countdown_events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      repeat TEXT NOT NULL DEFAULT 'none' CHECK(repeat IN ('none', 'monthly', 'yearly')),
      icon TEXT,
      color TEXT,
      note TEXT,
      pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
      every_months INTEGER CHECK(every_months BETWEEN 1 AND 120),
      end_date TEXT,
      done_through TEXT,
      is_task INTEGER NOT NULL DEFAULT 0 CHECK(is_task IN (0, 1)),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
  `);
  // ตารางที่สร้างก่อนมีสีต่อรายการ / รอบทุก N เดือน
  const cols = (database.prepare('PRAGMA table_info(countdown_events)').all() as { name: string }[]).map(c => c.name);
  if (!cols.includes('color')) {
    database.exec('ALTER TABLE countdown_events ADD COLUMN color TEXT');
    log.info('schema', 'เพิ่มคอลัมน์ color ในตารางนับวัน (countdown_events) เรียบร้อย');
  }
  if (!cols.includes('every_months')) {
    database.exec('ALTER TABLE countdown_events ADD COLUMN every_months INTEGER CHECK(every_months BETWEEN 1 AND 120)');
    log.info('schema', 'เพิ่มคอลัมน์ every_months ในตารางนับวัน (countdown_events) เรียบร้อย');
  }
  if (!cols.includes('end_date')) {
    database.exec('ALTER TABLE countdown_events ADD COLUMN end_date TEXT');
    log.info('schema', 'เพิ่มคอลัมน์ end_date ในตารางนับวัน (countdown_events) เรียบร้อย');
  }
  if (!cols.includes('done_through')) {
    database.exec('ALTER TABLE countdown_events ADD COLUMN done_through TEXT');
    log.info('schema', 'เพิ่มคอลัมน์ done_through ในตารางนับวัน (countdown_events) เรียบร้อย');
  }
  if (!cols.includes('is_task')) {
    database.exec('ALTER TABLE countdown_events ADD COLUMN is_task INTEGER NOT NULL DEFAULT 0 CHECK(is_task IN (0, 1))');
    log.info('schema', 'เพิ่มคอลัมน์ is_task ในตารางนับวัน (countdown_events) เรียบร้อย');
  }
};

/**
 * ระบบลงทุน: ตาราง assets / price_cache + คอลัมน์ซื้อขายใน transactions (idempotent, รันทุกครั้งที่เปิดระบบ)
 * แถวขาย = amount เก็บค่าสัมบูรณ์ + trade_side='sell' (ฝั่ง API แปลงเป็นค่าลบ)
 */
export const ensureInvestmentSchema = (): void => {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS assets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('gold_bar', 'gold_ornament', 'us_stock', 'th_stock', 'crypto', 'fund', 'other')),
        symbol TEXT,
        unit_label TEXT,
        manual_price REAL,
        manual_price_at TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      ) STRICT;

      CREATE TABLE IF NOT EXISTS price_cache (
        asset_id TEXT PRIMARY KEY,
        price REAL NOT NULL,
        fetched_at TEXT NOT NULL,
        source TEXT NOT NULL,
        market_at TEXT,
        FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
      ) STRICT;

      -- มูลค่าพอร์ตวันละ 1 จุด (จดตอนดึงราคา/กรอกราคาเอง) ใช้วาดกราฟมูลค่าตามเวลา; สตางค์, เฉพาะสินทรัพย์ที่มีราคา
      CREATE TABLE IF NOT EXISTS portfolio_snapshots (
        date TEXT PRIMARY KEY,
        market_value INTEGER NOT NULL,
        cost INTEGER NOT NULL,
        recorded_at TEXT NOT NULL
      ) STRICT;
    `);

    // เวลาของราคาตามแหล่งข้อมูล (fetched_at = เวลาที่เราดึง) — DB เดิมยังไม่มี
    const cacheCols = (db.prepare('PRAGMA table_info(price_cache)').all() as { name: string }[]).map(c => c.name);
    if (!cacheCols.includes('market_at')) {
      db.exec('ALTER TABLE price_cache ADD COLUMN market_at TEXT');
      log.info('schema', 'เพิ่มคอลัมน์ market_at ในตารางราคา (price_cache) เรียบร้อย');
    }

    const cols = new Set((db.prepare('PRAGMA table_info(transactions)').all() as { name: string }[]).map(c => c.name));
    if (cols.size === 0) return; // DB ใหม่ — ตาราง transactions จะถูกสร้างพร้อมคอลัมน์ครบใน initSchema

    let changed = false;
    if (!cols.has('asset_id')) { db.exec('ALTER TABLE transactions ADD COLUMN asset_id TEXT REFERENCES assets(id)'); changed = true; }
    if (!cols.has('trade_side')) { db.exec("ALTER TABLE transactions ADD COLUMN trade_side TEXT CHECK(trade_side IS NULL OR trade_side IN ('buy', 'sell'))"); changed = true; }
    if (!cols.has('units')) { db.exec('ALTER TABLE transactions ADD COLUMN units REAL'); changed = true; }
    db.exec('CREATE INDEX IF NOT EXISTS idx_transactions_asset ON transactions(asset_id)');

    // ด่านสุดท้ายระดับ DB (service ตรวจก่อนแล้ว): ผูกสินทรัพย์ต้องมีหน่วย > 0 + ทิศทาง, ไม่ผูกก็ห้ามมีหน่วย,
    // และทิศทาง/สินทรัพย์มีได้เฉพาะหมวดในกลุ่ม savings. ใช้ trigger แทน CHECK เพราะ CHECK ข้ามตารางไม่ได้และต้อง rebuild ตาราง
    const tradeBad = `
      (NEW.asset_id IS NULL AND NEW.units IS NOT NULL)
      OR (NEW.asset_id IS NOT NULL AND (NEW.units IS NULL OR NEW.units <= 0 OR NEW.trade_side IS NULL))
      OR (NEW.trade_side IS NOT NULL AND (
        SELECT cg.type FROM categories c JOIN cashflow_groups cg ON cg.id = c.cashflow_group_id WHERE c.id = NEW.category_id
      ) IS NOT 'savings')`;
    for (const op of ['INSERT', 'UPDATE']) {
      const name = `trg_transactions_trade_${op.toLowerCase()}`;
      if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'trigger' AND name = ?").get(name)) continue;
      db.exec(`
        CREATE TRIGGER ${name} BEFORE ${op} ON transactions WHEN ${tradeBad}
        BEGIN SELECT RAISE(ABORT, 'ข้อมูลซื้อขายไม่สอดคล้อง: ต้องมีสินทรัพย์ + หน่วย > 0 + ทิศทางครบ และอยู่ในกลุ่มลงทุน/ออมเท่านั้น'); END;
      `);
    }

    // view เดิมยังรวมแถวขายเป็นบวก — สร้างใหม่ให้ใช้ยอดมีเครื่องหมาย (ครั้งเดียว)
    const viewsDone = db.prepare("SELECT value FROM settings WHERE key = 'signed_savings_views'").get();
    if (changed || !viewsDone) {
      db.exec('DROP VIEW IF EXISTS v_monthly_summary; DROP VIEW IF EXISTS v_daily_burn; DROP VIEW IF EXISTS v_category_monthly;');
      recreateViews();
      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('signed_savings_views', 'true')").run();
      log.info('schema', 'เพิ่มโครงสร้างระบบลงทุน (assets, price_cache, คอลัมน์ซื้อขาย) และสร้าง view ใหม่');
    }
  } catch (e) {
    log.warn('schema', 'ไม่สามารถเตรียมโครงสร้างระบบลงทุนได้:', e);
  }
};
