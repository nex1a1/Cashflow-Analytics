import { memo, useMemo } from 'react';
import useBudgets from '@/hooks/useBudgets';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { readable } from '@/constants/theme';
import { formatBahtShort } from '@/utils/formatters';
import { isCyclePeriod, isSingleUnitPeriod } from '@/utils/payCycle';
import useToday from '@/hooks/useToday';
import { AVG_UNITS, computeEnvelopes, periodElapsed, type BudgetLevel, type EnvelopeRow } from '@/utils/budgetEnvelope';
import { useDashboardContext } from '../context/DashboardContext';
import { Shimmer } from './SummaryCards/helpers';

const baht = (satang: number) => formatBahtShort(Math.round(satang / 100));

// ok = the group's own colour; over budget switches to warn/danger so colour still signals the overrun
const LEVEL_BAR: Record<BudgetLevel, string> = { ok: '', warn: 'bg-warn', over: 'bg-danger' };
const LEVEL_TEXT: Record<BudgetLevel, string> = { ok: 'text-ink-display', warn: 'text-warn', over: 'text-danger' };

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
  const hasPlan = [...(stats?.values() ?? [])].some((e) => e.planned > 0);

  return (
    <section aria-label={`งบต่อ${unit}`} className="flex flex-col h-full">
      {/* one column per group, the bar fills from the bottom up to the budget at the top */}
      <ul className="flex-1 grid grid-flow-col auto-cols-fr gap-px bg-line">
        {groups.map((group) => {
          const env = stats?.get(group.id);
          const usedPct = env ? Math.min(100, (env.spent / env.budget) * 100) : 0;
          const plannedPct = env ? Math.min(100 - usedPct, (env.planned / env.budget) * 100) : 0;
          const diff = env ? env.budget - env.spent : 0;
          return (
            <li key={group.id} className="flex flex-col items-center gap-2 min-w-0 px-2 py-3 text-center bg-canvas hover:bg-surface-hover">
              <span className="flex items-center justify-center gap-1.5 w-full min-w-0 text-[13px] font-bold text-ink-display">
                <CategoryGlyph icon={group.icon} color={readable(group.color)} size={14} className="shrink-0" />
                <span className="truncate">{group.name}</span>
              </span>
              {env ? (
                <span className="tabular-nums text-[13px] font-bold leading-tight">
                  <span>
                    <span className={LEVEL_TEXT[env.level]}>{baht(env.spent)}</span>
                    <span className="text-ink-muted"> / {baht(env.budget)}</span>
                  </span>
                </span>
              ) : (
                <Shimmer className="h-4 w-20" />
              )}
              {env ? (
                <span aria-hidden="true" className="relative block flex-1 w-8 min-h-[160px] bg-surface-elevated">
                  {/* grows up once on mount, then eases to each new figure */}
                  <span className="absolute inset-0 m-grow-y">
                    <span className={`m-bar absolute inset-0 origin-bottom ${LEVEL_BAR[env.level]}`} style={{ scale: `1 ${usedPct / 100}`, backgroundColor: env.level === 'ok' ? group.color ?? undefined : undefined }} />
                    <span className="m-bar absolute inset-0 origin-bottom" style={{ scale: `1 ${plannedPct / 100}`, translate: `0 -${usedPct}%`, backgroundColor: `color-mix(in srgb, ${group.color} 30%, transparent)` }} />
                  </span>
                  {pace != null && (
                    // markers ride a full-height layer moved up by the value, so they slide without layout work
                    <span className="m-bar absolute inset-0" style={{ translate: `0 -${pace * 100}%` }}>
                      <span className="absolute bottom-0 right-full mr-0.5 -mb-1 w-[6px] h-2 bg-ink-display [clip-path:polygon(0_0,100%_50%,0_100%)]" />
                    </span>
                  )}
                  {env.avg != null && env.avg > 0 && (
                    <span className="m-bar absolute inset-0" style={{ translate: `0 -${Math.min(100, (env.avg / env.budget) * 100)}%` }}>
                      <span className="absolute bottom-0 left-full ml-0.5 mb-[-3px] w-1.5 h-1.5 rounded-full bg-ink-muted" />
                    </span>
                  )}
                </span>
              ) : (
                <Shimmer className="flex-1 w-8 min-h-[160px]" />
              )}
              {env && (
                <span className="flex flex-col gap-0.5 w-full min-w-0 text-[11px] tabular-nums">
                  <span className={`font-semibold ${LEVEL_TEXT[env.level]}`}>
                    {diff >= 0 ? `เหลือ ${baht(diff)}` : `เกิน ${baht(-diff)}`}
                  </span>
                  {env.avg != null && <span className="text-ink-muted truncate" title={`เฉลี่ยของ${unit}ก่อนหน้า`}>เฉลี่ย {env.avgUnits} {unit} {baht(env.avg)}</span>}
                  {env.planned > 0 && <span className="text-ink-muted truncate">คาดการณ์อีก {baht(env.planned)}</span>}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-1 px-4 py-2.5 border-t border-line text-[11px] text-ink-muted">
        {pace != null && <span className="flex items-center gap-1.5" title="ถ้าแถบสีสูงเลย ▶ ไป แปลว่าใช้เงินเร็วกว่าเวลาที่ผ่านไป"><span aria-hidden="true" className="inline-block w-[6px] h-2 shrink-0 bg-ink-display [clip-path:polygon(0_0,100%_50%,0_100%)]" />วันนี้ (ผ่านไป {Math.round(pace * 100)}% ของ{unit})</span>}
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block w-1.5 h-1.5 shrink-0 rounded-full bg-ink-muted" />เฉลี่ย {AVG_UNITS} {unit}</span>
        {hasPlan && <span>สีจาง = คาดการณ์จากรายการที่ลงล่วงหน้า</span>}
      </div>
    </section>
  );
});

export default BudgetEnvelopes;
