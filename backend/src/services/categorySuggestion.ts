import db from '../config/db';

/** SQLite's LOWER and LIKE fold A–Z only; do the same so both sides compare alike. */
const lower = (s: string) => s.replace(/[A-Z]+/g, m => m.toLowerCase());

/**
 * Suggest a category from the user's own history: the oldest row with exactly this description, else the newest
 * row whose description contains its first word. Read-only: it never creates a category.
 * The history is read once here, so one suggester answers a whole import without a table scan per name.
 */
export function createCategorySuggester(): (description: string) => string | null {
  const rows = db.prepare(`
    SELECT LOWER(description) AS text, category_id AS categoryId FROM transactions
    WHERE is_deleted = 0 AND description IS NOT NULL
    ORDER BY rowid
  `).all() as { text: string; categoryId: string }[];
  const exact = new Map<string, string>();
  for (const r of rows) if (!exact.has(r.text)) exact.set(r.text, r.categoryId);

  // Newest first, each text once: only the first hit counts
  const newest = db.prepare(`
    SELECT LOWER(description) AS text, category_id AS categoryId FROM transactions
    WHERE is_deleted = 0 AND description IS NOT NULL
    ORDER BY created_at DESC, rowid
  `).all() as { text: string; categoryId: string }[];
  const recent = new Map<string, string>();
  for (const r of newest) if (!recent.has(r.text)) recent.set(r.text, r.categoryId);

  const byWord = new Map<string, string | null>();
  const fromFirstWord = (word: string): string | null => {
    for (const [text, categoryId] of recent) if (text.includes(word)) return categoryId;
    return null;
  };

  return (description) => {
    if (!description) return null;
    const text = lower(description);
    const same = exact.get(text);
    if (same) return same;
    const word = text.split(' ')[0];
    if (!byWord.has(word)) byWord.set(word, fromFirstWord(word));
    return byWord.get(word) ?? null;
  };
}
