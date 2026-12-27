import crypto from 'node:crypto';
import db from '../config/db';
import { log } from '../utils/logger';

const DAY_TYPES = [
  { name: 'workday', label: 'ทำงาน', color: '#3B82F6' },
  { name: 'holiday', label: 'วันหยุด', color: '#EF4444' },
  { name: 'sick_leave', label: 'ลาป่วย', color: '#F59E0B' },
  { name: 'personal_leave', label: 'ลากิจ', color: '#D97706' },
  { name: 'sick_half', label: 'ลาป่วยครึ่งวัน', color: '#FBBF24' },
  { name: 'personal_half', label: 'ลากิจครึ่งวัน', color: '#F59E0B' },
  { name: 'ot', label: 'ทำ OT', color: '#10B981' },
  { name: 'vacation', label: 'ลาพักร้อน', color: '#8B5CF6' },
  { name: 'vacation_half', label: 'ลาพักร้อนครึ่งวัน', color: '#A78BFA' },
  { name: 'company_act', label: 'กิจกรรม บ.', color: '#6366F1' },
];

/** `icon` is a key of the frontend's CATEGORY_ICON_MAP. */
const GROUPS = [
  { name: 'รายได้หลัก', type: 'income', allocation: null, color: '#10B981', icon: 'wallet', categories: [] },
  { name: 'รายจ่ายคงที่', type: 'expense', allocation: 'want', color: '#6366F1', icon: 'home', categories: [] },
  { name: 'รายจ่ายผันแปร', type: 'expense', allocation: 'want', color: '#F59E0B', icon: 'shopping-cart', categories: [] },
  {
    name: 'บริการรายเดือน', type: 'expense', allocation: 'want', color: '#8B5CF6', icon: 'repeat',
    categories: [
      { name: 'ซอฟต์แวร์ & AI', color: '#3B82F6', icon: 'bot' },
      { name: 'สมาชิกช้อปปิ้ง & ส่งอาหาร', color: '#EC4899', icon: 'shopping-bag' },
      { name: 'ความบันเทิง & สตรีมมิ่ง', color: '#EF4444', icon: 'clapperboard' },
    ],
  },
];

/** First start of a new database: the day types, groups and categories to begin with. */
export const seedDefaults = db.transaction((): void => {
  const hasDayType = db.prepare('SELECT 1 FROM day_types WHERE label = ?');
  const addDayType = db.prepare('INSERT INTO day_types (id, name, label, color, order_index) VALUES (?, ?, ?, ?, ?)');
  DAY_TYPES.forEach((dt, i) => {
    if (!hasDayType.get(dt.label)) addDayType.run(crypto.randomUUID(), dt.name, dt.label, dt.color, i + 1);
  });

  if (db.prepare('SELECT 1 FROM cashflow_groups LIMIT 1').get()) return;
  const addGroup = db.prepare('INSERT INTO cashflow_groups (id, name, type, allocation_type, order_index, color, icon) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const addCategory = db.prepare('INSERT INTO categories (id, name, icon, color, order_index, cashflow_group_id) VALUES (?, ?, ?, ?, ?, ?)');
  GROUPS.forEach((g, i) => {
    const groupId = crypto.randomUUID();
    addGroup.run(groupId, g.name, g.type, g.allocation, i + 1, g.color, g.icon);
    g.categories.forEach((c, j) => addCategory.run(crypto.randomUUID(), c.name, c.icon, c.color, j + 1, groupId));
  });
  log.info('schema', 'เพิ่มประเภทวัน กลุ่ม และหมวดหมู่เริ่มต้นเรียบร้อย');
});
