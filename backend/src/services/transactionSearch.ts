import db from '../config/db';
import { log } from '../utils/logger';
import { ROW_COLUMNS, ROW_JOINS, type TransactionRow } from './transactionRows';

/** Escape LIKE wildcards so user text matches literally (pair with ESCAPE '\'). */
const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

/** Literal substring search over description and category name (the FTS5 fallback). */
function searchLike(raw: string): TransactionRow[] {
  const pattern = `%${escapeLike(raw)}%`;
  return db.prepare(`
    SELECT ${ROW_COLUMNS}
    FROM transactions t ${ROW_JOINS}
    WHERE (t.description LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\') AND t.is_deleted = 0
    ORDER BY t.date DESC
  `).all(pattern, pattern) as TransactionRow[];
}

/**
 * Search transactions using Full-Text Search (FTS5) with safe sanitization and fallback
 */
export function searchTransactions(query: string): TransactionRow[] {
  const raw = (query || '').trim();
  if (!raw) return [];
  
  // Check if FTS index is empty but transactions exist (need first-time sync)
  const ftsCount = (db.prepare("SELECT COUNT(*) as count FROM transactions_fts").get() as { count: number }).count;
  const txCount = (db.prepare("SELECT COUNT(*) as count FROM transactions WHERE is_deleted = 0").get() as { count: number }).count;
  
  if (ftsCount === 0 && txCount > 0) {
    log.info('db', 'สร้างดัชนีค้นหา (FTS5) ใหม่');
    db.exec("INSERT INTO transactions_fts(rowid, id, description) SELECT rowid, id, description FROM transactions WHERE is_deleted = 0");
  }

  // Sanitize query to avoid FTS5 syntax errors
  const sanitized = raw
    .replace(/["'*(){}[\]^:?+\-~]/g, ' ')
    .replace(/\b(AND|OR|NOT|NEAR)\b/gi, ' ')
    .trim();

  const tokens = sanitized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return searchLike(raw); // only symbols were entered

  const ftsQuery = tokens.map(t => `"${t}"*`).join(' ');

  try {
    const rows = db.prepare(`
      SELECT ${ROW_COLUMNS}
      FROM transactions_fts f
      JOIN transactions t ON f.rowid = t.rowid ${ROW_JOINS}
      WHERE transactions_fts MATCH ? AND t.is_deleted = 0
      ORDER BY rank
    `).all(ftsQuery) as TransactionRow[];

    // FTS5's tokenizer cannot split Thai (no spaces), so it only matches the start of a run of text:
    // "ไก่" never finds "ข้าวมันไก่". An empty FTS answer therefore falls through to a substring search.
    return rows.length > 0 ? rows : searchLike(raw);
  } catch (ftsErr) {
    log.warn('db', 'ค้นหา FTS5 ไม่สำเร็จ ใช้ LIKE แทน:', ftsErr);
    return searchLike(raw);
  }
}
