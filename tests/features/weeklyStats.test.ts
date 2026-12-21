import { weeklyStats, type Activity } from '@/features/tracker/weeklyStats';

function run(day: number, overrides: Partial<Activity> = {}): Activity {
  return {
    startedAtMs: new Date(2026, 11, day, 12).getTime(),
    gps: true, distanceMeters: 1000, activeSeconds: 300, mode: 'run',
    ...overrides,
  };
}

test('a Sunday 1 km walk still appears on Monday, in the penultimate bar', () => {
  const summary = weeklyStats([run(20, { mode: 'walk', activeSeconds: 600 })], new Date(2026, 11, 21, 9));
  expect(summary).toMatchObject({
    runs: 0, walks: 1, activeSeconds: 600, distanceMeters: 1000, averagePaceSecPerKm: 600,
    dailyMeters: [0, 0, 0, 0, 0, 1000, 0],
  });
  expect(summary.days.map(day => day.getDate())).toEqual([15, 16, 17, 18, 19, 20, 21]);
});

test('includes six previous local dates and today, counting timer-only activity without adding GPS distance', () => {
  const summary = weeklyStats([
    run(16), run(17, { startedAtMs: new Date(2026, 11, 17).getTime() }),
    run(21), run(21, { mode: 'walk', activeSeconds: 600 }),
    run(23, { gps: false, activeSeconds: 100 }), run(24),
  ], new Date(2026, 11, 23, 19));
  expect(summary).toMatchObject({
    runs: 3, walks: 1, activeSeconds: 1300, distanceMeters: 3000,
    averagePaceSecPerKm: 400, dailyMeters: [1000, 0, 0, 0, 2000, 0, 0],
  });
});

test('rolls across New Year and omits missing distances from pace', () => {
  const items = [run(26), run(27), run(28, { distanceMeters: null }), run(28, { distanceMeters: NaN })];
  expect(weeklyStats(items, new Date(2027, 0, 2))).toMatchObject({
    runs: 3, distanceMeters: 1000, averagePaceSecPerKm: 300, activeSeconds: 900,
    dailyMeters: [1000, 0, 0, 0, 0, 0, 0],
  });
  expect(weeklyStats(items, new Date(2027, 0, 3))).toMatchObject({
    runs: 2, distanceMeters: 0, averagePaceSecPerKm: null, activeSeconds: 600,
  });
});
