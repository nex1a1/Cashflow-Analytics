import React, { memo } from 'react';
import { Award, ArrowDownToLine, Lock, Target, PiggyBank } from 'lucide-react';
import { formatBaht } from '@/utils/formatters';
import { Shimmer } from '../helpers';

/** One deduction split by divisor: bills over the whole period, spending so far over the days passed. */
export interface DeductionParts {
  bills: number;
  spent: number;
}

interface VictoryCardProps {
  dailyLeft: number;
  elapsedDays: number;
  periodDays: number;
  dailyIncome: number;
  dailyNeed: number;
  dailyWant: number;
  needParts?: DeductionParts;
  wantParts?: DeductionParts;
  dailySavings: number;
  showSkeleton?: boolean;
}

const Term = ({ icon, label, value, cls, children }: { icon: React.ReactNode; label: string; value: string; cls: string; children?: React.ReactNode }) => (
  <div className="bg-canvas p-3 flex flex-col justify-center text-left min-w-0">
    <span className="text-[11px] font-medium text-ink-muted flex items-center gap-1.5 leading-tight">{icon}{label}</span>
    <span className={`text-[15px] font-bold tabular-nums leading-tight mt-1 ${cls}`}>{value}</span>
    {children && <div className="mt-1.5 text-[11px] text-ink-muted leading-snug tabular-nums">{children}</div>}
  </div>
);

/** One line under a term: each part with the divisor it took. */
const Split = ({ rows }: { rows: [label: string, amount: number, days: number][] }) => (
  <div className="overflow-x-clip whitespace-nowrap">
    {rows.map(([label, amount, days], i) => (
      <span key={label}>{i > 0 && ' + '}{label} {formatBaht(amount)} <span className="opacity-70">÷{days}</span></span>
    ))}
  </div>
);

/**
 * The bottom line per day, written as the sum it is: income − NEED − WANT = left.
 * Income and bills (rent, subscriptions — rows entered ahead included) spread over the whole period;
 * other spending counts rows up to today and averages over the days passed. Each term shows that split.
 * Investing (SAVE) is not subtracted: it is part of what is left, so it is shown inside the result.
 */
export const StrategicVictoryCard = memo(({
  dailyLeft,
  elapsedDays,
  periodDays,
  dailyIncome,
  dailyNeed,
  dailyWant,
  needParts,
  wantParts,
  dailySavings,
  showSkeleton
}: VictoryCardProps) => {
  const isPositive = dailyLeft >= 0;
  const split = (p?: DeductionParts) => p && (
    <Split rows={[['บิล', p.bills, periodDays], ['ใช้จริง', p.spent, elapsedDays]]} />
  );

  return (
    <div className="relative flex flex-col md:flex-row items-stretch bg-surface border-t border-line shrink-0">
      {!isPositive && <span aria-hidden="true" data-edge className="absolute inset-x-0 top-0 h-0.5 bg-danger" />}
      <div className="flex flex-col justify-center gap-1.5 p-4 md:min-w-[260px] md:border-r border-line">
        <div className="flex items-center gap-2">
          <Award size={15} className={`shrink-0 ${isPositive ? 'text-income' : 'text-danger'}`} />
          <span className="text-[11px] font-semibold text-ink-muted">เงินเหลือเฉลี่ยต่อวัน</span>
        </div>

        {showSkeleton ? (
          <Shimmer className="h-10 w-40 my-1" />
        ) : (
          <div className={`text-3xl xl:text-4xl font-black tabular-nums tracking-tight leading-none ${isPositive ? 'text-income' : 'text-danger'}`}>
            {formatBaht(dailyLeft)}
          </div>
        )}

        {!showSkeleton && (
          <div className="text-[11px] text-ink-muted leading-tight">
            {isPositive ? 'เหลือสุทธิ/วัน' : 'ติดลบสุทธิ/วัน'}
            <span className="block mt-0.5">รอบ {periodDays} วัน · ผ่านไป {elapsedDays} วัน</span>
            {dailySavings > 0 && (
              <span className="flex items-center gap-1 mt-1 text-savings">
                <PiggyBank size={12} className="shrink-0" /> ในนั้นลงทุน {formatBaht(dailySavings)}/วัน
              </span>
            )}
          </div>
        )}
      </div>

      {!showSkeleton && (
        <div className="flex-1 grid grid-cols-3 gap-px bg-line" aria-label="ที่มาของเงินเหลือต่อวัน">
          <Term icon={<ArrowDownToLine size={13} className="shrink-0 text-income" />} label="รับ/วัน" value={formatBaht(dailyIncome)} cls="text-income">
            <div>ทั้งรอบ <span className="opacity-70">÷{periodDays}</span></div>
          </Term>
          <Term icon={<Lock size={13} className="shrink-0" />} label="หัก จำเป็น/วัน" value={formatBaht(-dailyNeed)} cls="text-ink-display">
            {split(needParts)}
          </Term>
          <Term icon={<Target size={13} className="shrink-0" />} label="หัก ตามใจ/วัน" value={formatBaht(-dailyWant)} cls="text-ink-display">
            {split(wantParts)}
          </Term>
        </div>
      )}
    </div>
  );
});

StrategicVictoryCard.displayName = 'StrategicVictoryCard';
