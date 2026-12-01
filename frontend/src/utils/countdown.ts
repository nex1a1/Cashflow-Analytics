// Pure date maths for the นับวัน tab (Days-Matter style countdowns and "days since").
// Everything works on ISO YYYY-MM-DD strings; day counts use UTC midnights so no local-clock or DST drift sneaks in.

export type CountdownRepeat = 'none' | 'monthly' | 'yearly';

export interface CountdownEvent {
  id: string;
  title: string;
  /** the anchor date: the expiry / renewal / event day, or the first one of a repeating series */
  date: string;
  repeat: CountdownRepeat;
  icon: string | null;
  /** user-picked #RRGGBB for the icon box and row stripe; null = neutral */
  color: string | null;
  note: string | null;
  pinned: boolean;
}

export interface CountdownStatus {
  /** the date being counted to: the anchor, or the next round of a repeating event (today counts as "next") */
  target: string;
  /** days from today to target: > 0 upcoming, 0 today, < 0 already passed (only a non-repeating event can be < 0) */
  days: number;
  /** which round target is for a repeating event (anchor = 0, so a 3rd anniversary is 3); null for 'none' */
  round: number | null;
}

const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const utc = (iso: string) => { const [y, m, d] = parts(iso); return Date.UTC(y, m - 1, d); };
const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-based

/** whole days from a to b (negative when b is earlier) */
export const daysBetween = (a: string, b: string): number => Math.round((utc(b) - utc(a)) / 86_400_000);

/** anchor + n months, the day clamped to the month's end and always taken from the anchor (31 Jan → 28/29 Feb → 31 Mar) */
export const addMonthsClamped = (anchor: string, n: number): string => {
  const [y, m, d] = parts(anchor);
  const total = (m - 1) + n;
  const ny = y + Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12 + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
};

/** where the event stands on `today` */
export const countdownStatus = (e: Pick<CountdownEvent, 'date' | 'repeat'>, today: string): CountdownStatus => {
  if (e.repeat === 'none' || e.date >= today) {
    return { target: e.date, days: daysBetween(today, e.date), round: e.repeat === 'none' ? null : 0 };
  }
  const step = e.repeat === 'yearly' ? 12 : 1;
  const [ay, am] = parts(e.date);
  const [ty, tm] = parts(today);
  // start at the round that falls in today's month (or year) and step forward once if it is already behind us
  let round = Math.max(1, Math.floor(((ty - ay) * 12 + (tm - am)) / step));
  let target = addMonthsClamped(e.date, round * step);
  if (target < today) { round += 1; target = addMonthsClamped(e.date, round * step); }
  return { target, days: daysBetween(today, target), round };
};

/** calendar span between two dates as years / months / days (earlier date first; order does not matter) */
export const spanBetween = (a: string, b: string): { years: number; months: number; days: number } => {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  let months = (ty - fy) * 12 + (tm - fm);
  if (td < fd && addMonthsClamped(from, months) > to) months -= 1;
  const days = daysBetween(addMonthsClamped(from, months), to);
  return { years: Math.floor(months / 12), months: months % 12, days };
};

/** "1 ปี 2 เดือน 5 วัน" — parts that are zero are left out; same day gives "" */
export const formatSpan = (a: string, b: string): string => {
  const { years, months, days } = spanBetween(a, b);
  return [years && `${years} ปี`, months && `${months} เดือน`, days && `${days} วัน`].filter(Boolean).join(' ');
};

export interface CountdownRow { event: CountdownEvent; status: CountdownStatus }

/**
 * Upcoming (today first, then the nearest) and past (most recent first) lists, plus the featured event:
 * the nearest pinned one if any is pinned, else the nearest upcoming, else the most recent past.
 */
export const groupCountdowns = (events: CountdownEvent[], today: string) => {
  const rows = events.map(event => ({ event, status: countdownStatus(event, today) }));
  const upcoming = rows.filter(r => r.status.days >= 0).sort((x, y) => x.status.days - y.status.days || x.event.title.localeCompare(y.event.title, 'th'));
  const past = rows.filter(r => r.status.days < 0).sort((x, y) => y.status.days - x.status.days || x.event.title.localeCompare(y.event.title, 'th'));
  const pinned = [...upcoming, ...past].find(r => r.event.pinned);
  return { upcoming, past, featured: pinned ?? upcoming[0] ?? past[0] ?? null };
};

/**
 * How far through the current round a repeating event is (0 just after the previous round, 1 on the day).
 * null when there is no previous round to measure from: a one-off event, or a series whose anchor is still ahead.
 */
export const cycleProgress = (e: Pick<CountdownEvent, 'date' | 'repeat'>, today: string): number | null => {
  const { target, days, round } = countdownStatus(e, today);
  if (e.repeat === 'none' || !round) return null;
  const prev = addMonthsClamped(e.date, (round - 1) * (e.repeat === 'yearly' ? 12 : 1));
  const length = daysBetween(prev, target);
  return length > 0 ? 1 - days / length : 1;
};

/** every date the event lands on from today up to `horizon` days ahead (monthly events land several times) */
export const occurrencesWithin = (e: Pick<CountdownEvent, 'date' | 'repeat'>, today: string, horizon: number): string[] => {
  const first = countdownStatus(e, today);
  if (first.days < 0 || first.days > horizon) return [];
  if (e.repeat === 'none') return [first.target];
  const step = e.repeat === 'yearly' ? 12 : 1;
  const out: string[] = [];
  for (let r = first.round ?? 0; ; r++) {
    const d = addMonthsClamped(e.date, r * step);
    if (daysBetween(today, d) > horizon) break;
    out.push(d);
  }
  return out;
};
