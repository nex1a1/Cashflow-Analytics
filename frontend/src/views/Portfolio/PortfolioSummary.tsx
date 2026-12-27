import { memo, useMemo } from 'react';
import { Portfolio } from '@/types';
import { formatBaht } from '@/utils/formatters';
import CostVsValue from './CostVsValue';
import AllocationPanel from './AllocationPanel';
import { buildInvestedSeries } from './portfolioCharts';
import { describeHolding, formatSignedPct, MIN_ANNUAL_DAYS, plColor, portfolioAnnualReturn } from '@/utils/portfolioHelpers';
import useToday from '@/hooks/useToday';

const plMoney = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatBaht(Math.abs(n))}`;

const Row = ({ label, value, valueClass = 'text-ink-display', sub, note, small = false }: { label: string; value: string; valueClass?: string; sub?: string; note?: string; small?: boolean }) => (
  <div className={`flex items-baseline justify-between gap-x-3 gap-y-0.5 py-2 border-t border-line first:border-t-0 ${small ? 'pl-3' : ''} ${note ? 'flex-wrap' : ''}`}>
    <dt className={`text-ink-body ${small ? 'text-[11px]' : 'text-[12px]'}`}>{label}</dt>
    <dd className="text-right">
      <span className={`font-bold tabular-nums ${small ? 'text-[12px]' : 'text-[14px]'} ${valueClass}`}>{value}</span>
      {sub && <span className={`ml-2 text-[11px] tabular-nums ${valueClass}`}>{sub}</span>}
    </dd>
    {note && <dd className="w-full text-right text-[11px] tabular-nums text-ink-muted">{note}</dd>}
  </div>
);

const PortfolioSummary = memo(function PortfolioSummary({ portfolio }: { portfolio: Portfolio }) {
  const { totals, generalSavings } = portfolio;
  const totalPl = totals.unrealized + totals.realized;
  // % คิดจากเงินที่ซื้อทั้งหมด (ไม่ใช่เฉพาะต้นทุนที่ยังถืออยู่) เพื่อให้กำไรจากที่ขายไปแล้วมีฐานของตัวเอง
  const totalPct = totals.bought > 0 ? (totalPl / totals.bought) * 100 : null;
  const first = buildInvestedSeries(portfolio.assets)[0];
  const today = useToday();
  const holding = first ? describeHolding(first.date, today) : null;
  const annual = useMemo(() => portfolioAnnualReturn(portfolio.assets, today), [portfolio.assets, today]);

  return (
    <div className="flex flex-col gap-2">
      <div className="grid xl:grid-cols-[minmax(300px,1fr)_minmax(0,2fr)_minmax(280px,1fr)] gap-px bg-line border border-line">
        <section aria-label="สรุปพอร์ต" className="bg-surface p-5 flex flex-col gap-4">
          <div>
            <h2 className="text-[13px] font-bold text-ink-display">มูลค่าพอร์ตตอนนี้</h2>
            <p className="mt-2 text-[32px] leading-none font-black tabular-nums tracking-tight text-ink-display">{formatBaht(totals.marketValue)}</p>
            <p className="mt-2 text-[13px] text-ink-body tabular-nums">
              ต้นทุนที่ถืออยู่ <span className="font-bold text-ink-soft">{formatBaht(totals.cost)}</span>
              {holding && <span> · ถือมา {holding}</span>}
            </p>
          </div>
          <dl className="flex flex-col">
            <Row label="กำไร/ขาดทุนรวม" value={plMoney(totalPl)} valueClass={plColor(totalPl)} sub={totalPct == null ? undefined : formatSignedPct(totalPct)} note={totalPct == null ? undefined : `% เทียบเงินที่ซื้อทั้งหมด ${formatBaht(totals.bought)}`} />
            <Row small label="ยังไม่ขาย" value={plMoney(totals.unrealized)} valueClass={plColor(totals.unrealized)} />
            <Row small label="ขายแล้ว" value={plMoney(totals.realized)} valueClass={plColor(totals.realized)} />
            {annual.days > 0 && (
              annual.rate == null
                ? <Row label="ผลตอบแทนเฉลี่ยต่อปี" value="–" valueClass="text-ink-muted" sub={annual.days < MIN_ANNUAL_DAYS ? 'ถือยังไม่ถึง 1 ปี' : undefined} />
                : <Row label="ผลตอบแทนเฉลี่ยต่อปี" value={formatSignedPct(annual.rate * 100)} valueClass={plColor(annual.rate)} />
            )}
          </dl>
          {generalSavings !== 0 && (
            <dl className="flex flex-col">
              <Row small label="เงินออมทั่วไป (ไม่ผูกสินทรัพย์ ไม่มีมูลค่าตลาด)" value={`${formatBaht(generalSavings)}`} valueClass="text-ink-soft" />
              <Row small label="รวมพอร์ตและเงินออมทั่วไป" value={`${formatBaht(totals.marketValue + generalSavings)}`} />
            </dl>
          )}
          {totals.unrealized < 0 && (
            <p className="text-[11px] text-ink-muted">สินทรัพย์ที่ถืออยู่มีมูลค่ารวมต่ำกว่าต้นทุน ราคาขึ้นลงเป็นเรื่องปกติของการลงทุนระยะยาว</p>
          )}
        </section>

        <section aria-label="เงินที่ลงไปเทียบมูลค่าตอนนี้" className="bg-surface flex flex-col">
          <CostVsValue portfolio={portfolio} />
        </section>

        <section aria-label="สัดส่วนพอร์ต" className="bg-surface p-5 flex flex-col">
          <AllocationPanel portfolio={portfolio} />
        </section>
      </div>

      {totals.unpricedCount > 0 && (
        <p className="text-[11px] text-warn">
          {totals.unpricedCount} สินทรัพย์ยังไม่มีราคา (ต้นทุน {formatBaht(totals.unpricedCost)}) จึงไม่รวมในมูลค่าและกำไร/ขาดทุนด้านบน — กรอกราคาเองในแถวนั้นได้
        </p>
      )}
    </div>
  );
});

export default PortfolioSummary;
