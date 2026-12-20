import type { TrackPoint } from './metrics.ts';
import type { RecordedDistanceSample } from './distanceCalibration.ts';
import { metersPerDegree, wgs84Distance } from './wgs84.ts';

const MAX_SPEED_INTERVAL_MS = 10000;
const MAX_CORROBORATED_SPEED_INTERVAL_MS = 15000;
const MAX_COORDINATE_ANCHOR_AGE_MS = 30000;
const MAX_NATIVE_SPEED = 12;
const MAX_SPEED_ACCURACY = 1;
const LOW_SPEED = 0.45;
const LOW_SPEED_COORDINATE_WINDOW_MS = 4000;
const CALIBRATION_WINDOWS_SECONDS = [24, 40, 56, 80, 110, 150, 200, 260];
const CALIBRATION_INTERVAL_MS = 10000;
export const GNSS_CALIBRATION_LOOKBACK_MS = 270000;


export function gnssElapsedMs(previous: TrackPoint, current: TrackPoint): number {
  if (typeof previous.elapsedRealtimeMs === 'number' && Number.isFinite(previous.elapsedRealtimeMs)
    && typeof current.elapsedRealtimeMs === 'number' && Number.isFinite(current.elapsedRealtimeMs)) {
    return current.elapsedRealtimeMs - previous.elapsedRealtimeMs;
  }
  return current.timestampMs - previous.timestampMs;
}

function usableSpeed(point: TrackPoint): point is TrackPoint & { speedMetersPerSecond: number } {
  const { speedMetersPerSecond: speed, speedAccuracyMetersPerSecond: accuracy } = point;
  return typeof speed === 'number' && Number.isFinite(speed) && speed >= 0 && speed <= MAX_NATIVE_SPEED
    && (accuracy == null || Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= MAX_SPEED_ACCURACY);
}

export function gnssDistanceEdge(previous: TrackPoint, current: TrackPoint, observedIntervalMs = gnssElapsedMs(previous, current)) {
  const elapsedMs = gnssElapsedMs(previous, current);
  const seconds = elapsedMs / 1000;
  if (elapsedMs <= 0 || elapsedMs > MAX_COORDINATE_ANCHOR_AGE_MS || observedIntervalMs > MAX_CORROBORATED_SPEED_INTERVAL_MS) {
    return { reason: 'gap', distanceIncrementMeters: 0 } as const;
  }
  const chord = wgs84Distance(previous, current);
  const uncertainty = Math.hypot(previous.accuracyMeters ?? 0, current.accuracyMeters ?? 0);
  if (usableSpeed(previous) && usableSpeed(current)) {
    // A receiver can continue reporting an old speed on identical fixes.
    if (chord === 0) {
      return observedIntervalMs <= MAX_SPEED_INTERVAL_MS
        ? { reason: 'accepted', distanceIncrementMeters: 0, distanceMethod: 'native_speed' } as const
        : { reason: 'gap', distanceIncrementMeters: 0 } as const;
    }
    const speed = (previous.speedMetersPerSecond + current.speedMetersPerSecond) / 2;
    const reportedNoise = Math.max(previous.speedAccuracyMetersPerSecond ?? 0, current.speedAccuracyMetersPerSecond ?? 0);
    const distance = speed * seconds;
    const disagreement = Math.abs(chord - distance);
    const shortInterval = elapsedMs <= MAX_SPEED_INTERVAL_MS
      && chord <= distance + 2 * uncertainty + Math.max(4, 2 * reportedNoise * seconds)
      && (elapsedMs <= 2500 || disagreement <= uncertainty + Math.max(4, 0.45 * distance));
    // Both speeds must agree. A right-angle turn can shorten the chord to
    // the traveled distance divided by sqrt(2), even with exact fixes.
    const corroboratedDropout = elapsedMs > MAX_SPEED_INTERVAL_MS && elapsedMs <= MAX_CORROBORATED_SPEED_INTERVAL_MS
      && speed >= 1
      && Math.abs(previous.speedMetersPerSecond - current.speedMetersPerSecond) <= 0.35
      && chord >= distance / Math.SQRT2 && chord <= distance + Math.max(4, 0.25 * distance);
    if ((shortInterval || corroboratedDropout) && speed >= Math.max(LOW_SPEED, reportedNoise)) {
      return { reason: 'accepted', distanceIncrementMeters: distance, distanceMethod: 'native_speed' } as const;
    }
    // Keep the anchor when uncertain speed could mean either a slow walk or
    // standing still. One noisy fix is too little evidence for movement.
    if (shortInterval && elapsedMs < LOW_SPEED_COORDINATE_WINDOW_MS) {
      return { reason: 'jitter', distanceIncrementMeters: 0 } as const;
    }
  }

  // Keep a coordinate anchor long enough for a slow walk to clear position
  // uncertainty, provided fixes continued arriving since the anchor.
  if (observedIntervalMs > MAX_SPEED_INTERVAL_MS) return { reason: 'gap', distanceIncrementMeters: 0 } as const;
  if (chord / seconds > MAX_NATIVE_SPEED) return { reason: 'jump', distanceIncrementMeters: 0 } as const;
  if (chord < Math.max(3, uncertainty)) return { reason: 'jitter', distanceIncrementMeters: 0 } as const;
  return { reason: 'accepted', distanceIncrementMeters: chord, distanceMethod: 'coordinate' } as const;
}

