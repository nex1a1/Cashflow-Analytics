import { useState } from 'react';
import type { ChartData, ChartOptions, ChartType } from 'chart.js';
import { Inbox, Network } from 'lucide-react';
import { Chart } from 'react-chartjs-2';
import '@/utils/chartSetup';
import { PanelTitle } from '@/components/shared/panelParts';
import { useDashboardContext } from '../context/DashboardContext';
import { useSankeyEngine } from '../hooks/useSankeyEngine';
import { useChartOptions } from '../hooks/useChartOptions';
import { SankeyControls } from './MainChart/MainChartHeader';
import { MainChartTextAlternative } from './MainChart/MainChartTextAlternative';

const TITLE = 'เงินเข้า ไปไหนบ้าง';

/** The dashboard's lead picture: income → total cash → expense / investing / left → groups → categories, for the whole period. */
export default function SankeyPanel() {
  const { filterPeriod, getFilterLabel, showSkeleton } = useDashboardContext();
  const [sankeyMode, setSankeyMode] = useState('standard');
  const data = useSankeyEngine({ sankeyMode });
  const options = useChartOptions({ chartViewType: 'sankey', isBreakdown: false });
  // One end label per category: short with a few, taller for a year's worth, so the labels never touch.
  const links = data?.datasets[0].data ?? [];
  const sources = new Set(links.map(l => l.from));
  const ends = new Set(links.filter(l => !sources.has(l.to)).map(l => l.to)).size;
  const height = Math.min(520, Math.max(340, ends * 29 + 34));
  const label = `${TITLE} ${getFilterLabel(filterPeriod)}`;

  return (
    <section aria-label={TITLE} className="flex flex-col min-w-0 border border-line bg-canvas">
      <div className="px-3 py-0.5 min-h-[38px] border-b border-line bg-surface/80 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <PanelTitle icon={Network} title={TITLE} />
        </div>
        <SankeyControls
          sankeyMode={sankeyMode}
          setSankeyMode={setSankeyMode}
          showSkeleton={showSkeleton}
        />
      </div>
      <div className="relative m-3 flex-1" style={{ minHeight: height }}>
        {showSkeleton ? (
          <div className="absolute inset-0 animate-pulse bg-surface-elevated/40" />
        ) : !data || !links.length ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-muted">
            <Inbox className="w-10 h-10" />
            <p className="text-sm font-bold">ช่วงนี้ยังไม่มีเงินเข้าหรือออก</p>
          </div>
        ) : (
          <div className="absolute inset-0 m-fade-in">
            <Chart type={'sankey' as ChartType} data={data as unknown as ChartData} options={options as ChartOptions} aria-label={label} />
            <MainChartTextAlternative caption={label} isSankey data={data} />
          </div>
        )}
      </div>
    </section>
  );
}
