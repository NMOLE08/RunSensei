import { gnssDistanceEdge, gnssElapsedMs } from './gnssDistance.ts';
import type { PointResult, TrackPoint } from './metrics.ts';
import { wgs84Distance } from './wgs84.ts';

const TRACE_ACCURACY_METERS = 12;
const MAX_TRACE_SPEED = 12;
const MIN_TRACE_WINDOW_MS = 7000;
const MAX_TRACE_GAP_MS = 4000;
const MAX_ANCHOR_AGE_MS = 30000;
const MAX_TRACE_WINDOW_MS = 6000;
const MAX_TRACE_FIXES = 8;

/** Fit a short local line in time, evaluated at the new observation time. */
export function smoothCoordinateFix(previousFixes: readonly TrackPoint[], point: TrackPoint) {
  const last = previousFixes.at(-1);
  const interval = last ? gnssElapsedMs(last, point) : 0;
  const contiguous = last && interval > 0 && interval <= MAX_TRACE_GAP_MS;
  const jump = !!contiguous && wgs84Distance(last, point) > MAX_TRACE_SPEED * interval / 1000
    + Math.hypot(last.accuracyMeters ?? 0, point.accuracyMeters ?? 0);
  if (jump) return { point, window: previousFixes, trendSpeed: null, jump };
  const window = contiguous
    ? [...previousFixes.slice(1 - MAX_TRACE_FIXES).filter(fix => gnssElapsedMs(fix, point) <= MAX_TRACE_WINDOW_MS), point]
    : [point];
  if (window.length < 4) return { point, window, trendSpeed: null, jump };

  // Local latitude/longitude offsets stay small. Wrap longitude before the
  // regression so fixes near the date line stay in the same local frame.
  const offsets = window.map(fix => ({
    t: -gnssElapsedMs(fix, point) / 1000,
    lat: fix.latitude - point.latitude,
    lon: (fix.longitude - point.longitude + 540) % 360 - 180,
  }));
  const meanTime = offsets.reduce((sum, fix) => sum + fix.t, 0) / offsets.length;
  const timeVariance = offsets.reduce((sum, fix) => sum + (fix.t - meanTime) ** 2, 0);
  if (timeVariance <= 0) return { point, window, trendSpeed: null, jump };
  let latOffset = 0;
  let lonOffset = 0;
  let latRate = 0;
  let lonRate = 0;
  for (const fix of offsets) {
    const rateWeight = (fix.t - meanTime) / timeVariance;
    const weight = 1 / offsets.length - meanTime * rateWeight;
    latOffset += fix.lat * weight;
    lonOffset += fix.lon * weight;
    latRate += fix.lat * rateWeight;
    lonRate += fix.lon * rateWeight;
  }
  const trendSpeed = wgs84Distance(point, { latitude: point.latitude + latRate, longitude: point.longitude + lonRate });
  const fitted = { ...point, latitude: point.latitude + latOffset, longitude: (point.longitude + lonOffset + 540) % 360 - 180 };
  const canSmooth = (point.accuracyMeters ?? Infinity) <= TRACE_ACCURACY_METERS
    && Math.abs(fitted.latitude) <= 90 && wgs84Distance(point, fitted) <= (point.accuracyMeters ?? 0);
  return { point: canSmooth ? fitted : point, window, trendSpeed, jump };
}

/** Measure the same sequence of coordinate anchors that is drawn on the map. */
export function coordinateDistanceEdge(
  previous: TrackPoint,
  point: TrackPoint,
  observedIntervalMs: number,
  trendSpeed: number | null,
): Pick<PointResult, 'reason' | 'distanceIncrementMeters' | 'distanceMethod'> {
  const elapsedMs = gnssElapsedMs(previous, point);
  const gap = { reason: 'gap', distanceIncrementMeters: 0 } as const;
  const jitter = { reason: 'jitter', distanceIncrementMeters: 0 } as const;
  if (elapsedMs <= 0 || observedIntervalMs <= 0 || elapsedMs > MAX_ANCHOR_AGE_MS) return gap;

  const distance = wgs84Distance(previous, point);
  const startAccuracy = previous.accuracyMeters ?? Infinity;
  const endAccuracy = point.accuracyMeters ?? Infinity;
  const accuracy = Math.max(startAccuracy, endAccuracy);
  const noise = Math.hypot(startAccuracy, endAccuracy);
  if (distance > MAX_TRACE_SPEED * elapsedMs / 1000 + noise) {
    return { reason: 'jump', distanceIncrementMeters: 0 };
  }

  const continuous = observedIntervalMs <= MAX_TRACE_GAP_MS;
  const speed = gnssDistanceEdge(previous, point, observedIntervalMs);
  const speedSupportsMovement = speed.distanceMethod === 'native_speed' && speed.distanceIncrementMeters > 0;
  // Close agreement supports following short coordinate edges, including
  // the approach to a corner. The measured length still comes from the fixes.
  const speedConfirmsChord = speedSupportsMovement
    && trendSpeed !== null && trendSpeed >= 0.35
    && Math.abs(speed.distanceIncrementMeters - distance) <= Math.min(0.2, distance * 0.1);
  if (continuous && speedConfirmsChord) {
    return { reason: 'accepted', distanceIncrementMeters: distance, distanceMethod: 'coordinate' };
  }
  const coordinateResolved = elapsedMs >= MIN_TRACE_WINDOW_MS && distance >= Math.max(3, noise);
  if (continuous && accuracy <= TRACE_ACCURACY_METERS) {
    return coordinateResolved ? { reason: 'accepted', distanceIncrementMeters: distance, distanceMethod: 'coordinate' } : jitter;
  }

  // When the trace is interrupted or imprecise, use speed only if the
  // endpoints support movement. Missing or stale speed must not create distance.
  if (!continuous) return speedSupportsMovement ? speed : gap;
  const averageSpeed = speed.distanceIncrementMeters / (elapsedMs / 1000);
  const traceSupportsSpeed = trendSpeed !== null && trendSpeed >= Math.max(0.35, averageSpeed * 0.65);
  if (speedSupportsMovement && traceSupportsSpeed) return speed;
  return coordinateResolved
    ? { reason: 'accepted', distanceIncrementMeters: distance, distanceMethod: 'coordinate' }
    : jitter;
}
