export type Activity = {
  startedAtMs: number;
  gps: boolean;
  distanceMeters: number | null;
  activeSeconds: number;
  mode: string;
};

export type WeeklyStats = {
  distanceMeters: number;
  averagePaceSecPerKm: number | null;
  runs: number;
  walks: number;
  activeSeconds: number;
  days: Date[];
  dailyMeters: number[];
};

export function weeklyStats(
  items: readonly Activity[],
  today: Date = new Date(),
): WeeklyStats {
  // Use local calendar dates so daylight saving changes do not shift the bars.
  const localDay = (offset: number) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  const days = Array.from({ length: 7 }, (_, index) => localDay(index - 6));
  const startMs = days[0].getTime();
  const endMs = localDay(1).getTime();

  let distanceMeters = 0;
  let gpsSeconds = 0;
  let runs = 0;
  let walks = 0;
  let activeSeconds = 0;
  const dailyMeters = new Array<number>(7).fill(0);

  for (const activity of items) {
    const inRange =
      activity.startedAtMs >= startMs && activity.startedAtMs < endMs;
    if (!inRange) {
      continue;
    }

    activeSeconds += activity.activeSeconds;
    if (activity.mode === "run") {
      runs += 1;
    }
    if (activity.mode === "walk") {
      walks += 1;
    }

    const distance = activity.distanceMeters;
    if (
      !activity.gps ||
      distance === null ||
      !Number.isFinite(distance) ||
      distance < 0
    ) {
      continue;
    }

    distanceMeters += distance;
    gpsSeconds += activity.activeSeconds;

    const weekday = new Date(activity.startedAtMs).getDay();
    const dayIndex = (weekday - days[0].getDay() + 7) % 7;
    dailyMeters[dayIndex] = (dailyMeters[dayIndex] ?? 0) + distance;
  }

  const averagePaceSecPerKm =
    gpsSeconds > 0 && distanceMeters > 0
      ? (gpsSeconds * 1000) / distanceMeters
      : null;

  return {
    distanceMeters,
    averagePaceSecPerKm,
    runs,
    walks,
    activeSeconds,
    days,
    dailyMeters,
  };
}
