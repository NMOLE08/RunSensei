import { gnssDistanceEdge, gnssElapsedMs, finalizeGnssIncrements } from './gnssDistance.ts';
import type { TrackPoint } from './metrics.ts';
import type { RecordedDistanceSample } from './distanceCalibration.ts';
import { wgs84Distance } from './wgs84.ts';

export const GPS_RECONNECTION_INTERVAL_MS = 10000;
const MAX_RECONNECTION_ACCURACY_METERS = 15;

export function hybridWindow(previous: readonly TrackPoint[], point: TrackPoint) {
  const last = previous.at(-1);
  const elapsed = last ? gnssElapsedMs(last, point) : 0;
  return elapsed > 0 && elapsed <= 4000
    ? [...previous.filter(fix => gnssElapsedMs(fix, point) <= 120000).slice(-160), point] : [point];
}

// Test non-overlapping intervals. Their endpoint displacement is a lower
// bound on path length, even round a bend. Agreement across several windows
// is stronger evidence of speed under-read than a single long position step.
function coordinatesResolveSpeedBias(fixes: readonly TrackPoint[]) {
  let first = 0;
  let integrated = 0;
  let middle = 0;
  const ratios: number[] = [];
  for (let i = 1; i < fixes.length; i++) {
    const a = fixes[i - 1];
    const b = fixes[i];
    const speeds = [a.speedMetersPerSecond, b.speedMetersPerSecond];
    if (speeds.some(speed => speed == null || !Number.isFinite(speed) || speed < 0 || speed > 12)) integrated = NaN;
    else integrated += (a.speedMetersPerSecond! + b.speedMetersPerSecond!) * gnssElapsedMs(a, b) / 2000;
    const duration = gnssElapsedMs(fixes[first], b);
    if (duration <= 7500) middle = i;
    if (duration < 15000) continue;
    const start = fixes[first];
    const distance = wgs84Distance(start, b);
    const uncertainty = Math.hypot(start.accuracyMeters ?? Infinity, b.accuracyMeters ?? Infinity);
    const twoChords = wgs84Distance(start, fixes[middle]) + wgs84Distance(fixes[middle], b);
    if (distance >= Math.max(4, uncertainty) && distance >= 0.98 * twoChords && integrated > 0) ratios.push(distance / integrated);
    first = i;
    middle = i;
    integrated = 0;
  }
  ratios.sort((a, b) => a - b);
  const median = ratios[Math.floor((ratios.length - 1) / 2)];
  return ratios.length >= 3 && (median > 1.065 || ratios[Math.floor(0.8 * ratios.length)] < 1 / 1.1);
}

// The path through successive pair midpoints is insensitive to alternating
// position scatter. On appending C, remove the old half-edge AB/2 and append
// AC/2 and BC/2. Triangle inequality keeps each increment nonnegative.
function midpointIncrement(a: TrackPoint, b: TrackPoint, c: TrackPoint) {
  return Math.max(0, (wgs84Distance(a, c) + wgs84Distance(b, c) - wgs84Distance(a, b)) / 2);
}

function geometryIncrement(fixes: readonly TrackPoint[]) {
  const n = fixes.length;
  const a = fixes[n - 3], b = fixes[n - 2], c = fixes[n - 1];
  if (!a || Math.max(b.accuracyMeters ?? Infinity, c.accuracyMeters ?? Infinity) > 12) return null;
  const start = fixes[Math.max(0, n - 7)];
  const seconds = gnssElapsedMs(start, c) / 1000;
  const displacement = wgs84Distance(start, c);
  // Resolve directed movement at the local time scale. Freezing and turning
  // are both possible when two endpoints overlap in their uncertainty.
  if (seconds <= 0 || displacement < Math.max(0.35 * seconds, Math.hypot(start.accuracyMeters ?? Infinity, c.accuracyMeters ?? Infinity) / 2)) return null;
  return midpointIncrement(a, b, c);
}

function locallyCoherent(fixes: readonly TrackPoint[]) {
  // Compare the raw polyline with its midpoint polyline. Rapidly reversing
  // location noise lengthens the former more than the latter. The test is
  // independent of the receiver's speed scale.
  if (fixes.length < 4) return false;
  const first = Math.max(0, fixes.length - 10);
  let raw = wgs84Distance(fixes[first], fixes[first + 1]);
  let filtered = raw;
  for (let i = first + 2; i < fixes.length; i++) {
    raw += wgs84Distance(fixes[i - 1], fixes[i]);
    filtered += midpointIncrement(fixes[i - 2], fixes[i - 1], fixes[i]);
  }
  const start = fixes[first];
  const end = fixes[fixes.length - 1];
  const displacement = wgs84Distance(start, end);
  const uncertainty = Math.hypot(start.accuracyMeters ?? Infinity, end.accuracyMeters ?? Infinity);
  return displacement >= Math.max(3, uncertainty) && raw - filtered < 0.03 * raw;
}

