import { lazy, memo, Suspense, useCallback, useMemo, useState } from 'react';
import { Wallet, Home, ShoppingBag, Landmark, Mail, BarChart3, CalendarDays, ListTree, Receipt, ChevronDown, Info } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAppFilter } from '@/context/AppFilterContext';
import { useAppUI } from '@/context/AppUIContext';
import useBudgets from '@/hooks/useBudgets';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { readable, tc, type ThemeToken } from '@/constants/theme';
import { formatBaht, formatThaiDayMonth as day, THAI_MONTHS_SHORT } from '@/utils/formatters';
import { CYCLE_PREFIX, isCyclePeriod, isSingleUnitPeriod, stripCycle, toCycleKey } from '@/utils/payCycle';
import useToday from '@/hooks/useToday';
import { findRentGroupId, fixedRuleAt, fourSplit, goalOr, groupIdOf, isReviewTime, lineTotals, periodResult, planLines, reflectionHints, spendingPool, splitSmallLines, summarizeKakeibo, unitRange, unitTrend, type FixedRule, type PlanLine } from '@/utils/kakeibo';
import { AVG_UNITS, computeEnvelopes, type BudgetLevel, type EnvelopeRow } from '@/utils/budgetEnvelope';
import { BUDGET_RULES } from '@/constants/budgetRules';
import useJsonSetting from '@/hooks/useJsonSetting';
import { useMenu } from '@/hooks/useMenu';
import FieldError from '@/components/shared/FieldError';
import FixedCostPicker, { FIXED_SETTING_KEY, parseFixedChoice, type FixedChoice } from './FixedCostPicker';
import type { Category } from '@/types';
import MonthReflection, { parseReflections, previousPeriod } from './MonthReflection';
import DraftField from './DraftField';
import FourPanel from './FourPanel';
import PlanStrip from './PlanStrip';
import { FOUR_SETTING_KEY, parseFourChoice, parsePlans, PLANS_SETTING_KEY, type FourChoice, type MonthPlan } from './plans';
import useFieldDrafts from './useFieldDrafts';
import KakeiboHeader from './KakeiboHeader';
import Panel, { stripes, toggleCls } from './Panel';
import { IncomeSplitBar, leftTone, pctLeft, pctText, SPLIT } from './split';
import RangeOverview from './RangeOverview';
import SpendingCalendar from './SpendingCalendar';

const DayDetailModal = lazy(() => import('@/components/modals/DayDetailModal/index'));

const baht = (satang: number) => formatBaht(satang / 100);
const DAY_MS = 86_400_000;
const daysIn = (w: { start: string; end: string }) => (Date.parse(w.end) - Date.parse(w.start)) / DAY_MS + 1;

// งบซอง: ในงบ = เทา (สีกลุ่มอาจเป็นส้ม/แดงอยู่แล้ว จะปนกับสีเตือน), เกิน = ส้ม, เกิน 20% = แดง (เกินสิบกว่าบาทไม่ควรดูเป็นสัญญาณอันตราย)
const LEVEL_TOKEN: Record<BudgetLevel, ThemeToken> = { ok: 'ink-body', warn: 'warn', over: 'danger' };
const LEVEL_TEXT: Record<BudgetLevel, string> = { ok: 'text-ink-body', warn: 'text-warn', over: 'text-danger' };
const overPct = (ratio: number) => Math.max(1, Math.round((ratio - 1) * 100));

/** แถวที่กดแล้วเปิดฐานข้อมูลบัญชีพร้อมตัวกรอง */
const OPEN_ROW = 'w-full text-left hover:bg-surface-elevated';
const COLS = 'grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center px-4';

/** แถวที่ต่ำกว่านี้ (satang) ยุบรวมเป็น "อื่นๆ" ในตารางที่ยาว */
const SMALL_LINE = 20_000;

