// Experimental post-run estimate for replay comparisons.
const WINDOW_MS = 60000;
const LOOKAROUND_MS = 3 * WINDOW_MS;

function fittedSpeedScale(points, integratedSpeed, first, last) {
  const origin = points[first];
  const metersPerDegree = Math.PI * 6371000 / 180;
  const longitudeScale = metersPerDegree * Math.cos(origin.latitude * Math.PI / 180);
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
    const north = (point.latitude - origin.latitude) * metersPerDegree;
    const longitudeDelta = (point.longitude - origin.longitude + 540) % 360 - 180;
    const east = longitudeDelta * longitudeScale;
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

function hasSpeed(point) {
  return Number.isFinite(point.speedMetersPerSecond)
    && point.speedMetersPerSecond >= 0
    && point.speedMetersPerSecond <= 12;
}

function lowerAccuracy(point) {
  return !Number.isFinite(point.accuracyMeters) || point.accuracyMeters > 10;
}

export function estimateGpsDistance(points, chord) {
  const windows = [];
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
    windows.push({ timestampMs: middle.timestampMs, speedDistance: windowDistance, scale, lowerAccuracy: lowerAccuracy(middle) });
    start = i;
  }

  return windows.reduce((total, window) => {
    const nearbyScales = windows.filter(nearby => nearby.scale !== null
      && nearby.lowerAccuracy === window.lowerAccuracy
      && Math.abs(nearby.timestampMs - window.timestampMs) <= LOOKAROUND_MS)
      .map(nearby => nearby.scale).sort((a, b) => a - b);
    const scale = window.scale ?? nearbyScales[Math.floor(nearbyScales.length / 2)] ?? 1;
    return total + window.speedDistance * scale;
  }, 0);
}