type CalibrationPoint = { point: TrackPoint; distance: number; seconds: number };
type BiasObservation = { speedBias: number; weight: number };

function coordinateClass(point: TrackPoint): number {
  return (point.accuracyMeters ?? Infinity) <= 10 ? 0 : 1;
}

/** Fit a cubic trajectory in integrated-speed space. Its center derivative
 * measures speed scale after removing position noise and smooth curvature. */
function measureBias(samples: readonly CalibrationPoint[], first: number, last: number): BiasObservation | null {
  const start = samples[first];
  const end = samples[last];
  const halfDistance = (end.distance - start.distance) / 2;
  const seconds = end.seconds - start.seconds;
  const meanSpeed = 2 * halfDistance / seconds;
  if (meanSpeed < 0.9 || halfDistance < 10) return null;
  const midpoint = samples[Math.floor((first + last) / 2)].point;
  const scale = metersPerDegree(midpoint.latitude);
  const matrix = Array.from({ length: 4 }, () => new Float64Array(6));
  let squaredPositions = 0;
  const maxGapSeconds = 9;
  for (let i = first; i <= last; i += 1) {
    const { point, distance } = samples[i];
    const previous = samples[Math.max(i - 1, first)];
    const next = samples[Math.min(i + 1, last)];
    const h = (Math.min(maxGapSeconds, samples[i].seconds - previous.seconds) + Math.min(maxGapSeconds, next.seconds - samples[i].seconds)) / 2;
    const x = (distance - start.distance) / halfDistance - 1;
    const north = (point.latitude - midpoint.latitude) * scale.north / halfDistance;
    const east = ((point.longitude - midpoint.longitude + 540) % 360 - 180) * scale.east / halfDistance;
    let factor = h;
    for (let row = 0; row < 4; row += 1) {
      let power = 1;
      for (let col = 0; col < 4; col += 1) {
        matrix[row][col] += factor * power;
        power *= x;
      }
      matrix[row][4] += factor * north;
      matrix[row][5] += factor * east;
      factor *= x;
    }
    squaredPositions += h * (north * north + east * east);
  }
  const right = matrix.map(row => [row[4], row[5]]);
  for (let col = 0; col < 4; col += 1) {
    const pivot = matrix[col][col];
    if (pivot < 0.0001) return null;
    for (let k = col; k < 6; k += 1) matrix[col][k] /= pivot;
    for (let row = 0; row < 4; row += 1) {
      if (row === col) continue;
      const factor = matrix[row][col];
      for (let k = col; k < 6; k += 1) matrix[row][k] -= factor * matrix[col][k];
    }
  }
  let residual = squaredPositions;
  for (let i = 0; i < 4; i += 1) residual -= right[i][0] * matrix[i][4] + right[i][1] * matrix[i][5];
  const scaleAt = (position: number) => Math.hypot(
    matrix[1][4] + 2 * position * matrix[2][4] + 3 * position ** 2 * matrix[3][4],
    matrix[1][5] + 2 * position * matrix[2][5] + 3 * position ** 2 * matrix[3][5],
  );
  const centerScale = (scaleAt(-0.35) + 4 * scaleAt(0) + scaleAt(0.35)) / 6;
  const startScale = scaleAt(-1);
  const endScale = scaleAt(1);
  const variation = Math.max(Math.abs(centerScale - startScale), Math.abs(centerScale - endScale));
  const fitError = Math.sqrt(Math.max(0, residual) / seconds) * halfDistance;
  if (variation > 0.14) return null;
  // A larger speed under-read needs a sustained, coherent coordinate trace.
  // A short chord, a noisy trace, or a fit distorted by a turn cannot prove it.
  const corroboratedUnderRead = seconds >= 40 && centerScale <= 1.4 && variation <= 0.06 && fitError <= 3;
  if (Math.abs(centerScale - 1) > 0.16 && !(centerScale > 1 && corroboratedUnderRead)) return null;
  return {
    speedBias: (1 - centerScale) * meanSpeed,
    weight: (seconds / 45) ** 2 / (1 + (fitError / 3) ** 4) / (1 + (variation / 0.045) ** 3),
  };
}