/** ตารางหมวด: ชื่อ · ยอดของช่วงนี้ (ชื่อแผงบอกอยู่แล้วว่าคืออะไร จึงไม่มีแถวหัวตาราง) */
function PlanTable({ lines, catById, showPlan, onOpen, pending = 'รอจ่าย', empty = 'ยังไม่มีรายการ', collapseSmall = false }: {
  lines: PlanLine[]; catById: Map<string, Category>; /** เปิดรายการของแถวนี้ในฐานข้อมูลบัญชี */ onOpen: (line: PlanLine) => void; /** แสดงส่วนที่ลงล่วงหน้าในแถว */ showPlan: boolean;
  /** ป้ายแถวที่ทั้งแถวยังไม่ถึงวันที่ (รายรับ = "รอเข้า") */ pending?: string; empty?: string;
  /** ยุบแถวเล็ก (< SMALL_LINE) เป็นแถว "อื่นๆ" กดขยายได้ */ collapseSmall?: boolean;
}) {
  const [expanded, setExpanded] = useState(true); // กางไว้ก่อน: ยุบเมื่อผู้ใช้อยากเห็นแค่ตัวใหญ่
  if (lines.length === 0) return <p className="px-4 py-3 text-[11px] text-ink-muted">{empty}</p>;
  const { main, small } = collapseSmall ? splitSmallLines(lines, SMALL_LINE) : { main: lines, small: [] };
  const shown = expanded ? lines : main;
  return (
    <ul className="divide-y divide-line">
      {shown.map((l) => {
        const cat = catById.get(l.key.slice(l.key.indexOf(':') + 1).split('|')[0]);
        return (
          <li key={l.key}>
            <button onClick={() => onOpen(l)} disabled={!l.name} title={l.name ? `${l.name} · ดูรายการในบัญชี` : undefined} className={`${COLS} ${OPEN_ROW} py-1.5 text-[13px] disabled:cursor-default`}>
            <span className="flex items-center gap-2 min-w-0 text-ink-display">
              <CategoryGlyph icon={cat?.icon} color={readable(cat?.color ?? tc('ink-body'))} size={13} className="shrink-0" />
              <span className={`min-w-0 truncate ${l.detail ? 'text-ink-body' : ''}`}>{l.name || 'ไม่ระบุหมวด'}</span>
              {l.detail && (
                <span
                  title="เฉพาะรายการนี้ในหมวด"
                  className="shrink-0 max-w-36 truncate px-1.5 py-px rounded-pill border tint-border text-[11px] font-bold"
                  style={{
                    color: readable(cat?.color ?? tc('ink-body')),
                    backgroundColor: `color-mix(in srgb, ${cat?.color ?? tc('ink-body')} 8%, transparent)`,
                    ['--tint-border-color' as string]: `color-mix(in srgb, ${cat?.color ?? tc('ink-body')} 25%, transparent)`,
                  }}
                >{l.detail}</span>
              )}
            </span>
            <span className="flex items-baseline justify-end gap-2 text-right">
              {showPlan && !!l.planned && (l.planned === l.actual && l.plannedDate
                // ทั้งแถวยังไม่ถึงวันที่: บอกวันแทนการพิมพ์ยอดเดิมซ้ำ
                ? <span data-pending title="ลงล่วงหน้า ยังไม่ถึงวันที่" className="px-1.5 py-px rounded-pill border border-line text-[11px] text-ink-body">{pending} · {day(l.plannedDate)}</span>
                : <span title="ลงล่วงหน้า ยังไม่ถึงวันที่" className="text-[11px] text-ink-muted">แผน {baht(l.planned)}</span>)}
              <span className="font-mono tabular-nums text-ink-display">{baht(l.actual)}</span>
            </span>
            </button>
          </li>
        );
      })}
      {small.length > 0 && (
        <li>
          <button
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className={`${COLS} w-full py-1.5 text-[13px] text-left hover:bg-surface-elevated`}
          >
            <span className="flex items-center gap-2 min-w-0 text-ink-body">
              <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
              {expanded ? 'ย่อรายการเล็ก' : `อื่นๆ ${small.length} รายการ (ต่ำกว่า ${baht(SMALL_LINE)})`}
            </span>
            {!expanded && <span className="font-mono tabular-nums text-ink-display">{baht(sum(small))}</span>}
          </button>
        </li>
      )}
    </ul>
  );
}

const sum = (lines: PlanLine[]) => lines.reduce((n, l) => n + l.actual, 0);

/** ท้ายแผง: ส่วนของยอดรวมที่เป็นรายการลงล่วงหน้า (ยอดรวมเองยังนับทั้งหมด) */
function PlanNote({ lines, show }: { lines: PlanLine[]; show: boolean }) {
  const planned = lines.reduce((n, l) => n + (l.planned ?? 0), 0);
  return show && planned !== 0 ? <span title="ลงล่วงหน้า ยังไม่ถึงวันที่" className="ml-2 text-[11px] font-normal text-ink-body">ในนี้แผน {baht(planned)}</span> : null;
}

/** โครงหน้าตอนเปิดแอปครั้งแรก (ธุรกรรมยังไม่มา) — ไม่งั้นเห็นตาราง ฿0 แล้วตัวเลขกระโดดเข้ามา */
function KakeiboSkeleton() {
  const block = 'bg-surface-elevated animate-pulse';
  const panel = (rows: number) => (
    <div className="flex flex-col border border-line bg-surface">
      <div className="px-4 py-2 border-b border-line"><div className={`h-3 w-24 ${block}`} /></div>
      <div className="flex flex-col gap-2 px-4 py-3">
        {Array.from({ length: rows }, (_, i) => <div key={i} className={`h-4 w-full ${block}`} />)}
      </div>
    </div>
  );
  return (
    <div role="status" aria-busy="true" aria-label="กำลังโหลด Kakeibo" className="flex flex-col gap-4 pb-10">
      <div className="grid grid-cols-[1.8fr_1fr_1fr_1fr] gap-px bg-line border border-line">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2 px-4 py-3 bg-surface">
            <div className={`h-3 w-24 ${block}`} /><div className={`h-6 w-32 ${block}`} /><div className={`h-3 w-20 ${block}`} />
          </div>
        ))}
      </div>
      <div className="flex gap-4 px-4 py-3 border border-line bg-surface"><div className={`h-9 w-72 ${block}`} /><div className={`h-9 flex-1 ${block}`} /></div>
      <div className="grid grid-cols-3 gap-4 items-start">
        <div className="flex flex-col gap-4">{panel(3)}{panel(8)}{panel(4)}</div>
        <div className="flex flex-col gap-4">{panel(5)}{panel(2)}{panel(6)}</div>
        <div className="flex flex-col gap-4">{panel(2)}{panel(4)}{panel(5)}{panel(1)}</div>
      </div>
    </div>
  );
}

