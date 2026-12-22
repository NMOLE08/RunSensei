import { dateFromClampedParts, dateFromDateOnly, formatLocalDateOnly, isDateOnly } from '@/features/onboarding/dateOnly';

describe('onboarding date-only picker behavior', () => {
  it('formats a selected local calendar date without a UTC date shift', () => {
    const selected = new Date(2026, 10, 9, 0, 5, 0);
    expect(formatLocalDateOnly(selected)).toBe('2026-11-09');
  });

  it('clamps day 31 in February to Feb 29 in 2028 and Feb 28 in 2027', () => {
    expect(formatLocalDateOnly(dateFromClampedParts(2028, 1, 31))).toBe('2028-02-29');
    expect(formatLocalDateOnly(dateFromClampedParts(2027, 1, 31))).toBe('2027-02-28');
  });

  it('uses date-only values when reopening the picker and does not coerce invalid strings', () => {
    const parsed = dateFromDateOnly('2026-02-03');
    expect([parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate()]).toEqual([2026, 2, 3]);
    expect(isDateOnly('2026-02-03')).toBe(true);
    expect(isDateOnly('2026-2-3')).toBe(false);
  });
});
