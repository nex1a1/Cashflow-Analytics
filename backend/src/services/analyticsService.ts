import db from '../config/db';

interface SummaryResponse {
  income: number;
  expense: number;
  savings: number;
}

interface MonthlyAggregationItem {
  month: string;
  income: number;
  expense: number;
  savings: number;
  groups: Record<string, number>;
}

/** Months from startDate's to endDate's, both included; an open end is left out. */
function monthRange(startDate?: string, endDate?: string): { where: string; params: string[] } {
  const parts: string[] = [];
  const params: string[] = [];
  if (startDate) { parts.push('month >= ?'); params.push(startDate.substring(0, 7)); }
  if (endDate) { parts.push('month <= ?'); params.push(endDate.substring(0, 7)); }
  return { where: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

class AnalyticsService {
  /**
   * Get total income, expense, and savings for a period.
   * Utilizes v_monthly_summary view.
   */
  getSummary(startDate?: string, endDate?: string): SummaryResponse {
    const { where, params } = monthRange(startDate, endDate);
    const query = `
      SELECT 
        SUM(income_satang) as income,
        SUM(expense_satang) as expense,
        SUM(savings_satang) as savings
      FROM v_monthly_summary
      ${where}
    `;

    const row = db.prepare(query).get(...params) as { income: number | null; expense: number | null; savings: number | null } | undefined;
    
    if (!row) {
      return { income: 0, expense: 0, savings: 0 };
    }
    
    return {
      income: (row.income || 0) / 100,
      expense: (row.expense || 0) / 100,
      savings: (row.savings || 0) / 100
    };
  }

  private fetchMonthlyTotals(startDate?: string, endDate?: string) {
    const { where, params } = monthRange(startDate, endDate);
    const query = `
      SELECT 
        month, income_satang as income, expense_satang as expense, savings_satang as savings
      FROM v_monthly_summary
      ${where}
      ORDER BY month ASC
    `;

    return db.prepare(query).all(...params) as Array<{
      month: string;
      income: number | null;
      expense: number | null;
      savings: number | null;
    }>;
  }

  private fetchMonthlyGroupTotals(startDate?: string, endDate?: string) {
    const { where, params } = monthRange(startDate, endDate);
    const query = `
      SELECT 
        month, group_id, SUM(amount_satang) as amount
      FROM v_category_monthly
      ${where}
      GROUP BY month, group_id
    `;

    return db.prepare(query).all(...params) as Array<{
      month: string;
      group_id: string;
      amount: number;
    }>;
  }

  /**
   * Get monthly aggregated data including group breakdown.
   * Utilizes v_monthly_summary and v_category_monthly.
   */
  getMonthlyAggregation(startDate?: string, endDate?: string): MonthlyAggregationItem[] {
    const rows = this.fetchMonthlyTotals(startDate, endDate);
    const groupRows = this.fetchMonthlyGroupTotals(startDate, endDate);

    return rows.map(row => {
      const groups: Record<string, number> = {};
      groupRows.filter(g => g.month === row.month).forEach(g => {
        groups[g.group_id] = g.amount / 100;
      });
      
      return {
        month: row.month,
        income: (row.income || 0) / 100,
        expense: (row.expense || 0) / 100,
        savings: (row.savings || 0) / 100,
        groups: groups
      };
    });
  }
}

export default new AnalyticsService();
