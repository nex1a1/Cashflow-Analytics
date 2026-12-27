import { memo, useMemo } from 'react';
import { Wallet } from 'lucide-react';
import useBudgets from '@/hooks/useBudgets';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { readable, tc } from '@/constants/theme';
import { formatBahtShort } from '@/utils/formatters';
import { isCyclePeriod, isSingleUnitPeriod } from '@/utils/payCycle';
import useToday from '@/hooks/useToday';
import { computeEnvelopes, periodElapsed, type BudgetLevel, type EnvelopeRow } from '@/utils/budgetEnvelope';
import { useDashboardContext } from '../context/DashboardContext';
import { SectionHeader, Shimmer } from './SummaryCards/helpers';
import { withAlpha } from './MainChart/futureZone';

const baht = (satang: number) => formatBahtShort(Math.round(satang / 100));

// ok = the group's own colour; over budget switches to warn/danger so colour still signals the overrun
const LEVEL_TEXT: Record<BudgetLevel, string> = { ok: 'text-ink-display', warn: 'text-warn', over: 'text-danger' };
const barColor = (level: BudgetLevel, own?: string | null) =>
  level === 'over' ? tc('danger') : level === 'warn' ? tc('warn') : own || tc('ink-body');

/** plan = the same diagonal hatch the proportion strip below uses */
const hatch = (color: string) => ({
  backgroundColor: withAlpha(color, 0.08),
  backgroundImage: `repeating-linear-gradient(135deg, ${withAlpha(color, 0.55)} 0 1px, transparent 1px 6px)`,
});

const TodayMark = ({ className = '' }: { className?: string }) => (
  <span aria-hidden="true" className={`w-[6px] h-2 bg-ink-display [clip-path:polygon(0_0,100%_50%,0_100%)] ${className}`} />
);

/** งบหลวมต่อเดือน/รอบ (เฉพาะกลุ่มที่ตั้งงบไว้ในหน้าตั้งค่า) — คอลัมน์แนวตั้งข้างตัวชี้วัด ใน SummaryCards
 *  แสดงเฉพาะตอนเลือกดูเดือนเดียวหรือรอบเดียว — ช่วงหลายเดือน/ทั้งปีเทียบกับงบรายเดือนไม่ได้ จึงซ่อนทั้งแผง
 *  ใช้ `transactions` ของแดชบอร์ดตรงๆ: ตัวโหลดข้อมูลดึงย้อนหลังไว้ 3 เดือน/รอบอยู่แล้วเมื่อเลือกหน่วยเดียว (ค่าเฉลี่ยจึงไม่ต้องดึงเพิ่ม) */
