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
  /** user-picked #RRGGBB for the icon box and the timeline; null = neutral */
  color: string | null;
  note: string | null;
  pinned: boolean;
  /**
   * a job due every N months after `date`, the last time it was done (repeat is 'none'). Unlike a repeating event it
   * never rolls on by itself: past its due date it stays overdue until it is marked done. null for every other kind
   */
  everyMonths: number | null;
  /** last day of a range that starts on `date` (repeat 'none' or 'yearly' only); null = a single day */
  endDate: string | null;
  /** rounds of a repeating event that end by this day are done, so the next one is counted; null = none marked */
  doneThrough: string | null;
  /** a repeating event that has to be acted on (pay a card, renew a tax), so its rounds can be marked done; a birthday just passes */
  isTask: boolean;
}

export interface CountdownStatus {
  /**
   * the date being counted to: the anchor, or the next round of a repeating event (today counts as "next").
   * A range counts to its first day, then to its last day once it has started
   */
  target: string;
  /** days from today to target: > 0 upcoming, 0 today, < 0 already passed (a one-off event, or an overdue every-N-months job) */
  days: number;
  /** which round target is for a repeating event (anchor = 0, so a 3rd anniversary is 3); null for 'none' */
  round: number | null;
  /** the round of a range being counted, and whether today is inside it; absent for a single day */
  span?: { start: string; end: string; open: boolean };
  /** the current round was marked done early, so a later one is being counted; absent otherwise */
  skipped?: true;
}

const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const utc = (iso: string) => { const [y, m, d] = parts(iso); return Date.UTC(y, m - 1, d); };
const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-based

/** whole days from a to b (negative when b is earlier) */
export const daysBetween = (a: string, b: string): number => Math.round((utc(b) - utc(a)) / 86_400_000);

const nextDay = (iso: string) => new Date(utc(iso) + 86_400_000).toISOString().slice(0, 10);

/** anchor + n months, the day clamped to the month's end and always taken from the anchor (31 Jan → 28/29 Feb → 31 Mar) */
export const addMonthsClamped = (anchor: string, n: number): string => {
  const [y, m, d] = parts(anchor);
  const total = (m - 1) + n;
  const ny = y + Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12 + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
};

type Schedule = Pick<CountdownEvent, 'date' | 'repeat' | 'everyMonths' | 'endDate' | 'doneThrough'>;

/** a range rolls on to next year only after its last day, so it is still counted while it runs (also across New Year). Rounds over before `from` are left behind. */
const rangeStatus = (date: string, endDate: string, yearly: boolean, today: string, from: string): CountdownStatus => {
  let round = yearly ? Math.max(0, parts(from)[0] - parts(endDate)[0]) : 0;
  if (yearly && addMonthsClamped(endDate, round * 12) < from) round += 1;
  const start = addMonthsClamped(date, round * 12);
  const end = addMonthsClamped(endDate, round * 12);
  const target = today < start ? start : end;
  return { target, days: daysBetween(today, target), round: yearly ? round : null, span: { start, end, open: start <= today && today <= end } };
};

/** why a range can't be saved, in Thai; null when it is fine */
export const rangeProblem = (date: string, endDate: string, yearly: boolean): string | null => {
  if (endDate <= date) return 'วันสิ้นสุดต้องอยู่หลังวันเริ่ม';
  if (yearly && endDate >= addMonthsClamped(date, 12)) return 'ช่วงที่ซ้ำทุกปีต้องสั้นกว่า 1 ปี';
  return null;
};

/** where the event stands, looking for its next round on or after `from` */
const statusFrom = (e: Schedule, today: string, from: string): CountdownStatus => {
  if (e.everyMonths) {
    const target = addMonthsClamped(e.date, e.everyMonths);
    return { target, days: daysBetween(today, target), round: null };
  }
  if (e.endDate) return rangeStatus(e.date, e.endDate, e.repeat === 'yearly', today, from);
  if (e.repeat === 'none' || e.date >= from) {
    return { target: e.date, days: daysBetween(today, e.date), round: e.repeat === 'none' ? null : 0 };
  }
  const step = e.repeat === 'yearly' ? 12 : 1;
  const [ay, am] = parts(e.date);
  const [ty, tm] = parts(from);
  // start at the round that falls in that month (or year) and step forward once if it is already behind us
  let round = Math.max(1, Math.floor(((ty - ay) * 12 + (tm - am)) / step));
  let target = addMonthsClamped(e.date, round * step);
  if (target < from) { round += 1; target = addMonthsClamped(e.date, round * step); }
  return { target, days: daysBetween(today, target), round };
};

