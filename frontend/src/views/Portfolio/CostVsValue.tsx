import { memo, useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import '@/utils/chartSetup';
import { Portfolio } from '@/types';
import { tc } from '@/constants/theme';
import { formatThaiDateShort, formatBaht, formatBahtShort } from '@/utils/formatters';
import { AnalysisTabHeader } from '@/views/Dashboard/components/SummaryCards/Strategic/SummaryStrategic';
import { buildValueSeries, CHART_RANGES, ChartRange, gainChange, sliceRange } from './portfolioCharts';
import { formatSignedPct, plColor } from './portfolioHelpers';
import useToday from '@/hooks/useToday';

const baht = (n: number) => `${formatBaht(n)}`;
const signedBaht = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatBaht(Math.abs(n))}`;
// สีเดียวกับตัวเลขกำไร/ขาดทุนทั้งหน้า (plColor): กำไร = เขียว, ขาดทุนหรือเท่าทุน = ขาวนวล
const gainBar = (n: number) => (n > 0 ? 'bg-income' : 'bg-ink-soft');

interface BarProps { label: string; value: number | null; max: number; barClass: string; textClass?: string }

/** แท่งเดียว: ความยาว = สัดส่วนต่อแท่งที่ยาวที่สุด, ตัวเลขอยู่ท้ายแท่ง */
function Bar({ label, value, max, barClass, textClass = 'text-ink-body' }: BarProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[56px] shrink-0 text-[11px] text-ink-muted">{label}</span>
      <div className="flex-1 h-3 bg-canvas">
        {value != null && <div className={`h-full ${barClass}`} style={{ width: `${Math.max((value / max) * 100, 1)}%` }} />}
      </div>
      <span className={`w-[92px] shrink-0 text-right font-mono tabular-nums text-[12px] ${textClass}`}>{value == null ? 'ยังไม่มีราคา' : formatBaht(value)}</span>
    </div>
  );
}

const TABS = [
  { id: 'history', label: 'มูลค่าตามเวลา' },
  { id: 'assets', label: 'รายสินทรัพย์' },
] as const;
type TabId = typeof TABS[number]['id'];

const axisTick = { color: tc('ink-muted'), font: { size: 11 } };
const moneyTick = (v: string | number) => formatBahtShort(Number(v));

const dayNum = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;
const dayIso = (n: number) => new Date(Math.round(n) * 86_400_000).toISOString().slice(0, 10);
/** แกน X เป็นจำนวนวันจริง: ช่วงห่างบนแกน = ช่วงห่างของวัน */
const dayAxis: NonNullable<ChartOptions<'line'>['scales']>['x'] = { type: 'linear', ticks: { ...axisTick, maxTicksLimit: 8, precision: 0, includeBounds: false, callback: v => formatThaiDateShort(dayIso(Number(v))) }, grid: { display: false } };

const LegendKey = ({ label, dashed = false }: { label: string; dashed?: boolean }) => (
  <span className="flex items-center gap-1.5">
    <svg width="18" height="2" aria-hidden="true"><line x1="0" y1="1" x2="18" y2="1" stroke={tc(dashed ? 'ink-muted' : 'ink-display')} strokeWidth="2" strokeDasharray={dashed ? '4 3' : undefined} /></svg>
    {label}
  </span>
);

/**
 * มูลค่าพอร์ตเทียบเงินลงทุนสุทธิตามเวลา จากที่ระบบจดไว้วันละครั้ง (ตอนเปิดแอป/ดึงราคา/กรอกราคา) + จุดของวันนี้จากตัวเลขสด
 * แกน X เป็นจำนวนวันจริง (ไม่ใช่ลำดับจุด) วันที่ไม่ได้เปิดแอปจะเป็นช่วงห่างบนแกน ไม่ถูกบีบให้ชิดกัน
 */
function HistoryChart({ portfolio, range, onRange }: { portfolio: Portfolio; range: ChartRange; onRange: (r: ChartRange) => void }) {
  const today = useToday();
  const full = useMemo(() => buildValueSeries(portfolio, today), [portfolio, today]);
  const sliced = sliceRange(full, range, today);
  const active: ChartRange = sliced ? range : 'all';
  const series = sliced ?? full;
  const recorded = series.filter(p => p.value != null).length;
  if (recorded < 2) {
    return (
      <p className="m-auto max-w-sm text-center text-xs text-ink-muted">
        ระบบจดมูลค่าพอร์ตวันละครั้งเมื่อเปิดแอปหรือดึงราคา กราฟจะขึ้นเมื่อมีข้อมูลอย่างน้อย 2 วัน (ตอนนี้มี {recorded} วัน)
      </p>
    );
  }
  const data = {
    datasets: [
      {
        label: 'มูลค่า', data: series.map(p => ({ x: dayNum(p.date), y: p.value })), borderColor: tc('ink-display'), backgroundColor: tc('ink-display'),
        borderWidth: 2, pointRadius: recorded > 24 ? 0 : 3, spanGaps: true, fill: { target: 1, above: tc('income', 0.16), below: tc('ink-soft', 0.1) },
      },
      { label: 'เงินลงทุน', data: series.map(p => ({ x: dayNum(p.date), y: p.invested })), borderColor: tc('ink-muted'), backgroundColor: tc('ink-muted'), borderDash: [4, 4], borderWidth: 1.5, pointRadius: 0, stepped: true as const },
    ],
  };
  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: tc('surface'), borderColor: tc('line'), borderWidth: 1, cornerRadius: 0, padding: 8,
        titleColor: tc('ink-display'), bodyColor: tc('gray-300'),
        callbacks: {
          title: items => formatThaiDateShort(dayIso(items[0].parsed.x as number)),
          label: c => ` ${c.dataset.label}: ${formatBaht(c.parsed.y as number)}`,
        },
      },
    },
    scales: {
      x: { ...dayAxis, min: dayNum(series[0].date), max: dayNum(today) },
      y: { ticks: { ...axisTick, maxTicksLimit: 6, callback: moneyTick }, grid: { color: tc('line') } },
    },
  };
  const last = series[series.length - 1];
  const change = gainChange(series);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-ink-body">
          {change != null && (
            <>
              กำไร/ขาดทุนเปลี่ยนไป <span className={`font-bold tabular-nums ${plColor(change)}`}>{signedBaht(change)}</span>
              <span className="text-[11px] text-ink-muted"> ตั้งแต่ {formatThaiDateShort(series[0].date)}</span>
            </>
          )}
        </p>
        <div role="group" aria-label="ช่วงเวลาของกราฟ" className="flex shrink-0 border border-line">
          {CHART_RANGES.map(r => {
            const available = sliceRange(full, r.id, today) != null;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active === r.id}
                disabled={!available}
                title={available ? undefined : `ยังมีประวัติไม่ถึง ${r.label}`}
                onClick={() => onRange(r.id)}
                className={`px-2 py-1 text-[11px] font-bold disabled:opacity-40 ${active === r.id ? 'bg-surface-elevated text-ink-display' : 'text-ink-muted enabled:hover:text-ink-display'}`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-4 text-[11px] text-ink-body">
        <LegendKey label="มูลค่าพอร์ต" />
        <LegendKey label="เงินลงทุนสุทธิ (ซื้อ − ขาย)" dashed />
      </div>
      <div className="relative flex-1 min-h-[200px]" role="img" aria-label={`มูลค่าพอร์ตตามเวลา ล่าสุด ${formatBaht(last.value ?? 0)} เงินลงทุนสุทธิ ${formatBaht(last.invested)}`}>
        <Line data={data} options={options} />
      </div>
    </>
  );
}

const SUBTITLE: Record<TabId, string> = {
  history: 'ช่องว่างระหว่างสองเส้น = กำไร/ขาดทุน รวมที่ขายแล้ว (เขียว = กำไร) ไม่นับเงินที่ซื้อเพิ่ม/ขายออก',
  assets: 'แท่งเทา = เงินที่ลงไป · แท่งสี = มูลค่าตอนนี้ (เขียว = กำไร, ขาว = ขาดทุนหรือเท่าทุน)',
};

/** ลงเงินไปเท่าไร เทียบกับตอนนี้มีค่าเท่าไร — ทั้งพอร์ตตามเวลา / แยกรายสินทรัพย์ */
const CostVsValue = memo(function CostVsValue({ portfolio }: { portfolio: Portfolio }) {
  const [tab, setTab] = useState<TabId>('history');
  const [range, setRange] = useState<ChartRange>('all'); // อยู่ที่นี่ สลับแท็บแล้วช่วงที่เลือกไม่หาย
  const rows = useMemo(
    () => portfolio.assets
      .filter(a => a.units > 0)
      .map(a => ({ id: a.id, name: a.name, cost: a.cost, value: a.marketValue }))
      .sort((a, b) => (b.value ?? b.cost) - (a.value ?? a.cost)),
    [portfolio.assets],
  );
  const max = Math.max(1, ...rows.map(r => Math.max(r.cost, r.value ?? 0)));

  if (rows.length === 0) return <p className="m-auto p-5 text-xs text-ink-muted">ยังไม่มีสินทรัพย์ที่ถืออยู่</p>;

  return (
    <div className="flex flex-col h-full min-h-[240px]">
      <AnalysisTabHeader activeTab={tab} tabs={TABS} onChange={setTab} />
      <div className="flex flex-col p-5 flex-1 min-h-0">
        <h2 className="text-[13px] font-bold text-ink-display">ลงเงินไปเท่าไร ตอนนี้มีค่าเท่าไร</h2>
        {/* สองแท็บซ้อนช่องเดียวกัน: กราฟเป็นตัวกำหนดความสูง รายสินทรัพย์ลอยทับและเลื่อนในตัวเองเมื่อมีหลายตัว ความสูงจึงไม่เด้งตอนสลับ */}
        <div className="relative flex-1 min-h-[280px] mt-0.5 flex flex-col">
          <div className={`flex-1 flex flex-col gap-3 ${tab === 'history' ? '' : 'invisible'}`}>
            <p className="text-[11px] text-ink-muted">{SUBTITLE.history}</p>
            <HistoryChart portfolio={portfolio} range={range} onRange={setRange} />
          </div>
          <div className={`absolute inset-0 flex flex-col gap-3 ${tab === 'assets' ? '' : 'invisible'}`}>
            <p className="text-[11px] text-ink-muted">{SUBTITLE.assets}</p>
            <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto">
              {rows.map(r => {
                const gain = r.value == null ? 0 : r.value - r.cost;
                const pct = r.value == null || r.cost <= 0 ? null : (gain / r.cost) * 100;
                return (
                  <div key={r.id} className="flex flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13px] font-bold text-ink-display truncate">{r.name}</span>
                      {r.value != null && (
                        <span className={`text-[12px] font-bold font-mono tabular-nums ${plColor(gain)}`}>
                          {signedBaht(gain)}{pct != null && ` (${formatSignedPct(pct, 1)})`}
                        </span>
                      )}
                    </div>
                    <Bar label="ลงไป" value={r.cost} max={max} barClass="bg-ink-muted" />
                    <Bar label="ตอนนี้" value={r.value} max={max} barClass={gainBar(gain)} textClass="text-ink-display font-bold" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default CostVsValue;
