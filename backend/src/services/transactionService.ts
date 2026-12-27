import db from '../config/db';
import crypto from 'node:crypto';
import { ApiError } from '../middleware/ApiError';
import { log } from '../utils/logger';
import assetService from './assetService';
import { createCategorySuggester } from './categorySuggestion';
import { describeRow, ROW_COLUMNS, ROW_JOINS, type TransactionRow } from './transactionRows';
import { normalizeDate, resolveAllocationType, resolveTrade, type CategoryGroup, type TransactionInput } from './transactionRules';

interface FrequentItem {
  categoryId: string;
  categoryName: string;
  description: string;
  amount: number; // Baht
  allocation_type: 'need' | 'want' | 'savings' | null;
  count: number;
  lastDate: string;
  /** Entry order of the newest row (max rowid): higher = logged later, whatever its date */
  lastAdded: number;
}

/** Rows written per request that get their own log line; a CSV import of thousands ends with one "… อีก N รายการ" line. */
const LOG_ROWS_MAX = 10;

class TransactionService {
  getAll(startDate?: string, endDate?: string): TransactionRow[] {
    let query = `
      SELECT ${ROW_COLUMNS}
      FROM transactions t ${ROW_JOINS}
      WHERE t.is_deleted = 0
    `;
    const params: string[] = [];

    if (startDate) {
      query += ` AND t.date >= ?`;
      params.push(startDate);
    }
    if (endDate) {
      query += ` AND t.date <= ?`;
      params.push(endDate);
    }

    // created_at only has 1-second resolution (batch adds tie) — rowid keeps entry order stable
    query += ` ORDER BY t.date ASC, t.created_at ASC, t.rowid ASC`;

    return db.prepare(query).all(...params) as TransactionRow[];
  }

  /** Lookup only — never creates. (It used to insert into an arbitrary "first" group, i.e. an income group.) */
  getCategoryIdByName(name: string): string | null {
    const cat = db.prepare("SELECT id FROM categories WHERE name = ?").get(name) as { id: string } | undefined;
    return cat ? cat.id : null;
  }

  /**
   * แถวซื้อขาย (ผูกสินทรัพย์ หรือขายออก) ที่ยังไม่ถูกลบ — ใช้กันการย้าย/ลบหมวดและกลุ่มจนพอร์ตกับยอดออมเพี้ยน
   */
  countLiveTrades(by: { categoryId: string } | { groupId: string }): number {
    const [col, value] = 'categoryId' in by ? ['t.category_id', by.categoryId] : ['c.cashflow_group_id', by.groupId];
    return (db.prepare(`
      SELECT COUNT(*) AS n FROM transactions t JOIN categories c ON c.id = t.category_id
      WHERE t.is_deleted = 0 AND (t.asset_id IS NOT NULL OR t.trade_side IS NOT NULL) AND ${col} = ?
    `).get(value) as { n: number }).n;
  }

  private resolveCategoryId(tx: TransactionInput): string {
    let categoryId = tx.category_id || null;
    if (!categoryId) {
      const name = tx.category?.trim();
      if (name) {
        categoryId = this.getCategoryIdByName(name);
        if (!categoryId) throw new ApiError(400, `ไม่พบหมวดหมู่ "${name}" สร้างหมวดหมู่ก่อนบันทึกรายการ`);
      } else {
        categoryId = createCategorySuggester()(tx.description ?? '');
      }
    }
    // No silent "any category with อื่น in its name" fallback: that could be an income category.
    if (!categoryId) throw new ApiError(400, `ไม่ได้ระบุหมวดหมู่ของรายการ "${tx.description ?? ''}"`);
    return categoryId;
  }

  upsertMany(transactions: TransactionInput[]): void {
    const stmt = db.prepare(`
      INSERT INTO transactions (id, date, description, amount, category_id, allocation_type, asset_id, units, trade_side, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        date = excluded.date,
        description = excluded.description,
        amount = excluded.amount,
        category_id = excluded.category_id,
        allocation_type = excluded.allocation_type,
        asset_id = excluded.asset_id,
        units = excluded.units,
        trade_side = excluded.trade_side,
        updated_at = CURRENT_TIMESTAMP,
        is_deleted = 0
    `);
    // Prepared once per batch; a CSV import repeats a few categories over thousands of rows, so groups are memoised too.
    const groupStmt = db.prepare(`
      SELECT cg.type, cg.allocation_type, c.name AS category_name
      FROM cashflow_groups cg
      JOIN categories c ON c.cashflow_group_id = cg.id
      WHERE c.id = ?
    `);
    const assetStmt = db.prepare('SELECT 1 FROM assets WHERE id = ?');
    const groups = new Map<string, CategoryGroup | undefined>();
    const groupOf = (categoryId: string) => {
      if (!groups.has(categoryId)) groups.set(categoryId, groupStmt.get(categoryId) as CategoryGroup | undefined);
      return groups.get(categoryId);
    };
    const assetExists = (id: string) => assetStmt.get(id) !== undefined;

    const wasTrade = db.prepare('SELECT 1 FROM transactions WHERE id = ? AND asset_id IS NOT NULL');
    let touchesTrades = false;
    const lines: string[] = [];
    const transactionAction = db.transaction((txs: TransactionInput[]) => {
      for (const tx of txs) {
        const date = normalizeDate(tx.date);
        const categoryId = this.resolveCategoryId(tx);
        const group = groupOf(categoryId);
        const allocationType = resolveAllocationType(group, tx.allocation_type);
        const trade = resolveTrade(tx, group, assetExists);

        if (trade.assetId || (tx.id && wasTrade.get(tx.id))) touchesTrades = true;
        stmt.run(
          tx.id || crypto.randomUUID(),
          date,
          tx.description || '',
          trade.amountSatang,
          categoryId,
          allocationType,
          trade.assetId,
          trade.units,
          trade.side
        );
        if (lines.length < LOG_ROWS_MAX) {
          lines.push(describeRow({
            date, description: tx.description || '', amount: trade.amountSatang, category: group?.category_name,
            allocation_type: allocationType, units: trade.units, trade_side: trade.side,
          }));
        }
      }
    });

    transactionAction(transactions);
    // Logged only after the batch committed, so a rejected batch prints nothing but its API error line.
    for (const line of lines) log.info('db', `บันทึก ${line}`);
    if (transactions.length > lines.length) log.info('db', `บันทึก … อีก ${transactions.length - lines.length} รายการ (รวม ${transactions.length})`);
    if (touchesTrades) this.refreshPortfolioSnapshot();
  }