/** where the event stands on `today`; a round marked done early is passed over */
export const countdownStatus = (e: Schedule, today: string): CountdownStatus =>
  e.repeat !== 'none' && e.doneThrough && e.doneThrough >= today
    ? { ...statusFrom(e, today, nextDay(e.doneThrough)), skipped: true }
    : statusFrom(e, today, today);

/**
 * what "ทำแล้ว" changes: a job was last done today, a repeating event is done with the round being counted.
 * null when there is nothing to mark: a one-off day, an event that just passes, a job done today, or a round already marked
 */
export const markedDone = ({ event, status }: CountdownRow, today: string): Partial<CountdownEvent> | null => {
  if (event.everyMonths) return event.date === today ? null : { date: today };
  if (event.repeat === 'none' || !event.isTask || status.skipped) return null;
  return { doneThrough: status.span?.end ?? status.target };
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

/** "7 ปี 2 เดือน" beside a day count too big to picture: whole months only, "" when under three months apart */
export const roughSpan = (a: string, b: string): string => {
  const { years, months } = spanBetween(a, b);
  if (!years && months < 3) return '';
  return [years && `${years} ปี`, months && `${months} เดือน`].filter(Boolean).join(' ');
};

export interface CountdownRow { event: CountdownEvent; status: CountdownStatus }

/** a job past its due date: a problem to act on, unlike a one-off day that simply went by */
export const isOverdue = ({ event, status }: CountdownRow) => !!event.everyMonths && status.days < 0;

/** a range that is running today */
export const isOpen = ({ status }: CountdownRow) => !!status.span?.open;

/** the furthest the timeline can look ahead, in months (the least is 1) */
export const MAX_HORIZON = 120;
export const DEFAULT_HORIZON = 12;

/** "9 เดือน" / "1 ปี 6 เดือน" */
export const monthsLabel = (months: number): string =>
  [months >= 12 && `${Math.floor(months / 12)} ปี`, months % 12 && `${months % 12} เดือน`].filter(Boolean).join(' ');

/** days the timeline covers when it looks `months` ahead; anything later is listed apart */
export const horizonDays = (today: string, months: number) => daysBetween(today, addMonthsClamped(today, months));

/**
 * Every event in exactly one list: pinned ones first whatever their state, then overdue jobs (longest overdue first),
 * the days on the timeline and beyond it (nearest first), and past days (most recent first).
 */
export const groupCountdowns = (events: CountdownEvent[], today: string, horizon: number) => {
  const byDays = (sign: 1 | -1) => (x: CountdownRow, y: CountdownRow) =>
    sign * (x.status.days - y.status.days) || x.event.title.localeCompare(y.event.title, 'th');
  const all = events.map((event): CountdownRow => ({ event, status: countdownStatus(event, today) }));
  const rows = all.filter(r => !r.event.pinned);
  return {
    pinned: all.filter(r => r.event.pinned).sort(byDays(1)),
    overdue: rows.filter(isOverdue).sort(byDays(1)),
    soon: rows.filter(r => r.status.days >= 0 && (r.status.days <= horizon || isOpen(r))).sort(byDays(1)),
    far: rows.filter(r => r.status.days > horizon && !isOpen(r)).sort(byDays(1)),
    past: rows.filter(r => r.status.days < 0 && !isOverdue(r)).sort(byDays(-1)),
  };
};
export type CountdownGroups = ReturnType<typeof groupCountdowns>;

/**
 * every date the event lands on from today up to `horizon` days ahead (monthly events land several times; an
 * every-N-months job only once, since the round after that depends on when it gets done)
 */
export const occurrencesWithin = (e: Schedule, today: string, horizon: number): string[] => {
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

/** every round of a range that touches the next `horizon` days (a one-off range has one) */
export const rangesWithin = (e: Schedule, today: string, horizon: number): { start: string; end: string }[] => {
  const { span, round, days } = countdownStatus(e, today);
  if (!span || days < 0) return [];
  const out: { start: string; end: string }[] = [];
  for (let r = round ?? 0; ; r++) {
    const start = addMonthsClamped(e.date, r * 12);
    if (daysBetween(today, start) > horizon) break;
    out.push({ start, end: addMonthsClamped(e.endDate!, r * 12) });
    if (e.repeat !== 'yearly') break;
  }
  return out;
};
