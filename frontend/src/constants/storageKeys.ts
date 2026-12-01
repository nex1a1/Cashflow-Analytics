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
  PERIOD_MODE: 'shark_period_mode',
  /** นับวัน: 'widget' (สี่เหลี่ยมจัตุรัส, ค่าเริ่มต้น) | 'table' */
  COUNTDOWN_LAYOUT: 'shark_countdown_layout',
  RANGE_ORDER: 'shark_range_order', // ตารางหลายเดือน: 'newest' (ล่าสุดบน) | 'oldest' (ล่าสุดล่าง)
} as const;