function estimateBias(observations: BiasObservation[]): number {
  if (observations.length === 0) return 0;
  observations.sort((a, b) => a.speedBias - b.speedBias);
  const totalWeight = observations.reduce((total, obs) => total + obs.weight, 0);
  let cumulative = 0;
  const center = observations.find(obs => (cumulative += obs.weight) >= totalWeight / 2)!.speedBias;
  let weightedBias = 0;
  let weights = 0;
  for (const obs of observations) {
    const offset = Math.abs(obs.speedBias - center) / 0.07;
    if (offset >= 1) continue;
    const weight = obs.weight * (1 - offset ** 2) ** 2;
    weightedBias += obs.speedBias * weight;
    weights += weight;
  }
  return weightedBias / (weights + 1);
}

/** Recompute saved distance from persisted evidence, including both signs of
 * receiver speed bias. Only moving edges with coordinate support calibrate. */
export function finalizeGnssIncrements(samples: readonly RecordedDistanceSample[]): number[] {
  const offsets = samples.map(() => 0);
  const distances = samples.map(sample => sample.distanceIncrementMeters);
  const observations: BiasObservation[][] = [[], []];
  let timeline: CalibrationPoint[] = [];
  const fitGroup = () => {
    if (timeline.length < 18) return;
    const group = observations[coordinateClass(timeline[0].point)];
    for (const windowSeconds of CALIBRATION_WINDOWS_SECONDS) {
      let last = 1;
      for (let first = 0; first < timeline.length; first += 5) {
        while (last < timeline.length && timeline[last].seconds - timeline[first].seconds < windowSeconds) last += 1;
        if (last >= timeline.length) break;
        if (last - first < 14) continue;
        const evidence = measureBias(timeline, first, last);
        if (evidence) group.push(evidence);
      }
    }
  };
  for (let i = 0; i < samples.length; i += 1) {
    const point = samples[i];
    const previous = samples[i - 1];
    const prior = timeline.at(-1);
    const edge = previous ? gnssDistanceEdge(previous, point) : undefined;
    const seconds = previous ? gnssElapsedMs(previous, point) / 1000 : 0;
    const moving = point.kind === 'movement' && previous?.segment === point.segment
      && edge?.distanceMethod === 'native_speed' && edge.distanceIncrementMeters > 0 && seconds > 0;
    if (moving) distances[i] = edge.distanceIncrementMeters;
    if (moving) offsets[i] = seconds;
    if (moving && prior && coordinateClass(previous) === coordinateClass(point)) {
      timeline.push({ point, distance: prior.distance + distances[i], seconds: prior.seconds + seconds });
    } else {
      fitGroup();
      timeline = [{ point, distance: 0, seconds: 0 }];
    }
  }
  fitGroup();

  const bias = observations.map(estimateBias);
  return distances.map((distance, index) => {
    const seconds = offsets[index];
    if (seconds === 0) return distance;
    const previousBias = bias[coordinateClass(samples[index - 1])];
    const currentBias = bias[coordinateClass(samples[index])];
    return Math.max(0, distance - (previousBias + currentBias) / 2 * seconds);
  });
}

