import React from 'react';
import { BUDGET_RULES } from '@/constants/budgetRules';
import { formatBaht } from '@/utils/formatters';
import { TrendingUp, TrendingDown, Wallet, ChevronDown } from 'lucide-react';

export function getSavingsRateStyle(savingsRate: number): string {
  if (savingsRate >= BUDGET_RULES.surplus.min) return 'bg-income/10 text-income border-income/20';
  return 'bg-danger/10 text-danger border-danger/20';
}

export interface LedgerCommandPanelProps {
  sumInc: number;
  sumExp: number;
  /** ลงทุน/ออมสุทธิ (ซื้อ − ขาย) — อยู่นอก "รายจ่าย" และรวมอยู่ใน "คงเหลือสุทธิ" */
  sumSav?: number;
  net: number;
  savingsRate: number;
  getSubValue: (val: number, planned?: number) => React.ReactNode;
  showGroupBreakdown: boolean;
  setShowGroupBreakdown: React.Dispatch<React.SetStateAction<boolean>>;
  totalActiveGroupCards: number;
  /** the list is filtered: the figures are of the rows shown, so no surplus / deficit verdict */
  filtered?: boolean;
  /** income / expense dated after today, already inside the sums */
  plannedInc?: number;
  plannedExp?: number;
}

function SummaryCell({ label, value, tone, edge, sub, plan = 0, children }: {
  label: string; value: number; tone: string; edge: string; sub: React.ReactNode; plan?: number; children?: React.ReactNode;
}) {
  return (
    <div className={`px-3.5 py-2 flex flex-col gap-0.5 min-w-0 border-l-[3px] bg-canvas ${edge}`}>
      <div className="flex items-center gap-1.5 min-h-5">
        <span className="mr-auto text-[11px] font-black text-ink-body whitespace-nowrap">{label}</span>
        {children}
      </div>
      <div className="flex items-baseline gap-2 whitespace-nowrap">
        <span className={`mr-auto text-xl font-black tabular-nums tracking-tight leading-tight font-mono ${tone}`}>{formatBaht(value)}</span>
        {plan > 0 && (
          <span className="text-[11px] tabular-nums text-ink-muted" title="แผน = รายการที่ลงล่วงหน้า ยังไม่ถึงวันที่ แต่นับในยอดนี้แล้ว">แผน {formatBaht(plan)}</span>
        )}
        <span className="text-[11px] tabular-nums text-ink-muted">{sub}</span>
      </div>
    </div>
  );
}

export const LedgerCommandPanel: React.FC<LedgerCommandPanelProps> = ({
  sumInc,
  sumExp,
  sumSav = 0,
  net,
  savingsRate,
  getSubValue,
  showGroupBreakdown,
  setShowGroupBreakdown,
  totalActiveGroupCards,
  filtered = false,
  plannedInc = 0,
  plannedExp = 0,
}) => {
  const isNetPositive = net >= 0;
  const badge = 'px-1.5 rounded-pill text-[11px] font-black border whitespace-nowrap';

  return (
    <div className="flex border bg-canvas border-line">
      <div className="flex-1 min-w-0 grid grid-cols-[1fr_1fr_1.35fr] gap-px bg-surface-elevated/60">
        <SummaryCell label={filtered ? 'รายรับที่กรอง' : 'รายรับรวม'} value={sumInc} tone="text-income" edge="border-l-income" sub={getSubValue(sumInc, plannedInc)} plan={plannedInc} />
        <SummaryCell label={filtered ? 'รายจ่ายที่กรอง' : 'รายจ่ายรวม'} value={sumExp} tone="text-expense" edge="border-l-expense" sub={getSubValue(sumExp, plannedExp)} plan={plannedExp} />
        <SummaryCell
          label={filtered ? 'รับลบจ่ายของรายการที่กรอง' : 'คงเหลือสุทธิ'}
          value={net}
          tone={filtered ? 'text-ink-display' : isNetPositive ? 'text-income' : 'text-danger'}
          edge={filtered ? 'border-l-line' : isNetPositive ? 'border-l-income' : 'border-l-expense'}
          sub={getSubValue(net, plannedInc - plannedExp)}
        >
          {sumSav !== 0 && (
            <span className="text-[11px] font-bold tabular-nums text-savings whitespace-nowrap" title="เงินลงทุน/ออมสุทธิในช่วงนี้ (ซื้อ − ขาย) ไม่นับเป็นรายจ่าย">
              {filtered ? 'ลงทุน/ออม' : 'ในนี้ลงทุน/ออม'} {formatBaht(sumSav)}
            </span>
          )}
          {!filtered && sumInc > 0 && <span className={`${badge} ${getSavingsRateStyle(savingsRate)}`}>{savingsRate}% ของรายรับ</span>}
          {!filtered && (
            <span className={`${badge} ${isNetPositive ? 'bg-income/10 text-income border-income/20' : 'bg-danger/10 text-danger border-danger/20'}`}>
              {isNetPositive ? 'เหลือ' : 'ขาดดุล'}
            </span>
          )}
        </SummaryCell>
      </div>

      {totalActiveGroupCards > 0 && (
        <button
          type="button"
          onClick={() => setShowGroupBreakdown(v => !v)}
          aria-expanded={showGroupBreakdown}
          title="เปิด/ปิด ยอดแยกตามกลุ่ม"
          className="shrink-0 px-3.5 bg-surface hover:bg-surface-hover border-l border-line flex items-center gap-1.5 text-[11px] font-black text-ink-body hover:text-ink-display cursor-pointer"
        >
          แยก {totalActiveGroupCards} กลุ่ม
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showGroupBreakdown ? 'rotate-180 text-accent-ink' : 'text-ink-muted'}`} />
        </button>
      )}
    </div>
  );
};

export interface LedgerGroupBreakdownSectionProps {
  activeIncomeCards: React.ReactNode[];
  activeSavingsCards: React.ReactNode[];
  activeExpenseCards: React.ReactNode[];
}

export const LedgerGroupBreakdownSection: React.FC<LedgerGroupBreakdownSectionProps> = ({
  activeIncomeCards,
  activeSavingsCards,
  activeExpenseCards
}) => {
  const blocks = [
    { key: 'inc', label: 'รายรับ', Icon: TrendingUp, tone: 'text-income', rows: activeIncomeCards },
    { key: 'sav', label: 'การออมและลงทุน', Icon: Wallet, tone: 'text-savings', rows: activeSavingsCards },
    { key: 'exp', label: 'รายจ่าย', Icon: TrendingDown, tone: 'text-expense', rows: activeExpenseCards },
  ].filter(b => b.rows.length > 0);

  return (
    <div className="m-reveal flex flex-col border border-line bg-canvas">
      {blocks.map(({ key, label, Icon, tone, rows }) => (
        <section key={key} data-block={key} className="flex flex-col">
          <div className={`flex items-center gap-1.5 px-3.5 py-1 bg-surface/50 border-y border-line/60 text-[11px] font-black uppercase tracking-wider font-sans ${tone}`}>
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </div>
          <div className="m-stagger flex flex-col divide-y divide-line/40">
            {rows}
          </div>
        </section>
      ))}
    </div>
  );
};

export default LedgerCommandPanel;
