/**
 * ตัวดึงราคาสินทรัพย์ (บาทต่อหน่วย) — parser เป็นฟังก์ชันล้วนเพื่อทดสอบได้ แยกจาก fetch
 * แหล่งฟรีที่ไม่เป็นทางการอาจเปลี่ยนรูปแบบ/ล่มได้ → ผู้เรียกต้องจับ error แล้วใช้ราคาที่แคชไว้
 */
export type AssetKind = 'gold_bar' | 'gold_ornament' | 'us_stock' | 'th_stock' | 'crypto' | 'fund' | 'other';

/** ประเภทที่ดึงราคาอัตโนมัติได้ (กองทุน/อื่นๆ ไม่มีแหล่งฟรีที่เชื่อถือได้ → กรอกเอง) */
export const AUTO_PRICE_KINDS: ReadonlySet<AssetKind> = new Set(['gold_bar', 'gold_ornament', 'us_stock', 'th_stock', 'crypto']);

export interface FetchedPrice {
  price: number; // บาทต่อหน่วย
  source: string;
  /** เวลาของราคาตามแหล่งข้อมูล (ISO) · null = แหล่งไม่บอกหรืออ่านไม่ออก */
  marketAt: string | null;
}

const GOLD_URL = 'https://api.chnwt.dev/thai-gold-api/latest';
const GOLD_BACKUP_URL = 'https://apicheckprice.huasengheng.com/api/values/getprice/';
const yahooUrl =(symbol: string) => `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
const coinGeckoUrl = (id: string) => `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=thb&include_last_updated_at=true`;

const toNumber = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/,/g, ''));
  if (!Number.isFinite(n) || n <= 0) throw new Error(`ราคาไม่ถูกต้อง: ${String(v)}`);
  return n;
};

const isoOrNull = (ms: number): string | null => (Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null);
const fromUnix = (sec: unknown): string | null => isoOrNull(Number(sec) * 1000);

/** The parts of each source's JSON that are read. Every field may be missing: these APIs change without notice. */
type GoldPrice = { buy?: unknown };
type ThaiGoldJson = { response?: { update_date?: unknown; update_time?: unknown; price?: { gold?: GoldPrice; gold_bar?: GoldPrice } } } | null;
type HuaSengHengRow = { GoldType?: unknown; GoldCode?: unknown; Buy?: unknown; TimeUpdate?: unknown } | null;
type YahooJson = { chart?: { result?: Array<{ meta?: { regularMarketPrice?: unknown; currency?: unknown; regularMarketTime?: unknown } }> | null } } | null;
type CoinGeckoJson = Record<string, { thb?: unknown; last_updated_at?: unknown } | undefined> | null;

/** "26/12/2569" + "เวลา 09:08 น. (ครั้งที่ 1)" (เวลาไทย ปี พ.ศ.) → ISO */
export function parseThaiGoldTime(json: unknown): string | null {
  const res = (json as ThaiGoldJson)?.response;
  const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(res?.update_date ?? '').trim());
  const t = /(\d{1,2}):(\d{2})/.exec(String(res?.update_time ?? ''));
  if (!d || !t) return null;
  return isoOrNull(Date.parse(`${Number(d[3]) - 543}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}T${t[1].padStart(2, '0')}:${t[2]}:00+07:00`));
}

/** ราคา "รับซื้อ" (ร้านซื้อคืนจากเรา) ต่อ 1 บาททอง — ใกล้เคียงมูลค่าที่ขายได้จริงที่สุด */
export function parseThaiGold(json: unknown, kind: 'gold_bar' | 'gold_ornament'): number {
  const price = (json as ThaiGoldJson)?.response?.price;
  const node = kind === 'gold_bar' ? price?.gold_bar : price?.gold;
  return toNumber(node?.buy);
}

/**
 * แหล่งสำรองทอง: API ของฮั่วเซงเฮง — REF = ราคาสมาคมฯ (ทองแท่ง), JEWEL = ราคารับซื้อทองรูปพรรณของร้านเอง
 * ponytail: ทองรูปพรรณสำรองเป็นราคาร้านเดียว ไม่ใช่ราคาสมาคมฯ — ป้ายแหล่งที่มาใน price_cache บอกไว้
 */
export function parseHuaSengHeng(json: unknown, kind: 'gold_bar' | 'gold_ornament'): { price: number; marketAt: string | null } {
  const type = kind === 'gold_bar' ? 'REF' : 'JEWEL';
  const row = Array.isArray(json) ? (json as HuaSengHengRow[]).find((r) => r?.GoldType === type && r?.GoldCode === '96.50') : null;
  return { price: toNumber(row?.Buy), marketAt: isoOrNull(Date.parse(`${row?.TimeUpdate}+07:00`)) }; // เวลาไทย ไม่มี offset มาให้
}

export function parseYahoo(json: unknown): { price: number; currency: string; marketAt: string | null } {
  const meta = (json as YahooJson)?.chart?.result?.[0]?.meta;
  return { price: toNumber(meta?.regularMarketPrice), currency: String(meta?.currency ?? ''), marketAt: fromUnix(meta?.regularMarketTime) };
}

export function parseCoinGecko(json: unknown, id: string): { price: number; marketAt: string | null } {
  const coin = (json as CoinGeckoJson)?.[id];
  return { price: toNumber(coin?.thb), marketAt: fromUnix(coin?.last_updated_at) };
}

async function getJson(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (CashflowShark)', Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    // ออฟไลน์/DNS ล่ม/ตอบช้า → ข้อความไทยที่อ่านรู้เรื่อง แทน "fetch failed"
    const name = (e as { name?: string })?.name;
    throw new Error(name === 'TimeoutError' || name === 'AbortError' ? 'แหล่งราคาตอบช้าเกินไป' : 'เชื่อมต่ออินเทอร์เน็ตไม่ได้');
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function yahooThb(symbol: string): Promise<{ price: number; marketAt: string | null }> {
  const { price, currency, marketAt } = parseYahoo(await getJson(yahooUrl(symbol)));
  if (currency === 'THB') return { price, marketAt };
  if (currency !== 'USD') throw new Error(`สกุลเงินที่ไม่รองรับ: ${currency}`);
  const fx = parseYahoo(await getJson(yahooUrl('THB=X'))).price; // USD/THB
  return { price: price * fx, marketAt }; // เวลาของราคาหุ้น ไม่ใช่ของค่าเงิน
}

export async function fetchPrice(kind: AssetKind, symbol: string | null): Promise<FetchedPrice> {
  const sym = (symbol ?? '').trim();
  switch (kind) {
    case 'gold_bar':
    case 'gold_ornament':
      try {
        const json = await getJson(GOLD_URL);
        return { price: parseThaiGold(json, kind), marketAt: parseThaiGoldTime(json), source: 'สมาคมค้าทองคำ (chnwt)' };
      } catch (primaryError) {
        // chnwt ดึงต่อจากเว็บสมาคมฯ — เว็บสมาคมล่มเมื่อไหร่ chnwt ก็ตอบ 500 ตาม → ลองแหล่งสำรอง
        try {
          const quote = parseHuaSengHeng(await getJson(GOLD_BACKUP_URL), kind);
          return { ...quote, source: kind === 'gold_bar' ? 'สมาคมค้าทองคำ (ผ่านฮั่วเซงเฮง)' : 'ฮั่วเซงเฮง (รับซื้อทองรูปพรรณ)' };
        } catch {
          throw primaryError;
        }
      }
    case 'us_stock':
      if (!sym) throw new Error('ยังไม่ได้ระบุสัญลักษณ์หุ้น');
      return { ...(await yahooThb(sym.toUpperCase())), source: 'Yahoo Finance (USD→THB)' };
    case 'th_stock':
      if (!sym) throw new Error('ยังไม่ได้ระบุสัญลักษณ์หุ้น');
      return { ...(await yahooThb(/\.BK$/i.test(sym) ? sym.toUpperCase() : `${sym.toUpperCase()}.BK`)), source: 'Yahoo Finance (SET)' };
    case 'crypto':
      if (!sym) throw new Error('ยังไม่ได้ระบุ CoinGecko id (เช่น bitcoin)');
      return { ...parseCoinGecko(await getJson(coinGeckoUrl(sym.toLowerCase())), sym.toLowerCase()), source: 'CoinGecko' };
    default:
      throw new Error('ประเภทนี้ไม่มีแหล่งราคาอัตโนมัติ — กรอกราคาเอง');
  }
}
