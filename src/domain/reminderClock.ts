import { isDateOnly } from './calendar/dateOnly';

export function validReminderClock(value: string): boolean { return /^([01]\d|2[0-3]):[0-5]\d$/.test(value); }
function parts(at: number, timezone: string) {
  const values = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23' }).formatToParts(at);
  const read = (kind: string) => Number(values.find(p => p.type === kind)?.value);
  return { year:read('year'),month:read('month'),day:read('day'),hour:read('hour'),minute:read('minute'),second:read('second') };
}
export function reminderLocalDate(at: number, timezone: string): string {
  const p = parts(at, timezone); return `${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`;
}
/** Resolve a wall time on its actual date; skip DST gaps and prefer the first overlap. */
export function reminderInstant(date: string, time: string, timezone: string): number | null {
  if (!isDateOnly(date) || !validReminderClock(time)) throw new Error('Invalid reminder date or time.');
  const [year,month,day] = date.split('-').map(Number), [hour,minute] = time.split(':').map(Number);
  const wall = Date.UTC(year,month-1,day,hour,minute); let guess = wall;
  for (let i=0;i<5;i++) { const p=parts(guess,timezone); const observed=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second); const difference=wall-observed; if (!difference) break; guess+=difference; }
  const matches = (at:number) => { const p=parts(at,timezone);return p.year===year&&p.month===month&&p.day===day&&p.hour===hour&&p.minute===minute; };
  const candidates = [-120,-90,-60,-30,0,30,60,90,120].map(m=>guess+m*60000).filter(matches);
  return candidates.length ? Math.min(...candidates) : null;
}
