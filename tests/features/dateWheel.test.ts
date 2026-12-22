import { dateFromClampedParts, daysInMonth } from '@/features/onboarding/dateOnly';

describe('dateFromClampedParts', () => {
  test('returns a noon Date for a valid date within month length', () => {
    const result = dateFromClampedParts(2024, 0, 15); // January 15
    expect(result.getHours()).toBe(12);
    expect(result.getDate()).toBe(15);
    expect(result.getMonth()).toBe(0);
  });

  test('clamps day to month length when day exceeds month days', () => {
    // January has 31 days, so day 31 is valid
    const result = dateFromClampedParts(2024, 0, 31);
    expect(result.getDate()).toBe(31);
    // April has 30 days, so day 35 should clamp to 30
    const result2 = dateFromClampedParts(2024, 3, 35);
    expect(result2.getDate()).toBe(30);
  });

  test('returns noon (12:00:00) for all dates', () => {
    const result = dateFromClampedParts(2025, 6, 15); // July 15
    expect(result.getHours()).toBe(12);
    expect(result.getMinutes()).toBe(0);
    expect(result.getSeconds()).toBe(0);
    expect(result.getMilliseconds()).toBe(0);
  });

  test('handles February in non-leap year', () => {
    // 2025 is not a leap year
    const result = dateFromClampedParts(2025, 1, 28);
    expect(result.getDate()).toBe(28);
    const result2 = dateFromClampedParts(2025, 1, 30);
    expect(result2.getDate()).toBe(28); // clamped
  });

  test('handles February in leap year', () => {
    // 2024 is a leap year
    const result = dateFromClampedParts(2024, 1, 29);
    expect(result.getDate()).toBe(29);
    const result2 = dateFromClampedParts(2024, 1, 30);
    expect(result2.getDate()).toBe(29); // clamped to 29 in leap year
  });
});

describe('daysInMonth', () => {
  test('returns 31 for months with 31 days', () => {
    expect(daysInMonth(2024, 0)).toBe(31); // January
    expect(daysInMonth(2024, 2)).toBe(31); // March
    expect(daysInMonth(2024, 4)).toBe(31); // May
    expect(daysInMonth(2024, 6)).toBe(31); // July
    expect(daysInMonth(2024, 7)).toBe(31); // August
    expect(daysInMonth(2024, 9)).toBe(31); // October
    expect(daysInMonth(2024, 11)).toBe(31); // December
  });

  test('returns 30 for months with 30 days', () => {
    expect(daysInMonth(2024, 3)).toBe(30); // April
    expect(daysInMonth(2024, 5)).toBe(30); // June
    expect(daysInMonth(2024, 8)).toBe(30); // September
    expect(daysInMonth(2024, 10)).toBe(30); // November
  });

  test('returns 28 for February in non-leap year', () => {
    expect(daysInMonth(2025, 1)).toBe(28); // 2025 is not a leap year
  });

  test('returns 29 for February in leap year', () => {
    expect(daysInMonth(2024, 1)).toBe(29); // 2024 is a leap year
  });

  test('returns correct days for edge year boundaries', () => {
    // Test year 2000 (leap year divisible by 400)
    expect(daysInMonth(2000, 1)).toBe(29);
    // Test year 1900 (not a leap year, divisible by 100 but not 400)
    expect(daysInMonth(1900, 1)).toBe(28);
    // Test year 2024 (leap year divisible by 4)
    expect(daysInMonth(2024, 1)).toBe(29);
  });
});