  /**
   * Today's recorded portfolio value must follow today's trades, or the chart keeps a value without them for that day.
   * The write has already committed, so a failure here must not turn into a failed save.
   */
  private refreshPortfolioSnapshot(): void {
    try {
      assetService.recordSnapshot();
    } catch (e) {
      log.warn('price', 'บันทึกรายการแล้ว แต่จดมูลค่าพอร์ตวันนี้ไม่สำเร็จ:', e);
    }
  }

  delete(id: string) {
    const row = db.prepare(`
      SELECT t.date, t.description, t.amount, t.allocation_type, t.units, t.trade_side, t.asset_id, c.name AS category
      FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.id = ? AND t.is_deleted = 0
    `).get(id) as (Parameters<typeof describeRow>[0] & { asset_id: string | null }) | undefined;
    const result = db.prepare('UPDATE transactions SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(id);
    if (row) log.info('db', `ลบ ${describeRow(row)}`);
    if (row?.asset_id) this.refreshPortfolioSnapshot();
    return result;
  }

  deleteByMonth(isoMonth: string) {
    const [yearStr, monthStr] = isoMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const startDate = `${yearStr}-${monthStr.padStart(2, '0')}-01`;
    const endDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;

    const hadTrades = db.prepare('SELECT 1 FROM transactions WHERE date >= ? AND date < ? AND is_deleted = 0 AND asset_id IS NOT NULL LIMIT 1')
      .get(startDate, endDate) !== undefined;
    const result = db.prepare('UPDATE transactions SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE date >= ? AND date < ? AND is_deleted = 0')
      .run(startDate, endDate);

    // One line (architecture rule 28); the rows can be undone from the frontend's snapshot.
    log.info('db', `ลบทั้งเดือน ${isoMonth}: ${result.changes} รายการ`);
    if (hadTrades) this.refreshPortfolioSnapshot();
    return result;
  }

  deleteAll() {
    return db.transaction(() => {
      const txCount = (db.prepare('SELECT COUNT(*) as c FROM transactions WHERE is_deleted = 0').get() as { c: number }).c;
      const calCount = (db.prepare('SELECT COUNT(*) as c FROM calendar_days').get() as { c: number }).c;
      const txResult = db.prepare('UPDATE transactions SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE is_deleted = 0').run();
      const calResult = db.prepare('DELETE FROM calendar_days').run();
      // ประวัติมูลค่าพอร์ตคำนวณจาก ledger ที่เพิ่งถูกล้าง — เก็บไว้กราฟจะโชว์เส้นของข้อมูลที่ไม่มีแล้ว (นิยามสินทรัพย์ยังอยู่)
      db.prepare('DELETE FROM portfolio_snapshots').run();
      log.info('db', `ล้างข้อมูลทั้งหมด: ธุรกรรม ${txResult.changes}/${txCount} รายการ · ปฏิทิน ${calResult.changes}/${calCount} วัน · ประวัติพอร์ต`);
    })();
  }

  count(): number {
    return (db.prepare('SELECT COUNT(*) AS c FROM transactions WHERE is_deleted = 0').get() as { c: number }).c;
  }

  /**
   * Returns a distinct list of YYYY-MM where transactions exist
   */
  getAvailablePeriods(): string[] {
    const rows = db.prepare(`
      SELECT DISTINCT strftime('%Y-%m', date) as period 
      FROM transactions 
      WHERE is_deleted = 0 
      ORDER BY period DESC
    `).all() as Array<{ period: string }>;
    return rows.map(r => r.period);
  }

  /**
   * Returns aggregated frequent transactions for all-time suggestions.
   */
  getFrequentItems(): FrequentItem[] {
    const rows = db.prepare(`
      SELECT 
        t.category_id, 
        c.name as category_name,
        t.description, 
        t.amount, 
        t.allocation_type,
        COUNT(*) as count,
        MAX(t.date) as last_date,
        MAX(t.rowid) as last_added
      FROM transactions t
      JOIN categories c ON t.category_id = c.id
      WHERE t.is_deleted = 0 AND (t.trade_side IS NULL OR t.trade_side = 'buy')
      GROUP BY t.category_id, t.description, t.amount, t.allocation_type
      ORDER BY count DESC, last_date DESC
    `).all() as Array<{
      category_id: string;
      category_name: string;
      description: string | null;
      amount: number;
      allocation_type: 'need' | 'want' | 'savings' | null;
      count: number;
      last_date: string;
      last_added: number;
    }>;
    
    return rows.map(row => ({
      categoryId: row.category_id,
      categoryName: row.category_name,
      description: row.description || '',
      amount: row.amount / 100, // Convert Satang to Baht
      allocation_type: row.allocation_type,
      count: row.count,
      lastDate: row.last_date,
      lastAdded: row.last_added
    }));
  }
}

export default new TransactionService();
