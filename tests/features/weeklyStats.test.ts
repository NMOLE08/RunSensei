import { weeklyStats, type Activity } from '@/features/tracker/weeklyStats';

function run(day: number, overrides: Partial<Activity> = {}): Activity {
  return {
    startedAtMs: new Date(2026, 11, day, 12).getTime(),
    gps: true, distanceMeters: 1000, activeSeconds: 300, mode: 'run',
    ...overrides,
  };
}

test('local Monday through today only, with multiple recordings per day', () => {
  const summary = weeklyStats([
    run(20), run(21), run(21, { mode: 'walk', activeSeconds: 600 }),
    run(23, { gps: false, activeSeconds: 100 }), run(24),
  ], new Date(2026, 11, 23, 19));
  expect(summary).toEqual({
    runs: 2, walks: 1, activeSeconds: 1000, distanceMeters: 2000,
    averagePaceSecPerKm: 450, dailyMeters: [2000, 0, 0, 0, 0, 0, 0],
  });
});

test('Sunday ends the week and a new week resets distance and pace', () => {
  const items = [run(27), run(28, { distanceMeters: null }), run(28, { distanceMeters: NaN })];
  expect(weeklyStats(items, new Date(2026, 11, 27)).dailyMeters).toEqual([0, 0, 0, 0, 0, 0, 1000]);
  expect(weeklyStats(items, new Date(2026, 11, 28))).toMatchObject({
    runs: 2, distanceMeters: 0, averagePaceSecPerKm: null, activeSeconds: 600,
  });
});
