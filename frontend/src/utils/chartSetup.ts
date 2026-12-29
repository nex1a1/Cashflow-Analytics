// Chart.js is only drawn by the full-mode Dashboard and the Portfolio tab: they import this module, so Chart.js
// stays out of the entry bundle (the Lite overview never loads it).
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement,
  LineElement, Title, Tooltip, Legend, ArcElement, Filler, defaults,
  LineController, BarController, DoughnutController
} from 'chart.js';
import { SankeyController, Flow } from 'chartjs-chart-sankey';
import { tc } from '@/constants/theme';

ChartJS.register(
  CategoryScale, LinearScale, BarElement, PointElement, LineElement,
  LineController, BarController, DoughnutController, Title, Tooltip, Legend, ArcElement, Filler,
  SankeyController, Flow
);

/** Chart.js holds a resize back while a chart animates and only applies it on the next draw. One that lands on the
 *  last frame gets no draw, so the chart kept its old width and could cover the panel beside it. */
ChartJS.register({
  id: 'applyHeldResize',
  afterRender(chart) {
    if ((chart as unknown as { _resizeBeforeDraw?: object | null })._resizeBeforeDraw) chart.draw();
  },
});

defaults.font.family = "'Inter', 'Bai Jamjuree', sans-serif";
defaults.color = tc('ink-body');
defaults.borderColor = tc('line');
// Short grow-in for every chart (Chart.js default is 1s); none when the OS asks for reduced motion.
defaults.set('animation', {
  duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 450,
  easing: 'easeOutQuart',
});
