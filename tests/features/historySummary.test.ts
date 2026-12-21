import { historySummary } from '@/features/history/historySummary';

const now = new Date(2027, 0, 3, 14);
function session(day: number, distanceMeters: number | null, activeSeconds = 600, hour = 9) {
  return { startedAtMs: new Date(2027, 0, day, hour).getTime(), distanceMeters, activeSeconds };
}

test('groups the last seven local days across a year boundary and sums multiple sessions', () => {
  const summary = historySummary([
    session(-4, 9000), session(-3, 1000, 400, 0), session(3, 1200), session(3, 3000),
    session(3, 999, 100, 15),
  ], now);
  expect(summary.days.map(d => d.date.getDate())).toEqual([28, 29, 30, 31, 1, 2, 3]);
  expect(summary.days.map(d => d.meters)).toEqual([1000, 0, 0, 0, 0, 0, 4200]);
  expect(summary).toMatchObject({ meters: 5200, count: 3, seconds: 1600 });
});

test('timer-only sessions count toward time without implying a measured zero', () => {
  const summary = historySummary([session(1, null), session(2, NaN), session(2, -1, -1)], now);
  expect(summary).toMatchObject({ meters: null, count: 3, seconds: 1200 });
  expect(summary.days[4]).toMatchObject({ count: 1, measured: false });
  expect(historySummary([session(1, 0)], now).days[4].measured).toBe(true);
});

test('mixed activities retain measured distance and empty weeks have no progress', () => {
  expect(historySummary([session(2, 2000), session(2, null)], now)).toMatchObject({ meters: 2000, count: 2, seconds: 1200 });
  expect(historySummary([], now)).toMatchObject({ meters: 0, count: 0, seconds: 0 });
});