type LiveBias = { movingSeconds: number; biasSum: number; weight: number };

export interface GnssLiveCalibration {
  rawDistanceMeters: number;
  lastFitAtMs: number | null;
  classes: [LiveBias, LiveBias];
}

export function emptyGnssCalibration(distanceMeters: number): GnssLiveCalibration {
  const group = () => ({ movingSeconds: 0, biasSum: 0, weight: 0 });
  return { rawDistanceMeters: distanceMeters, lastFitAtMs: null, classes: [group(), group()] };
}

export function gnssCalibrationDue(calibration: GnssLiveCalibration, timestampMs: number): boolean {
  return calibration.lastFitAtMs === null || timestampMs - calibration.lastFitAtMs >= CALIBRATION_INTERVAL_MS;
}

function trailingBias(fixes: readonly TrackPoint[]): BiasObservation[] {
  const last = fixes.at(-1);
  if (!last) return [];
  const confidenceClass = coordinateClass(last);
  const timeline = [{ point: last, distance: 0, seconds: 0 }];
  for (let index = fixes.length - 2; index >= 0; index -= 1) {
    const next = timeline.at(-1)!;
    const point = fixes[index];
    const edge = gnssDistanceEdge(point, next.point);
    if (coordinateClass(point) !== confidenceClass || edge.distanceMethod !== 'native_speed' || edge.distanceIncrementMeters === 0) break;
    timeline.push({
      point,
      distance: next.distance - edge.distanceIncrementMeters,
      seconds: next.seconds - gnssElapsedMs(point, next.point) / 1000,
    });
  }
  const observations = [];
  for (const windowSeconds of CALIBRATION_WINDOWS_SECONDS) {
    const first = timeline.findIndex(sample => sample.seconds <= -windowSeconds);
    if (first < 14) continue;
    // The trailing window is stored newest first. The fit expects time order.
    const samples = timeline.slice(0, first + 1).reverse();
    const observation = measureBias(samples, 0, first);
    if (observation) observations.push(observation);
  }
  return observations;
}

/** A bounded causal fit for the live odometer. The saved fit can additionally
 * use future points. Bias changes are absorbed over successive moving edges. */
export function advanceGnssCalibration(
  calibration: GnssLiveCalibration,
  previous: TrackPoint | null,
  point: TrackPoint,
  rawIncrement: number,
  liveDistance: number,
  calibrationFixes: readonly TrackPoint[] | null,
  usesNativeSpeed = true,
): { calibration: GnssLiveCalibration; increment: number } {
  const classes = [{ ...calibration.classes[0] }, { ...calibration.classes[1] }] as GnssLiveCalibration['classes'];
  const updated = { ...calibration, classes, rawDistanceMeters: calibration.rawDistanceMeters + rawIncrement };
  if (calibrationFixes) {
    updated.lastFitAtMs = point.timestampMs;
    const target = classes[coordinateClass(point)];
    const prior = target.biasSum / (target.weight + 0.8);
    for (const evidence of trailingBias(calibrationFixes)) {
      const weight = evidence.weight / (1 + ((evidence.speedBias - prior) / 0.06) ** 2);
      target.biasSum += evidence.speedBias * weight;
      target.weight += weight;
    }
  }
  if (!usesNativeSpeed || !previous || rawIncrement === 0 || gnssDistanceEdge(previous, point).distanceMethod !== 'native_speed') {
    return { calibration: updated, increment: rawIncrement };
  }
  const seconds = gnssElapsedMs(previous, point) / 1000;
  classes[coordinateClass(previous)].movingSeconds += seconds / 2;
  classes[coordinateClass(point)].movingSeconds += seconds / 2;
  const correction = classes.reduce((total, group) => total + group.movingSeconds * group.biasSum / (group.weight + 0.8), 0);
  const adjustment = (updated.rawDistanceMeters - correction - liveDistance - rawIncrement) * Math.min(1, seconds / 10);
  const maxReduction = 0.15 * rawIncrement;
  const maxIncrease = 0.4 * rawIncrement;
  return { calibration: updated, increment: rawIncrement + Math.max(-maxReduction, Math.min(maxIncrease, adjustment)) };
}
