import { reminderInstant, reminderLocalDate } from '@/domain/reminderClock';

test('schedules exact wall-clock minutes for half-hour and quarter-hour timezones', () => {
  expect(reminderInstant('2026-12-08','06:30','Asia/Kolkata')).toBe(Date.parse('2026-12-08T01:00:00Z'));
  expect(reminderInstant('2026-12-08','06:30','Asia/Kathmandu')).toBe(Date.parse('2026-12-08T00:45:00Z'));
  expect(reminderLocalDate(Date.parse('2026-12-07T20:00:00Z'),'Asia/Kolkata')).toBe('2026-12-08');
});
test('uses the date-specific DST offset and refuses nonexistent wall times', () => {
  expect(reminderInstant('2026-03-08','09:00','America/New_York')).toBe(Date.parse('2026-03-08T13:00:00Z'));
  expect(reminderInstant('2026-03-08','02:30','America/New_York')).toBeNull();
  expect(reminderInstant('2026-11-01','01:30','America/New_York')).toBe(Date.parse('2026-11-01T05:30:00Z'));
});
test('refuses malformed days, clock values and unknown timezones', () => {
  expect(()=>reminderInstant('2026-02-30','09:00','UTC')).toThrow();
  expect(()=>reminderInstant('2026-12-08','24:00','UTC')).toThrow();
  expect(()=>reminderInstant('2026-12-08','09:00','Invalid/Zone')).toThrow();
});