const BudgetEnvelopes = memo(function BudgetEnvelopes() {
  const { transactions, categories, cashflowGroups = [], filterPeriod, showSkeleton: isLoading } = useDashboardContext();
  const { budgets } = useBudgets();
  const today = useToday();
  const visible = isSingleUnitPeriod(filterPeriod);

  const groupOfCategory = useMemo(
    () => new Map(categories.map((c) => [c.id, c.cashflowGroup ?? c.cashflow_group_id ?? ''])),
    [categories],
  );

  const groups = useMemo(
    () => [...cashflowGroups].sort((a, b) => a.order_index - b.order_index).filter((g) => budgets[g.id] > 0),
    [cashflowGroups, budgets],
  );

  // ระหว่างโหลดช่วงใหม่ `transactions` ยังเป็นของช่วงเก่า — ไม่คำนวณ ไม่งั้นตัวเลขจะผิดไปชั่วครู่
  const stats = useMemo(() => {
    if (!visible || isLoading || groups.length === 0) return null;
    const rows: EnvelopeRow[] = [];
    for (const t of transactions) {
      if (t.group_type !== 'expense' || !t.category_id) continue;
      rows.push({ date: t.date, satang: Math.round(t.amount * 100), groupId: groupOfCategory.get(t.category_id) ?? '' });
    }
    return new Map(computeEnvelopes(rows, budgets, filterPeriod, today).map((e) => [e.groupId, e]));
  }, [visible, isLoading, groups.length, transactions, groupOfCategory, budgets, filterPeriod, today]);

  if (!visible || groups.length === 0) return null;
  const unit = isCyclePeriod(filterPeriod) ? 'รอบ' : 'เดือน';
  const pace = periodElapsed(filterPeriod, today);
  const envelopes = [...(stats?.values() ?? [])];
  // a line one group has is kept blank in the others, so every bar gets the same height and ▶ sits level
  const hasPlan = envelopes.some((e) => e.planned > 0);
  const hasAvg = envelopes.some((e) => e.avg != null);

  return (
    <section aria-label={`งบต่อ${unit}`} className="flex flex-col h-full">
      <SectionHeader icon={Wallet} title={`งบต่อ${unit}`} />
      {/* one column per group: what is left first, then a tank that fills from the bottom up to the budget at the top */}
      <ul className="flex-1 grid grid-flow-col auto-cols-fr gap-px bg-line">
        {groups.map((group) => {
          const env = stats?.get(group.id);
          const usedPct = env ? Math.min(100, (env.spent / env.budget) * 100) : 0;
          const plannedPct = env ? Math.min(100 - usedPct, (env.planned / env.budget) * 100) : 0;
          const diff = env ? env.budget - env.spent : 0;
          const color = barColor(env?.level ?? 'ok', group.color);
          return (
            <li key={group.id} className="flex flex-col gap-3 min-w-0 px-2.5 py-3 bg-canvas hover:bg-surface-hover">
              <span className="flex items-center gap-1.5 min-w-0 text-xs font-semibold text-ink-soft" title={group.name}>
                <CategoryGlyph icon={group.icon} color={readable(group.color)} size={13} className="shrink-0" />
                <span className="truncate">{group.name}</span>
              </span>
              {env ? (
                <span className="flex flex-col gap-1 min-w-0 tabular-nums">
                  <span className="text-[11px] leading-none text-ink-muted">{diff >= 0 ? 'เหลือ ' : 'เกิน '}</span>
                  <span className={`text-xl font-black leading-none tracking-tight ${LEVEL_TEXT[env.level]}`}>{baht(Math.abs(diff))}</span>
                  <span className="text-[11px] text-ink-muted whitespace-nowrap">
                    <span className="font-semibold text-ink-soft">{baht(env.spent)}</span> / {baht(env.budget)}
                  </span>
                </span>
              ) : (
                <Shimmer className="h-[52px] w-20" />
              )}
              {env ? (
                <span aria-hidden="true" data-tank className="relative block flex-1 min-h-[160px] overflow-hidden bg-surface">
                  {[25, 50, 75].map((q) => <span key={q} className="absolute inset-x-0 h-px bg-line" style={{ bottom: `${q}%` }} />)}
                  {/* grows up once on mount, then eases to each new figure */}
                  <span className="absolute inset-0 m-grow-y">
                    <span className="m-bar absolute inset-0 origin-bottom" style={{ scale: `1 ${usedPct / 100}`, backgroundColor: withAlpha(color, 0.32) }} />
                    {plannedPct > 0 && (
                      // sized, not scaled: scaling would squash the hatch
                      <span className="absolute inset-x-0" style={{ bottom: `${usedPct}%`, height: `${plannedPct}%`, ...hatch(color) }} />
                    )}
                    {usedPct > 0 && (
                      <span className="m-bar absolute inset-0" style={{ translate: `0 -${usedPct}%` }}>
                        <span className={`absolute inset-x-0 h-0.5 ${usedPct >= 100 ? 'top-full' : 'bottom-0'}`} style={{ backgroundColor: color }} />
                      </span>
                    )}
                  </span>
                  {/* markers ride a full-height layer moved up by the value, so they slide without layout work */}
                  {env.avg != null && env.avg > 0 && (
                    <span className="m-bar absolute inset-0" style={{ translate: `0 -${Math.min(100, (env.avg / env.budget) * 100)}%` }}>
                      <span className="absolute bottom-0 inset-x-0 border-t border-dashed tint-border" style={{ '--tint-border-color': tc('ink-body') } as React.CSSProperties} />
                    </span>
                  )}
                  {pace != null && (
                    <span className="m-bar absolute inset-0" style={{ translate: `0 -${pace * 100}%` }}>
                      <span className="absolute bottom-0 inset-x-0 h-px bg-ink-display" />
                      <TodayMark className="absolute left-0 bottom-0 -mb-[3.5px]" />
                    </span>
                  )}
                </span>
              ) : (
                <Shimmer className="flex-1 min-h-[160px]" />
              )}
              {env && (hasAvg || hasPlan) && (
                <span className="flex flex-col gap-0.5 min-w-0 text-[11px] tabular-nums text-ink-muted">
                  {hasAvg && <span className="truncate" title={env.avg != null ? `เฉลี่ยของ ${env.avgUnits} ${unit}ก่อนหน้า` : undefined}>{env.avg != null ? `เฉลี่ย ${baht(env.avg)}` : '\u00a0'}</span>}
                  {hasPlan && <span className="truncate">{env.planned > 0 ? `คาดการณ์อีก ${baht(env.planned)}` : '\u00a0'}</span>}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-x-3 gap-y-1 px-2.5 py-2 border-t border-line text-[11px] text-ink-muted">
        {pace != null && <span className="flex items-center gap-1.5" title={`ผ่านไป ${Math.round(pace * 100)}% ของ${unit} · ถ้าสีสูงเลยเส้นนี้ แปลว่าใช้เงินเร็วกว่าเวลาที่ผ่านไป`}><TodayMark className="shrink-0" />วันนี้ {Math.round(pace * 100)}%</span>}
        {hasAvg && <span className="flex items-center gap-1.5"><span aria-hidden="true" className="w-3 shrink-0 border-t border-dashed tint-border" style={{ '--tint-border-color': tc('ink-body') } as React.CSSProperties} />เฉลี่ย {Math.max(...envelopes.map((e) => e.avgUnits))} {unit}</span>}
        {hasPlan && <span className="flex items-center gap-1.5" title="รายการที่ลงล่วงหน้า ยังไม่ถึงวันที่"><span aria-hidden="true" className="w-3 h-2.5 shrink-0" style={hatch(tc('ink-body'))} />คาดการณ์</span>}
      </div>
    </section>
  );
});

export default BudgetEnvelopes;
