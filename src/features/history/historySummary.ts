export function historySummary(
  items: readonly { startedAtMs: number; distanceMeters: number | null; activeSeconds: number }[],
  now: Date,
) {
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(midnight);
    date.setDate(midnight.getDate() - 6 + i);
    return { date, meters: 0, count: 0, measured: false };
  });
  const index = new Map(days.map(({ date }, i) => [key(date), i] as const));
  let count = 0, seconds = 0, meters = 0, hasMeters = false;
  for (const item of items) {
    const t = item.startedAtMs;
    if (!Number.isFinite(t) || t > now.getTime()) continue;
    const i = index.get(key(new Date(t)));
    if (i === undefined) continue;
    count++;
    days[i].count++;
    const distance = item.distanceMeters;
    if (typeof distance === 'number' && Number.isFinite(distance) && distance >= 0) {
      hasMeters = true;
      days[i].measured = true;
      meters += distance;
      days[i].meters += distance;
    }
    if (Number.isFinite(item.activeSeconds) && item.activeSeconds >= 0) seconds += item.activeSeconds;
  }
  return { days, meters: count > 0 && !hasMeters ? null : meters, count, seconds };
}
