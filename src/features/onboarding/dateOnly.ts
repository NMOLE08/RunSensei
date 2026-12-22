/** Date-only helpers deliberately use local calendar parts, never UTC conversion. */
export function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function dateFromDateOnly(value: string, fallback = new Date()): Date {
  if (!isDateOnly(value)) return fallback;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year!, month! - 1, day!, 12, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? fallback : date;
}

/** Number of days in a local calendar month (monthIndex is 0-based). */
export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** Local-noon date for the given parts, clamping the day to the month (31 Jan -> 28/29 Feb). */
export function dateFromClampedParts(year: number, monthIndex: number, day: number): Date {
  const clampedDay = Math.min(Math.max(day, 1), daysInMonth(year, monthIndex));
  return new Date(year, monthIndex, clampedDay, 12, 0, 0, 0);
}

export function formatLocalDateOnly(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

/** Android sends `dismissed`; preserving the former value makes cancellation a no-op. */
export function dateAfterPickerEvent(current: string, eventType: string | undefined, selected?: Date): string {
  if (eventType !== 'set' || !selected) return current;
  return formatLocalDateOnly(selected);
}

/** Keep the three shortcuts distinct even on Sundays. Never change a draft until a runner taps. */
export function startDateOptions(now: Date) {
  const offset = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
  return [
    { label: 'Today', a11y: 'Today', date: offset(0) },
    { label: 'Tomorrow', a11y: 'Tomorrow', date: offset(1) },
    now.getDay() === 0
      ? { label: 'In a week', a11y: 'In a week', date: offset(7) }
      : { label: 'Next Mon', a11y: 'Next Monday', date: offset(8 - now.getDay()) },
  ];
}
