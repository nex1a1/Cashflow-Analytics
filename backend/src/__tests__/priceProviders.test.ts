import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseThaiGold, parseThaiGoldTime, parseYahoo, parseCoinGecko, fetchPrice } from '../services/priceProviders';

describe('priceProviders parsers', () => {
  const gold = { status: 'success', response: { price: { gold: { buy: '65,021.24', sell: '67,350.00' }, gold_bar: { buy: '66,350.00', sell: '66,550.00' } } } };

  it('ทองแท่ง/รูปพรรณ ใช้ราคารับซื้อ และตัดเครื่องหมายจุลภาค', () => {
    expect(parseThaiGold(gold, 'gold_bar')).toBe(66350);
    expect(parseThaiGold(gold, 'gold_ornament')).toBe(65021.24);
  });

  it('อ่านราคาและสกุลเงินจาก Yahoo', () => {
    const y = { chart: { result: [{ meta: { symbol: 'AAPL', currency: 'USD', regularMarketPrice: 329.4, regularMarketTime: 1798135202 } }] } };
    expect(parseYahoo(y)).toEqual({ price: 329.4, currency: 'USD', marketAt: '2026-12-24T18:00:02.000Z' });
  });

  it('อ่านราคาบาทจาก CoinGecko', () => {
    expect(parseCoinGecko({ bitcoin: { thb: 2813092 } }, 'bitcoin')).toEqual({ price: 2813092, marketAt: null });
  });

  it('เวลาราคาทอง: วันที่ พ.ศ. เวลาไทย → ISO · อ่านไม่ออก = null ไม่ทำให้ราคาใช้ไม่ได้', () => {
    const at = (update_date: string, update_time: string) => parseThaiGoldTime({ response: { update_date, update_time } });
    expect(at('26/12/2569', 'เวลา 09:08 น. (ครั้งที่ 1)')).toBe('2026-12-26T02:08:00.000Z');
    expect(at('', '')).toBeNull();
    expect(at('99/99/2569', '09:08')).toBeNull();
    expect(parseThaiGoldTime({})).toBeNull();
  });

  it('response ผิดรูปแบบ = throw (ผู้เรียกจะใช้ราคาแคช)', () => {
    expect(() => parseThaiGold({}, 'gold_bar')).toThrow();
    expect(() => parseYahoo({ chart: { result: null } })).toThrow();
    expect(() => parseCoinGecko({}, 'bitcoin')).toThrow();
  });
});

describe('fetchPrice เมื่อออฟไลน์', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('เน็ตหลุด → error ภาษาไทย ไม่ใช่ "fetch failed"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(fetchPrice('gold_bar', null)).rejects.toThrow('เชื่อมต่ออินเทอร์เน็ตไม่ได้');
  });

  it('chnwt ล่ม (500) → ใช้ฮั่วเซงเฮงสำรอง; ล่มทั้งคู่ → throw error ของแหล่งหลัก', async () => {
    const hsh = [
      { GoldType: 'HSH', GoldCode: '96.50', Buy: '66,140' },
      { GoldType: 'REF', GoldCode: '96.50', Buy: '66,200', TimeUpdate: '2026-12-26T09:10:17' },
      { GoldType: 'JEWEL', GoldCode: '96.50', Buy: '64,869.64' },
    ];
    const respond = (hshOk: boolean) =>
      vi.fn(async (url: string) =>
        url.includes('huasengheng') && hshOk
          ? ({ ok: true, json: async () => hsh } as Response)
          : ({ ok: false, status: 500 } as Response),
      );
    vi.stubGlobal('fetch', respond(true));
    expect(await fetchPrice('gold_bar', null)).toMatchObject({ price: 66200, marketAt: '2026-12-26T02:10:17.000Z' });
    expect(await fetchPrice('gold_ornament', null)).toMatchObject({ price: 64869.64, marketAt: null });
    vi.stubGlobal('fetch', respond(false));
    await expect(fetchPrice('gold_bar', null)).rejects.toThrow('HTTP 500');
  });

  it('แหล่งราคาตอบช้าจน timeout → บอกว่าตอบช้า', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Object.assign(new Error('timeout'), { name: 'TimeoutError' })));
    await expect(fetchPrice('us_stock', 'AAPL')).rejects.toThrow('แหล่งราคาตอบช้าเกินไป');
  });
});
