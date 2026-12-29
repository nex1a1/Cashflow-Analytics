import { describe, it, expect } from 'vitest';
import { getMainChartTitle, updateActiveCategories, getDatasetIndicatorStyle } from '../helpers';
import { tc } from '@/constants/theme';

describe('MainChart helpers', () => {
  describe('getMainChartTitle', () => {
    it('returns correct titles for various view modes', () => {
      expect(getMainChartTitle('multiples')).toBe('Category Trends');
      expect(getMainChartTitle('bar', 'combo', false)).toBe('Cashflow Analysis');
      expect(getMainChartTitle('bar', 'combo', true)).toBe('Expense Breakdown');
    });
  });

  describe('getMainChartTitle — the remaining views', () => {
    it('names each series type, and a breakdown beats the series type', () => {
      expect(getMainChartTitle('bar', 'daily-expense', false)).toBe('Daily Expense');
      expect(getMainChartTitle('bar', 'bar', false)).toBe('Trend Comparison');
      expect(getMainChartTitle('bar', undefined, false)).toBe('Expense by Category');
      expect(getMainChartTitle('bar', 'daily-expense', true)).toBe('Expense Breakdown');
    });
  });

  describe('updateActiveCategories (legend click)', () => {
    const all = ['ข้าว', 'บันเทิง', 'จิปาถะ'];

    it('from ALL, clicking one switches it off and keeps the rest', () => {
      expect(updateActiveCategories('ข้าว', ['ALL'], all)).toEqual(['บันเทิง', 'จิปาถะ']);
    });

    it('clicking an unselected one adds it', () => {
      expect(updateActiveCategories('จิปาถะ', ['ข้าว'], all)).toEqual(['ข้าว', 'จิปาถะ']);
    });

    it('selecting the last missing one means ALL again', () => {
      expect(updateActiveCategories('จิปาถะ', ['ข้าว', 'บันเทิง'], all)).toEqual(['ALL']);
    });

    it('switching off the last selected one also means ALL (an empty chart is never a state)', () => {
      expect(updateActiveCategories('ข้าว', ['ข้าว'], all)).toEqual(['ALL']);
    });

    it('does not change the list it was given', () => {
      const active = ['ข้าว'];
      updateActiveCategories('บันเทิง', active, all);
      expect(active).toEqual(['ข้าว']);
    });
  });

  describe('getDatasetIndicatorStyle (legend swatch)', () => {
    it('a line is a wide thin bar in its line colour; a bar is a square in its fill colour', () => {
      expect(getDatasetIndicatorStyle({ type: 'line', borderColor: '#111111', backgroundColor: '#222222' } as any)).toEqual({ width: 16, height: 3, backgroundColor: '#111111' });
      expect(getDatasetIndicatorStyle({ type: 'bar', borderColor: '#111111', backgroundColor: '#222222' } as any)).toEqual({ width: 10, height: 10, backgroundColor: '#222222' });
    });

    it('falls back to the other colour, then to the muted colour', () => {
      expect(getDatasetIndicatorStyle({ type: 'line', backgroundColor: '#222222' } as any).backgroundColor).toBe('#222222');
      expect(getDatasetIndicatorStyle({ type: 'bar', borderColor: '#111111' } as any).backgroundColor).toBe('#111111');
      expect(getDatasetIndicatorStyle({ type: 'bar' } as any).backgroundColor).toBe(tc('ink-muted'));
    });
  });
});
