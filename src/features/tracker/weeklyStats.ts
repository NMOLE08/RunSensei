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
  dailyMeters: number[];
};

export function weeklyStats(
  items: readonly Activity[],
  today: Date = new Date(),
): WeeklyStats {
  const daysSinceMonday = (today.getDay() + 6) % 7;

  const weekStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - daysSinceMonday,
  );
  const tomorrow = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 1,
  );

  const startMs = weekStart.getTime();
  const endMs = tomorrow.getTime();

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

    const localDay = new Date(activity.startedAtMs).getDay();
    const dayIndex = (localDay + 6) % 7;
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
    dailyMeters,
  };
}
