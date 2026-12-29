export const STORAGE_KEYS = {
  ACTIVE_TAB: 'activeTab',
  INSIGHTS_MODE: 'shark_insights_mode', // legacy, read once for migration
  CALENDAR_LEGEND_SORT: 'shark_calendar_legend_sort',
  /** JSON list of the Calendar legend sections folded shut (income / need / want / savings) */
  CALENDAR_LEGEND_COLLAPSED: 'shark_calendar_legend_collapsed',
  /** Calendar legend: '1' = NEED and WANT in one รายจ่าย list (SAVE stays apart), otherwise split */
  CALENDAR_LEGEND_COMBINED: 'shark_calendar_legend_combined',
  /** multi-month Calendar: colour the days by spend ('spend') or by day type ('type') */
  CALENDAR_PAINT: 'shark_calendar_paint',
  /** multi-month Calendar, 4+ months: 'strip' = the GitHub-style strip, otherwise cards / month rows */
  CALENDAR_LAYOUT: 'shark_calendar_layout',
  /** day modal: order of the day's rows, 'category' or 'amount' */
  DAY_SORT: 'shark_day_sort',
  /** Ledger: 'list' or 'horizontal' */
  LEDGER_VIEW: 'shark_ledger_view',
  /** Ledger list order, "<date|category|amount>:<asc|desc>" */
  LEDGER_SORT: 'shark_ledger_sort',
  /** นับวัน: how many months the timeline shows */
  COUNTDOWN_MONTHS: 'shark_countdown_months',
  PERIOD_MODE: 'shark_period_mode',
  /** พอร์ต: '1' = ซ่อนสินทรัพย์ที่ไม่ได้ถืออยู่ในตาราง */
  PORTFOLIO_HIDE_INACTIVE: 'shark_portfolio_hide_inactive',
  RANGE_ORDER: 'shark_range_order', // ตารางหลายเดือน: 'newest' (ล่าสุดบน) | 'oldest' (ล่าสุดล่าง)
} as const;