/** Kakeibo (家計簿) — budget planner ของเดือน/รอบเดียว สร้างจากหมวดและรายการที่มีอยู่ ; ที่ให้กรอกคือแผนต้นเดือน โน้ตรายสัปดาห์ และการทบทวน */
const KakeiboView = memo(function KakeiboView({ isLoading = false }: { isLoading?: boolean }) {
  const { transactions, categories, cashflowGroups, dayTypes, dayTypeConfig, dayNotes, frequentItems, handleSaveTransaction, handleDeleteTransaction, handleDayTypeChange, handleDayNoteChange } = useAppData();
  const { filterPeriod, setFilterPeriod, getFilterLabel, clearFilters, setAdvancedFilterCategory, setAdvancedFilterGroup, setAllocationFilter, setSearchQuery } = useAppFilter();
  const { setActiveTab } = useAppUI();
  const { budgets, ready: budgetsReady } = useBudgets();
  // ค่าใช้จ่ายคงที่ = กลุ่มที่พัก (หาจากชื่อกลุ่ม)
  const fixedGroups = useMemo(() => {
    const rentGroupId = findRentGroupId(cashflowGroups);
    return cashflowGroups.filter((g) => g.id === rentGroupId);
  }, [cashflowGroups]);
  const autoCategoryIds = useMemo(() => {
    const ids = new Set(fixedGroups.map((g) => g.id));
    return new Set(categories.filter((c) => ids.has(groupIdOf(c))).map((c) => c.id));
  }, [fixedGroups, categories]);
  // + ที่ผู้ใช้เลือกเอง (ทั้งหมวด หรือเฉพาะรายการ เช่น ค่าไฟบ้านที่แพร่ ในหมวดครอบครัว)
  const [fixedChoice, updateFixedChoice, fixedReady] = useJsonSetting(FIXED_SETTING_KEY, parseFixedChoice);
  const fixedRule = useMemo<FixedRule>(() => ({
    categoryIds: new Set([...autoCategoryIds, ...fixedChoice.categories]),
    itemKeys: new Set(fixedChoice.items),
    until: new Map(Object.entries(fixedChoice.until)),
  }), [autoCategoryIds, fixedChoice]);
  const [reflections, updateReflections, reflectionsReady] = useJsonSetting('month_reflections', parseReflections);
  const [plans, updatePlans, plansReady] = useJsonSetting(PLANS_SETTING_KEY, parsePlans);
  const [four, updateFour, fourReady] = useJsonSetting(FOUR_SETTING_KEY, parseFourChoice);
  const planFields = useFieldDrafts();
  const [fourError, setFourError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const fixedMenu = useMenu();
  const [fixedError, setFixedError] = useState<string | null>(null);
  const saveFixed = useCallback(async (update: (current: FixedChoice) => FixedChoice) => {
    setFixedError((await updateFixedChoice(update)) ? null : 'บันทึกไม่สำเร็จ ลองอีกครั้ง');
  }, [updateFixedChoice]);
  const today = useToday();
  // s = ทั้งเดือน/รอบรวมรายการที่ลงล่วงหน้า (แผน), actual = เฉพาะที่เกิดขึ้นแล้วถึงวันนี้
  const s = useMemo(() => summarizeKakeibo(transactions, filterPeriod, fixedRule), [transactions, filterPeriod, fixedRule]);
  const actual = useMemo(() => isSingleUnitPeriod(filterPeriod) ? summarizeKakeibo(transactions.filter((t) => t.date <= today), filterPeriod, fixedRule) : null, [transactions, filterPeriod, fixedRule, today]);
  const plan = useMemo(() => planLines(transactions, filterPeriod, fixedRule, today), [transactions, filterPeriod, fixedRule, today]);
  // เดือน/รอบก่อนทั้งช่วง — AppData โหลดย้อนหลังไว้ 3 ช่วงอยู่แล้ว (getPeriodDateRange → fetchStartDate)
  const prevTotals = useMemo(() => s ? lineTotals(planLines(transactions, previousPeriod(filterPeriod), fixedRuleAt(fixedRule, s.end))) : null, [transactions, filterPeriod, fixedRule, s]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const fourTotals = useMemo(() => s && fourSplit(transactions, s, four), [transactions, s, four]);
  const expenseCategories = useMemo(() => {
    const ids = new Set(cashflowGroups.filter((g) => g.type === 'expense').map((g) => g.id));
    return categories.filter((c) => { const g = groupIdOf(c); return g ? ids.has(g) : c.type === 'expense'; });
  }, [categories, cashflowGroups]);
  const [breakdown, setBreakdown] = useState(false);
  const [legend, setLegend] = useState(false);
  // ช่วงนี้ + ย้อนหลังเท่าที่ AppData โหลดไว้ (AVG_UNITS ช่วง)
  const trend = useMemo(() => unitTrend(transactions, filterPeriod, AVG_UNITS + 1), [transactions, filterPeriod]);

  // งบซอง = งบกลุ่มที่ตั้งไว้ใน ตั้งค่าระบบ → งบประมาณ; สีมาจากยอดใช้จริงเท่านั้น รายการล่วงหน้าเป็นแผน
  const envelopes = useMemo(() => {
    if (!s) return [];
    const rows: EnvelopeRow[] = [];
    for (const t of transactions) {
      if (t.group_type !== 'expense' || !t.category_id) continue;
      rows.push({ date: t.date, satang: Math.round(t.amount * 100), groupId: groupIdOf(catById.get(t.category_id)), need: t.allocation_type === 'need' });
    }
    const byGroup = new Map(computeEnvelopes(rows, budgets, filterPeriod, today).map((e) => [e.groupId, e]));
    return [...cashflowGroups].sort((a, b) => a.order_index - b.order_index)
      .flatMap((g) => { const env = byGroup.get(g.id); return env && budgets[g.id] > 0 ? [{ group: g, env }] : []; });
  }, [s, transactions, catById, cashflowGroups, budgets, filterPeriod, today]);
  const unit = isCyclePeriod(filterPeriod) ? 'รอบ' : 'เดือน';
  // เทียบกับช่วงก่อนทั้งช่วงได้ตั้งแต่สัปดาห์สุดท้าย — ต้นเดือนทุกหมวด "ลดลง" แค่เพราะยังไม่ได้ใช้ (แถวยังโชว์ส่วนต่างตลอด tooltip บอกยอดช่วงก่อน)
  const late = !!s && today >= s.weeks[s.weeks.length - 1].start;
  const hints = useMemo(() => !plan ? [] : reflectionHints(plan, late ? prevTotals : null, envelopes
    .filter(({ env }) => env.spent > env.budget)
    .map(({ group, env }) => ({ name: group.name, over: env.spent - env.budget, pct: overPct(env.spent / env.budget) })), unit),
  [plan, prevTotals, late, envelopes, unit]);

  // ตอนบูต: รอธุรกรรม + Fix Cost + งบซองให้ครบก่อนวาด ไม่งั้นแถวที่เลือกเป็น Fix Cost เด้งย้ายตาราง และแผงงบผุดทีหลัง
  // เปลี่ยนช่วงเวลาให้ค้างตัวเลขเดิมไว้ ไม่สลับเป็นโครงแล้วกลับ
  if ((isLoading && transactions.length === 0) || !fixedReady || !budgetsReady || !reflectionsReady || !plansReady || !fourReady) return <KakeiboSkeleton />;

  /** ฐานข้อมูลบัญชีของช่วงเดียวกัน กรองเหลือแถวที่รวมเป็นตัวเลขที่กด */
  const openLedger = (setFilters: () => void) => { clearFilters(); setFilters(); setActiveTab('ledger'); };
  const openLine = (allocation?: 'need' | 'want') => (l: PlanLine) => openLedger(() => {
    setAdvancedFilterCategory([l.name]);
    if (allocation) setAllocationFilter(allocation);
    if (l.detail) setSearchQuery(l.detail);
  });
  const calendar = <SpendingCalendar rows={transactions} period={filterPeriod} dayTypes={dayTypes} dayTypeConfig={dayTypeConfig} categories={categories} onSelectDate={setSelectedDate} />;
  const dayModal = selectedDate && (
    <Suspense fallback={null}>
      <DayDetailModal
        dateStr={selectedDate}
        transactions={transactions}
        categories={categories}
        cashflowGroups={cashflowGroups}
        onClose={() => setSelectedDate(null)}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
        dayTypes={dayTypes}
        dayTypeConfig={dayTypeConfig}
        frequentItems={frequentItems}
        onDateChange={setSelectedDate}
        handleDayTypeChange={handleDayTypeChange}
        dayNotes={dayNotes}
        handleDayNoteChange={handleDayNoteChange}
      />
    </Suspense>
  );

  if (!s || !actual || !plan) {
    // หลายเดือน/รอบ: สรุปทีละเดือน กดแถวเพื่อเปิดเดือนนั้นแบบเต็ม
    const current = isCyclePeriod(filterPeriod) ? CYCLE_PREFIX + toCycleKey(today) : today.slice(0, 7);
    return <>
      <RangeOverview rows={transactions} period={filterPeriod} categories={categories} groups={cashflowGroups} getFilterLabel={getFilterLabel} onOpenUnit={setFilterPeriod} current={current} ownGoalOf={(p) => plans[p]?.goal}>
        {calendar}
      </RangeOverview>
      {dayModal}
    </>;
  }

  const showPlan = today >= s.start; // ช่วงที่ยังไม่เริ่มเป็นแผนทั้งช่วง ไม่ต้องติดป้ายทุกแถว
  const totalDays = s.weeks.reduce((n, w) => n + daysIn(w), 0);
  // งบใช้จ่ายต่อสัปดาห์ = (รายรับ − ค่าใช้จ่ายคงที่ − เป้าเงินเหลือ) เฉลี่ยตามจำนวนวันของสัปดาห์นั้น (สัปดาห์สุดท้ายมักสั้นกว่า)
  const monthPlan: MonthPlan = plans[filterPeriod] ?? {};
  const savePlan = (patch: (current: MonthPlan) => MonthPlan) => updatePlans((all) => ({ ...all, [filterPeriod]: patch(all[filterPeriod] ?? {}) }));
  const saveFour = async (update: (current: FourChoice) => FourChoice) => setFourError((await updateFour(update)) ? null : 'บันทึกไม่สำเร็จ ลองอีกครั้ง');
  const pool = spendingPool(s, actual, monthPlan.goal);
  const verdict = periodResult(s, actual, monthPlan.goal);
  const closed = today > s.end;
  const reviewTime = isReviewTime(s.end, today);
  // เรื่องที่ตั้งใจ: ที่เขียนเอง (ลบจนว่างก็นับ) ไม่งั้นรับช่วงจาก "โฟกัส" ที่เขียนไว้ตอนทบทวนช่วงก่อน
  const prevPeriod = previousPeriod(filterPeriod);
  const prevReview = reflections[prevPeriod] ?? {};
  const intent = monthPlan.intent ?? prevReview.focus ?? '';
  const prevEnd = unitRange(prevPeriod)?.end ?? '';
  const reviewPrev = !!prevTotals && !!prevEnd && today > prevEnd && isReviewTime(prevEnd, today) && !prevReview.good && !prevReview.next && !prevReview.focus;
  // ช่วงที่จบไปแล้วโดยไม่ได้ตั้งอะไรไว้: ไม่ชวนตั้งเป้าย้อนหลัง
  const showStrip = !closed || monthPlan.goal !== undefined || !!intent || !!prevReview.next;
  const ownGoalInTrend = trend.some((p) => plans[p.period]?.goal !== undefined);
  const allowanceOf = (w: { start: string; end: string }) => (pool * daysIn(w)) / totalDays;
  const pendingIncome = s.income - actual.income;

  // ถึงเวลาทบทวน การ์ดขึ้นมาอยู่เหนือตาราง; key เดิมทั้งสองตำแหน่ง ข้อความที่พิมพ์ค้างจึงไม่หาย
  const review = (
    <MonthReflection
      key="review"
      all={reflections} update={updateReflections} hints={hints} due={reviewTime}
      review={{
        goal: verdict.goal, ownGoal: monthPlan.goal !== undefined, left: verdict.left, verdict: verdict.result?.verdict ?? null, closed,
        intent, kept: monthPlan.kept, onKept: (kept) => savePlan((p) => ({ ...p, kept })),
        weekNotes: s.weeks.flatMap((w, i) => { const text = monthPlan.weeks?.[w.start]; return text ? [{ label: `สัปดาห์ ${i + 1}`, text }] : []; }),
      }}
    />
  );
  const columns = (
    <div key="columns" className="grid grid-cols-3 gap-4 items-start">
      {/* คอลัมน์ 1: งบซอง (ติดตามบ่อย) → ปฏิทิน → 4 หมวด; แบ่งแผงให้สามคอลัมน์สูงใกล้กัน */}
      <div className="flex flex-col gap-4">
        <Panel
          title="งบซอง"
          icon={Mail}
          action={envelopes.length > 0 && (
            <button
              onClick={() => setLegend((v) => !v)}
              aria-expanded={legend}
              className={toggleCls(legend)}
            >
              <Info className="w-3 h-3" />คำอธิบาย
            </button>
          )}
        >
          {envelopes.length === 0 ? (
            <p className="px-4 py-3 text-[11px] text-ink-muted">ยังไม่ได้ตั้งงบ — ตั้งได้ที่ ตั้งค่าระบบ → งบประมาณ</p>
          ) : (
            <ul className="divide-y divide-line">
              {envelopes.map(({ group, env }) => {
                const { budget, spent, spentNeed: need, planned, level } = env;
                // สีของหลอด = สีกลุ่ม (ตรงกับไอคอน); ส่วนทึบ = NEED, ส่วนจาง = WANT, ลายขีด = แผน.
                // สถานะงบบอกแยก: ขีดขาว = เส้นงบ, ยอดใช้จริงที่เลยขีดเป็นส้ม / แดง. ถ้าใช้ + แผนเกินงบ ทั้งหลอดคือยอดรวม
                const color = readable(group.color ?? tc('ink-body'));
                const faded = `color-mix(in srgb, ${color} 40%, transparent)`;
                const scale = Math.max(budget, spent + planned);
                const parts = [{ label: 'NEED', value: need, bg: color }, { label: 'WANT', value: spent - need, bg: faded }];
                return (
                  <li key={group.id} className="flex flex-col gap-1 px-4 py-2">
                    <button
                      onClick={() => openLedger(() => setAdvancedFilterGroup(group.id))}
                      title={`${group.name} · ดูรายการในบัญชี`}
                      className="group/env flex w-full items-center justify-between gap-2 text-left text-[13px]"
                    >
                      <span className="flex items-center gap-2 min-w-0 font-bold text-ink-display group-hover/env:underline underline-offset-4">
                        <CategoryGlyph icon={group.icon} color={readable(group.color ?? tc('ink-body'))} size={13} className="shrink-0" />
                        <span className="min-w-0 truncate">{group.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-ink-display">{baht(spent)}<span className="text-[11px] text-ink-muted"> / {baht(budget)}</span></span>
                    </button>
                    <span aria-hidden="true" className="relative flex h-2.5 bg-surface-elevated">
                      {parts.map((p) => <span key={p.label} style={{ width: `${(Math.max(0, p.value) / scale) * 100}%`, backgroundColor: p.bg }} />)}
                      {planned > 0 && <span style={{ width: `${(planned / scale) * 100}%`, backgroundImage: stripes(color) }} />}
                      {spent > budget && <span className="absolute inset-y-0" style={{ left: `${(budget / scale) * 100}%`, width: `${((spent - budget) / scale) * 100}%`, backgroundColor: tc(LEVEL_TOKEN[level]) }} />}
                      {scale > budget && <span className="absolute -inset-y-0.5 w-0.5 bg-ink-display" style={{ left: `${(budget / scale) * 100}%` }} />}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 text-[11px]">
                      <span className={LEVEL_TEXT[level]}>{spent > budget ? `เกิน ${baht(spent - budget)} (${overPct(spent / budget)}%)` : `เหลือ ${baht(budget - spent)}`}</span>
                      {planned > 0 && <span className="text-ink-muted">แผนอีก {baht(planned)}</span>}
                      {planned > 0 && <span className={budget - spent - planned < 0 ? 'font-bold text-ink-display' : 'text-ink-muted'}>หลังแผน {budget - spent - planned < 0 ? 'เกิน' : 'เหลือ'} {baht(Math.abs(budget - spent - planned))}</span>}
                      <span className="ml-auto flex items-center gap-3 font-mono tabular-nums text-ink-body">
                        {parts.map((p) => (
                          <span key={p.label} className="flex items-center gap-1">
                            <span aria-hidden className="w-2 h-2" style={{ backgroundColor: p.bg }} />
                            <span className="font-sans font-bold">{p.label}</span> {baht(p.value)}
                          </span>
                        ))}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {legend && envelopes.length > 0 && (
            <p data-legend className="m-reveal flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 border-t border-line text-[11px] text-ink-muted">
              <span>ทึบ = NEED · จาง = WANT · ลายขีด = ลงล่วงหน้า · ขีดขาว = เส้นงบ</span>
              {([['ส่วนที่เกินงบ', 'warn'], ['เกิน > 20%', 'danger']] as const).map(([label, token]) => (
                <span key={label} className="flex items-center gap-1"><span aria-hidden className="w-2 h-2" style={{ backgroundColor: tc(token) }} />{label}</span>
              ))}
            </p>
          )}
        </Panel>
        {calendar}
        {fourTotals && (
          <FourPanel
            totals={fourTotals.totals} spentByCat={fourTotals.byCategory} categories={expenseCategories}
            choice={four} onChange={saveFour} error={fourError}
            note={<PlanNote lines={[...plan.fixed, ...plan.need, ...plan.want]} show={showPlan} />}
          />
        )}
      </div>

      {/* คอลัมน์ 2: รายจ่ายทั้งหมด: คงที่ → จำเป็น → ตามใจ */}
      <div className="flex flex-col gap-4">
        {/* ตัวเลือก Fix Cost ลอยทับตาราง (ไม่ดันเนื้อหาลง); กดนอกกล่อง / Esc / เสร็จ = ปิด */}
        <div ref={fixedMenu.rootRef} className="relative">
          <Panel
            title="ค่าใช้จ่ายคงที่ (Fix Cost)"
            icon={Home}
            action={
              <button
                ref={fixedMenu.triggerRef}
                onClick={() => fixedMenu.setOpen((v) => !v)}
                aria-expanded={fixedMenu.open}
                aria-haspopup="dialog"
                className={toggleCls(fixedMenu.open)}
              >
                {fixedMenu.open ? 'เสร็จ' : 'เลือกรายการ'}
              </button>
            }
            footer={<><span>รวม Fix Cost<PlanNote lines={plan.fixed} show={showPlan} /></span><span className="font-mono tabular-nums">{baht(sum(plan.fixed))}</span></>}
            overlay={fixedMenu.open && (
              <div role="dialog" aria-label="เลือกรายการ Fix Cost" className="absolute inset-x-0 top-0 z-40 border border-line bg-surface shadow-2xl">
                <FixedCostPicker rows={transactions} range={s} autoCategoryIds={autoCategoryIds} catById={catById} choice={fixedChoice} onChange={saveFixed} />
              </div>
            )}
          >
            {fixedError && <div className="px-4 pt-2"><FieldError id="fixed-error" message={fixedError} /></div>}
            <PlanTable lines={plan.fixed} onOpen={openLine('need')} catById={catById} showPlan={showPlan} />
            <p className="px-4 py-2 border-t border-line text-[11px] text-ink-muted">
              {fixedGroups.length ? `กลุ่ม ${fixedGroups.map((g) => g.name).join(' · ')} อัตโนมัติ` : 'ไม่พบกลุ่มที่พัก'} · ที่เหลือกด "เลือกรายการ"
            </p>
          </Panel>
        </div>
        <Panel title="ค่าใช้จ่ายจำเป็น (NEED)" icon={Receipt} footer={<><span>รวม NEED (ไม่รวม Fix Cost)<PlanNote lines={plan.need} show={showPlan} /></span><span className="font-mono tabular-nums">{baht(sum(plan.need))}</span></>}>
          <PlanTable lines={plan.need} onOpen={openLine('need')} catById={catById} showPlan={showPlan} />
        </Panel>
        <Panel title="ค่าใช้จ่ายตามใจ (WANT)" icon={ShoppingBag} footer={<><span>รวม WANT<PlanNote lines={plan.want} show={showPlan} /></span><span className="font-mono tabular-nums">{baht(sum(plan.want))}</span></>}>
          <PlanTable lines={plan.want} onOpen={openLine('want')} catById={catById} showPlan={showPlan} collapseSmall />
        </Panel>
      </div>

      {/* คอลัมน์ 3: เงินเข้า · สัดส่วน · จังหวะรายสัปดาห์ · ลงทุน */}
      <div className="flex flex-col gap-4">
        <Panel title="รายรับ" icon={Wallet} footer={<><span>รวมรายรับ<PlanNote lines={plan.income} show={showPlan} /></span><span className="font-mono tabular-nums text-income">{baht(s.income)}</span></>}>
          <PlanTable lines={plan.income} onOpen={openLine()} catById={catById} showPlan={showPlan} pending="รอเข้า" />
        </Panel>
        {/* แต่ละแถว = รายรับของช่วงนั้นเต็มหลอด แบ่งเป็น NEED / WANT / เงินเหลือ; ขีดขาว = เป้าเงินเหลือ (ข้างขวาขีดคือเงินเหลือที่ควรมี) */}
        <Panel title="สัดส่วนรายรับ" icon={BarChart3}>
          <ul className="divide-y divide-line">
            {trend.map((p) => {
              const pct = pctLeft(p);
              const isNow = p.period === filterPeriod;
              return (
                <li key={p.period} data-trend aria-current={isNow ? 'true' : undefined} className={`grid grid-cols-[3.5rem_1fr_auto] gap-3 items-center px-4 py-1.5 text-[13px] ${isNow ? 'bg-surface-elevated' : ''}`}>
                  <span className={isNow ? 'font-bold text-ink-display' : 'text-ink-body'}>{THAI_MONTHS_SHORT[Number(stripCycle(p.period).slice(5, 7)) - 1]}</span>
                  <IncomeSplitBar point={p} goal={goalOr(p.income, plans[p.period]?.goal)} track={isNow ? 'bg-canvas' : 'bg-surface-elevated'} />
                  <span className={`w-20 text-right font-mono tabular-nums ${leftTone(p, goalOr(p.income, plans[p.period]?.goal))}`}>{pct === null ? '—' : `เหลือ ${pctText(pct)}`}</span>
                </li>
              );
            })}
          </ul>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-2 border-t border-line text-[11px] text-ink-muted">
            {SPLIT.map((x, i) => (
              <li key={x.label} className="flex items-center gap-1.5">
                <span aria-hidden className="w-2 h-2 rounded-full" style={{ backgroundColor: x.color }} />
                <span className="text-ink-body">{x.label}</span>
                <span className="font-mono tabular-nums">{baht([s.need, s.want, s.left][i])}</span>
              </li>
            ))}
            <li>ขีดขาว = เป้าเงินเหลือ {ownGoalInTrend ? `ของแต่ละ${unit}` : `${BUDGET_RULES.surplus.min}%`}</li>
          </ul>
        </Panel>
        <Panel
          title="รายจ่ายรายสัปดาห์"
          icon={CalendarDays}
          action={
            <button
              onClick={() => setBreakdown((v) => !v)}
              aria-pressed={breakdown}
              className={toggleCls(breakdown)}
            >
              <ListTree className="w-3 h-3" />แยกหมวด
            </button>
          }
        >
          <p className="px-4 pt-2 text-[11px] text-ink-muted">
            ไม่รวม Fix Cost {baht(s.fixed)} · งบ = รายรับ − Fix Cost − เป้าเงินเหลือ เฉลี่ยตามวัน{pendingIncome > 0 && ` · ${actual.income > 0 ? 'ยังไม่นับ' : 'รวม'}รายรับรอเข้า ${baht(pendingIncome)}`}
          </p>
          <ul className="divide-y divide-line">
            {s.weeks.map((w, i) => {
              // รายสัปดาห์มีไว้ทบทวนว่าเงินไปไหน ไม่ตัดสินผ่าน/ตก: เงินออกกระจุกหลังเงินเดือนเข้า บิลบัตรลงก้อนเดียว
              // และของที่จ่ายจากกองนอกแอปทำให้สัปดาห์ "เกิน" ได้ทั้งที่ทั้งรอบยังอยู่ในเป้า — คำเตือนอยู่ที่หัวกระดาษระดับรอบ
              const allowance = Math.max(0, allowanceOf(w));
              const done = actual.weeks[i]?.spent ?? 0;
              const scale = Math.max(allowance, w.spent) || 1;
              const isNow = today >= w.start && today <= w.end;
              const isFuture = today < w.start;
              const ink = tc('ink-body');
              return (
                <li key={w.start} data-week aria-current={isNow ? 'date' : undefined} className={`flex flex-col gap-1 px-4 py-2 ${isNow ? 'bg-surface-elevated' : ''}`}>
                  <span className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="font-bold text-ink-display">
                      สัปดาห์ {i + 1}{isNow && <span className="ml-1.5 px-1.5 py-px rounded-pill border border-line text-[11px] font-bold text-ink-display">ตอนนี้</span>} <span className="text-[11px] font-normal text-ink-muted">{day(w.start)} – {day(w.end)}{isFuture ? ' · ล่วงหน้า' : ''}</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      <span className="text-ink-display">{baht(w.spent)}</span>
                      <span className="text-[11px] text-ink-muted"> / {baht(allowance)}</span>
                    </span>
                  </span>
                  {!isFuture && allowance > 0 && w.spent > allowance && (
                    <span className="-mt-0.5 text-[11px] text-ink-body">สูงกว่างบสัปดาห์ {baht(w.spent - allowance)}{w.spent > done ? ' (รวมที่ลงล่วงหน้า)' : ''}</span>
                  )}
                  <span aria-hidden="true" className={`relative flex ${breakdown ? 'h-2.5' : 'h-1.5'} ${isNow ? 'bg-canvas' : 'bg-surface-elevated'}`}>
                    {breakdown ? (
                      // แยกหมวด: หลอดต่อกันตามสีหมวด (สัปดาห์ล่วงหน้าจางทั้งหลอด)
                      w.items.map((it) => (
                        <span
                          key={it.categoryId}
                          title={`${it.name}: ${baht(it.spent)}`}
                          className={`border-r border-surface last:border-r-0 ${isFuture ? 'opacity-40' : ''}`}
                          style={{ width: `${(it.spent / scale) * 100}%`, backgroundColor: catById.get(it.categoryId)?.color ?? tc('ink-body') }}
                        />
                      ))
                    ) : (
                      <>
                        <span style={{ width: `${(done / scale) * 100}%`, backgroundColor: ink }} />
                        <span style={{ width: `${(Math.max(0, w.spent - done) / scale) * 100}%`, backgroundImage: stripes(ink) }} />
                      </>
                    )}
                    {/* ใช้เกินงบของสัปดาห์: ทั้งหลอดคือยอดที่ใช้ ขีดขาวคือเส้นงบ */}
                    {w.spent > allowance && allowance > 0 && <span data-allowance-tick className="absolute -inset-y-0.5 w-0.5 bg-ink-display" style={{ left: `${(allowance / scale) * 100}%` }} />}
                  </span>
                  {breakdown && (
                    <ul className="m-reveal grid grid-cols-2 gap-x-5 gap-y-0.5 pt-1">
                      {w.items.length === 0 && <li className="text-[11px] text-ink-muted">ไม่มีรายจ่าย</li>}
                      {w.items.map((it) => {
                        const cat = catById.get(it.categoryId);
                        return (
                          <li key={it.categoryId} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="flex items-center gap-1.5 min-w-0 text-ink-body">
                              <span aria-hidden className="w-2 h-2 shrink-0" style={{ backgroundColor: cat?.color ?? tc('ink-body') }} />
                              <CategoryGlyph icon={cat?.icon} color={readable(cat?.color ?? tc('ink-body'))} size={11} className="shrink-0" />
                              <span className="min-w-0 truncate" title={it.name}>{it.name || 'ไม่ระบุหมวด'}</span>
                            </span>
                            <span className="font-mono tabular-nums text-ink-display">{baht(it.spent)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {!isFuture && (
                    <DraftField
                      id={`${filterPeriod}:week:${w.start}`}
                      label={`โน้ตสัปดาห์ ${i + 1}`}
                      maxLength={200}
                      fields={planFields}
                      stored={monthPlan.weeks?.[w.start] ?? ''}
                      placeholder="โน้ตสั้น ๆ ของสัปดาห์นี้"
                      className="-mx-1 px-1 py-0.5 text-[11px] leading-snug bg-transparent hover:bg-surface-hover"
                      write={async (text) => (await savePlan((p) => ({ ...p, weeks: { ...p.weeks, [w.start]: text } }))) ? null : 'บันทึกไม่สำเร็จ ข้อความยังอยู่ในช่อง ลองอีกครั้ง'}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <p className="px-4 py-2 border-t border-line text-[11px] text-ink-muted">พื้นสว่าง = สัปดาห์ปัจจุบัน · {breakdown ? 'สีจาง = สัปดาห์ล่วงหน้า' : 'ลายขีด = ลงล่วงหน้า'} · ขีดขาว = เส้นงบของสัปดาห์</p>
        </Panel>
        <Panel title="ลงทุน/ออม (ซื้อ − ขาย)" icon={Landmark} footer={<><span>รวมลงทุนสุทธิ<PlanNote lines={plan.invest} show={showPlan} /></span><span className="font-mono tabular-nums text-savings">{baht(s.invested)}</span></>}>
          <PlanTable
            lines={plan.invest} onOpen={openLine()} catById={catById} showPlan={showPlan} pending="ลงล่วงหน้า"
            empty={s.left > 0 ? `ยังไม่ได้บันทึกการลงทุน · เงินเหลือ ${baht(s.left)}` : 'ยังไม่มีรายการ'}
          />
        </Panel>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4 pb-10">
      <KakeiboHeader periodLabel={getFilterLabel(filterPeriod)} summary={s} actual={actual} incomeSources={plan.income.length} cycle={isCyclePeriod(filterPeriod)} today={today} ownGoal={monthPlan.goal} />
      {showStrip && (
        <PlanStrip
          period={filterPeriod} unit={unit} plan={monthPlan} intent={intent} prevNext={prevReview.next} income={verdict.income}
          fields={planFields} save={savePlan} onReviewPrev={reviewPrev ? () => setFilterPeriod(prevPeriod) : undefined}
        />
      )}

      {reviewTime ? [review, columns] : [columns, review]}
      {dayModal}
    </div>
  );
});

export default KakeiboView;
