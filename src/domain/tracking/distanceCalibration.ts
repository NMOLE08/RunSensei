import { GPS_FILTER } from './metrics.ts';
import type { TrackPoint } from './metrics.ts';
import { metersPerDegree, wgs84Distance } from './wgs84.ts';

interface CalibrationWindow {
  timestampMs: number;
  first: number;
  last: number;
  scale: number | null;
  lowerAccuracy: boolean;
}

const WINDOW_MS = 60000;
const LOOKAROUND_MS = 3 * WINDOW_MS;

function fittedSpeedScale(points: readonly TrackPoint[], integratedSpeed: readonly number[], first: number, last: number) {
  const origin = points[first];
  const scale = metersPerDegree(origin.latitude);
  const sampleCount = last - first + 1;
  let sumDistance = 0;
  let sumDistanceSquared = 0;
  let sumNorth = 0;
  let sumEast = 0;
  let sumDistanceNorth = 0;
  let sumDistanceEast = 0;
  for (let i = first; i <= last; i += 1) {
    const point = points[i];
    const distance = integratedSpeed[i] - integratedSpeed[first];
    const north = (point.latitude - origin.latitude) * scale.north;
    const longitudeDelta = (point.longitude - origin.longitude + 540) % 360 - 180;
    const east = longitudeDelta * scale.east;
    sumDistance += distance;
    sumDistanceSquared += distance * distance;
    sumNorth += north;
    sumEast += east;
    sumDistanceNorth += distance * north;
    sumDistanceEast += distance * east;
  }
  const variance = sumDistanceSquared - sumDistance * sumDistance / sampleCount;
  if (variance <= 0) return 0;
  const northSlope = (sumDistanceNorth - sumDistance * sumNorth / sampleCount) / variance;
  const eastSlope = (sumDistanceEast - sumDistance * sumEast / sampleCount) / variance;
  return Math.hypot(northSlope, eastSlope);
}

function hasSpeed(point: TrackPoint): point is TrackPoint & { speedMetersPerSecond: number } {
  return typeof point.speedMetersPerSecond === 'number' && Number.isFinite(point.speedMetersPerSecond)
    && point.speedMetersPerSecond >= 0
    && point.speedMetersPerSecond <= GPS_FILTER.maxSpeedMetersPerSecond;
}

function lowerAccuracy(point: TrackPoint) {
  return point.accuracyMeters === null || !Number.isFinite(point.accuracyMeters) || point.accuracyMeters > 10;
}

function calibration(points: readonly TrackPoint[], chord: typeof wgs84Distance) {
  const windows: CalibrationWindow[] = [];
  const integratedSpeed = [0];
  let start = 0;
  for (let i = 1; i < points.length; i += 1) {
    const previous = points[i - 1];
    const point = points[i];
    const elapsedMs = point.timestampMs - previous.timestampMs;
    let speedDistance = integratedSpeed[i - 1];
    if (elapsedMs > 0 && elapsedMs <= 10000 && hasSpeed(previous) && hasSpeed(point)) {
      speedDistance += elapsedMs / 1000 * (previous.speedMetersPerSecond + point.speedMetersPerSecond) / 2;
    }
    integratedSpeed.push(speedDistance);
    const first = points[start];
    const next = points[i + 1];
    const duration = point.timestampMs - first.timestampMs;
    if (duration < WINDOW_MS && next && lowerAccuracy(next) === lowerAccuracy(point)) continue;

    const middle = points[Math.floor((start + i) / 2)];
    const displacement = chord(first, point);
    const viaMiddle = chord(first, middle) + chord(middle, point);
    const windowDistance = speedDistance - integratedSpeed[start];
    let scale = null;
    if (duration >= WINDOW_MS * 0.65 && displacement >= 30 && viaMiddle <= 1.008 * displacement
      && windowDistance >= duration / 1000 * 0.6) {
      const fittedScale = fittedSpeedScale(points, integratedSpeed, start, i);
      if (fittedScale >= 0.9 && fittedScale <= 1.1) scale = fittedScale;
    }
    windows.push({ timestampMs: middle.timestampMs, first: start, last: i, scale, lowerAccuracy: lowerAccuracy(middle) });
    start = i;
  }

  return { integratedSpeed, windows };
}

function windowScale(window: CalibrationWindow, windows: readonly CalibrationWindow[]): number | undefined {
  if (window.scale !== null) return window.scale;
  const nearbyScales = windows.filter(nearby => nearby.scale !== null
    && nearby.lowerAccuracy === window.lowerAccuracy
    && Math.abs(nearby.timestampMs - window.timestampMs) <= LOOKAROUND_MS)
    .map(nearby => nearby.scale!).sort((a, b) => a - b);
  return nearbyScales[Math.floor(nearbyScales.length / 2)];
}

export function estimateGpsDistance(points: readonly TrackPoint[], chord = wgs84Distance): number {
  const { integratedSpeed, windows } = calibration(points, chord);
  return windows.reduce((total, window) => total + (integratedSpeed[window.last] - integratedSpeed[window.first])
    * (windowScale(window, windows) ?? 1), 0);
}

export interface RecordedDistanceSample extends TrackPoint {
  segment: number;
  kind: 'anchor' | 'movement' | 'gap';
  distanceIncrementMeters: number;
}

/** Recalibrate supported moving edges. Gaps and stationary evidence retain
 * their recorded distance. A coordinate window must corroborate the speed. */
export function calibratedRecordedIncrements(samples: readonly RecordedDistanceSample[]): number[] {
  const increments = samples.map(sample => sample.distanceIncrementMeters);
  let first = 0;
  while (first + 1 < samples.length) {
    let last = first + 1;
    while (last < samples.length) {
      const previous = samples[last - 1];
      const sample = samples[last];
      // A long interval or weak fix ends the calibration section. Live
      // evidence already handles these intervals, including its gap rules.
      if (sample.accuracyMeters === null || sample.accuracyMeters > 15
        || previous.accuracyMeters === null || previous.accuracyMeters > 15
        || sample.segment !== previous.segment || sample.kind !== 'movement' || sample.timestampMs <= previous.timestampMs
        || sample.timestampMs - previous.timestampMs > 5000 || !hasSpeed(previous) || !hasSpeed(sample)) break;
      last += 1;
    }
    const section = samples.slice(first, last);
    const { integratedSpeed, windows } = calibration(section, wgs84Distance);
    for (const window of windows) {
      const scale = windowScale(window, windows);
      if (scale === undefined) continue;
      for (let index = window.first + 1; index <= window.last; index += 1) {
        const sample = section[index];
        if (sample.distanceIncrementMeters <= 0) continue;
        const calibrated = (integratedSpeed[index] - integratedSpeed[index - 1]) * scale;
        const seconds = (sample.timestampMs - section[index - 1].timestampMs) / 1000;
        if (calibrated / seconds >= 0.5 && calibrated / seconds <= GPS_FILTER.maxSpeedMetersPerSecond) {
          // Preserve distance already supported by the live filter. The
          // post-run fit recovers distance that short, noisy chords clipped.
          increments[first + index] = Math.max(sample.distanceIncrementMeters, calibrated);
        }
      }
    }
    first = last;
  }
  return increments;
}