function coordinateIncrement(fixes: readonly TrackPoint[], speedDistance: number, preferCoordinate: boolean, useInstantAgreement = false) {
  if (!locallyCoherent(fixes)) return null;
  const increment = geometryIncrement(fixes);
  if (increment === null) return null;
  const current = fixes[fixes.length - 1];
  const missingSpeed = current.speedMetersPerSecond == null || current.speedMetersPerSecond < 0;
  // When both sensors resolve the same length, take the geometric length.
  // Otherwise an isolated speed discrepancy is insufficient to pick a side.
  const tolerance = 0.002 * Math.max(0.5, speedDistance);
  if (missingSpeed || preferCoordinate || Math.abs(increment - speedDistance) <= tolerance) return increment;
  if (useInstantAgreement && fixes.length >= 6) {
    const from = Math.max(0, fixes.length - 12);
    const start = fixes[from];
    let integral = 0;
    let midpointIntegral = 0;
    const middle = Math.floor((from + fixes.length - 1) / 2);
    let fine = 0;
    for (let i = from + 1; i < fixes.length; i++) {
      const a = fixes[i - 1], b = fixes[i];
      if (a.speedMetersPerSecond == null || b.speedMetersPerSecond == null) return null;
      integral += (a.speedMetersPerSecond + b.speedMetersPerSecond) * gnssElapsedMs(a, b) / 2000;
      if (i === middle) midpointIntegral = integral;
      fine += wgs84Distance(a, b);
    }
    const direct = wgs84Distance(start, current);
    // On a locally straight stretch, the displacement should account for
    // nearly all of the fine path and the distance reported by speed.
    const firstHalf = wgs84Distance(start, fixes[middle]);
    const secondHalf = wgs84Distance(fixes[middle], current);
    const otherIntegral = integral - midpointIntegral;
    const consistentUnderRead = firstHalf > midpointIntegral * 1.04 && secondHalf > otherIntegral * 1.04
      && firstHalf <= midpointIntegral * 1.2 && secondHalf <= otherIntegral * 1.2;
    // Selecting individual coordinate edges on a noisy stretch can
    // systematically favor one phase of the jitter. Require agreement
    // between the fine path and the chord before mixing their increments.
    if (direct >= fine * 0.995 && integral > 0 && consistentUnderRead) {
      const previousDisplacement = wgs84Distance(start, fixes[fixes.length - 2]);
      // Progress along the established line cancels sideways scatter without
      // repeatedly counting the length of each lateral excursion.
      return Math.max(0, direct - previousDisplacement);
    }
  }
  return null;
}

export function hybridDistanceEdge(previous: TrackPoint, point: TrackPoint, intervalMs: number, fixes: readonly TrackPoint[]) {
  if (intervalMs > GPS_RECONNECTION_INTERVAL_MS) {
    const gap = { reason: 'gap', distanceIncrementMeters: 0 } as const;
    const elapsed = gnssElapsedMs(previous, point);
    if (elapsed <= 0) return gap;
    const chord = wgs84Distance(previous, point);
    if (chord > 12 * elapsed / 1000) return { reason: 'jump', distanceIncrementMeters: 0 } as const;
    const beforeAccuracy = previous.accuracyMeters ?? Infinity;
    const afterAccuracy = point.accuracyMeters ?? Infinity;
    if (afterAccuracy > MAX_RECONNECTION_ACCURACY_METERS) return { reason: 'accuracy', distanceIncrementMeters: 0 } as const;
    if (beforeAccuracy > MAX_RECONNECTION_ACCURACY_METERS || chord <= Math.max(6, 2 * Math.hypot(beforeAccuracy, afterAccuracy))) return gap;
    // Endpoints give a straight-line estimate. Keep the gap in the evidence
    // so this distance cannot stand in for continuous movement or pace.
    return { ...gap, distanceMethod: 'coordinate', distanceIncrementMeters: chord } as const;
  }
  const edge = gnssDistanceEdge(previous, point, intervalMs);
  if (edge.reason === 'gap') return edge;
  // Do not turn a tentative zero or a stationary jitter fix into a
  // committed anchor merely because a positive length is numerically tiny.
  if ((edge.reason !== 'accepted' || edge.distanceIncrementMeters === 0)
    && previous.speedMetersPerSecond != null && point.speedMetersPerSecond != null) return edge;
  if (previous.timestampMs !== fixes.at(-2)?.timestampMs) return edge;
  const increment = coordinateIncrement(fixes, edge.distanceIncrementMeters, coordinatesResolveSpeedBias(fixes), true);
  return increment === null ? edge : { reason: 'accepted', distanceMethod: 'coordinate', distanceIncrementMeters: increment } as const;
}

/** Saved routes can use evidence both before and after a fix, including
 * the opening metres before the causal detector has accrued enough fixes. */
export function finalizeHybridIncrements(samples: readonly RecordedDistanceSample[]) {
  const result = finalizeGnssIncrements(samples);
  let window: TrackPoint[] = [];
  // A local burst of noisy coordinates can mimic speed bias. On save the
  // complete uninterrupted segment provides a stronger consistency check.
  let end = 0;
  let preferCoordinate = false;
  for (let i = 0; i < samples.length; i++) {
    if (i === end) {
      const start = i;
      end = start + 1;
      while (end < samples.length && samples[end].kind === 'movement'
        && samples[end].segment === samples[start].segment && gnssElapsedMs(samples[end - 1], samples[end]) <= 4000) end++;
      preferCoordinate = coordinatesResolveSpeedBias(samples.slice(start, end));
      window = [];
    }
    window = hybridWindow(window, samples[i]);
    if (i > 0 && samples[i].kind === 'movement' && window.length > 1) {
      result[i] = coordinateIncrement(window, result[i], preferCoordinate) ?? result[i];
    }
    if (i > 0 && samples[i].kind === 'movement' && samples[i - 1].segment === samples[i].segment && window.length === 1) {
      const edge = hybridDistanceEdge(samples[i - 1], samples[i], gnssElapsedMs(samples[i - 1], samples[i]), window);
      if ('distanceMethod' in edge && edge.distanceMethod === 'coordinate') result[i] = edge.distanceIncrementMeters;
    }
  }
  return result;
}
