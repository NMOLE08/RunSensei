// Research estimator for aligned fused and direct GNSS fixes. Replay use only.
import { metersPerDegree } from './wgs84.mjs';

const calibrationDurations = [20, 30, 45, 60, 80, 105];
const directCoordinateWeight = 0.35;
const speedScalePriorWeight = 1.5;

function sampleTimeline(points) {
  const first = points[0];
  const origin = first.timestampMs;
  const scale = metersPerDegree(first.latitude);
  let index = 0;
  const samples = [];
  const end = points.at(-1).timestampMs;
  for (let timestamp = origin; ; timestamp = Math.min(end, timestamp + 500)) {
    while (index + 2 < points.length && points[index + 1].timestampMs < timestamp) index += 1;
    const a = points[index];
    const b = points[index + 1];
    const duration = b.timestampMs - a.timestampMs;
    if (duration <= 0 || duration > 10000) return null;
    const fraction = (timestamp - a.timestampMs) / duration;
    const interpolate = (key) => a[key] + (b[key] - a[key]) * fraction;
    if (!Number.isFinite(a.speedMetersPerSecond) || !Number.isFinite(b.speedMetersPerSecond)) return null;
    const speed = interpolate('speedMetersPerSecond');
    if (!Number.isFinite(speed) || speed < 0 || speed > 12) return null;
    const longitudeOffset = (longitude) => (longitude - first.longitude + 540) % 360 - 180;
    const mix = (key, directKey, offset) => {
      const fused = offset(a[key]) * (1 - fraction) + offset(b[key]) * fraction;
      if (!Number.isFinite(a[directKey]) || !Number.isFinite(b[directKey])) return fused;
      const direct = offset(a[directKey]) * (1 - fraction) + offset(b[directKey]) * fraction;
      return fused + (direct - fused) * directCoordinateWeight;
    };
    samples.push({
      seconds: (timestamp - origin) / 1000,
      north: mix('latitude', 'directLatitude', (latitude) => latitude - first.latitude) * scale.north,
      east: mix('longitude', 'directLongitude', longitudeOffset) * scale.east,
      speed,
    });
    if (timestamp === end) break;
  }
  suppressStationarySpeed(samples);
  let speedDistance = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const current = samples[index];
    const previous = samples[index - 1];
    if (previous) {
      speedDistance += (previous.speed + current.speed) * (current.seconds - previous.seconds) / 2;
    }
    current.speedDistance = speedDistance;
  }
  return { samples, originLatitude: first.latitude, originScale: scale };
}

function suppressStationarySpeed(samples) {
  const localMean = (center) => {
    const first = Math.max(0, center - 3);
    const last = Math.min(samples.length - 1, center + 3);
    let north = 0;
    let east = 0;
    for (let index = first; index <= last; index += 1) {
      north += samples[index].north;
      east += samples[index].east;
    }
    return { north: north / (last - first + 1), east: east / (last - first + 1) };
  };
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index];
    if (sample.speed >= 0.8) continue;
    const start = Math.max(0, index - 14);
    const end = Math.min(samples.length - 1, index + 14);
    if (samples[end].seconds - samples[start].seconds < 5) continue;
    const before = localMean(start);
    const after = localMean(end);
    if (Math.hypot(after.north - before.north, after.east - before.east) < 1.75) sample.speed = 0;
  }
}

function fitWindow(samples, start, end, originLatitude, originScale) {
  const origin = samples[start];
  const count = end - start + 1;
  let sumDistance = 0;
  let sumSquaredDistance = 0;
  let sumNorth = 0;
  let sumEast = 0;
  let sumNorthDistance = 0;
  let sumEastDistance = 0;
  for (let index = start; index <= end; index += 1) {
    const sample = samples[index];
    const distance = sample.speedDistance - origin.speedDistance;
    sumDistance += distance;
    sumSquaredDistance += distance * distance;
    sumNorth += sample.north;
    sumEast += sample.east;
    sumNorthDistance += sample.north * distance;
    sumEastDistance += sample.east * distance;
  }
  const variance = sumSquaredDistance - sumDistance * sumDistance / count;
  if (variance < 10) return null;
  const northSlope = (sumNorthDistance - sumNorth * sumDistance / count) / variance;
  const eastSlope = (sumEastDistance - sumEast * sumDistance / count) / variance;
  const midpoint = samples[Math.floor((start + end) / 2)];
  const localScale = metersPerDegree(originLatitude + midpoint.north / originScale.north);
  const scale = Math.hypot(northSlope * localScale.north / originScale.north,
    eastSlope * localScale.east / originScale.east);
  if (scale < 0.78 || scale > 1.24) return null;
  const northIntercept = (sumNorth - northSlope * sumDistance) / count;
  const eastIntercept = (sumEast - eastSlope * sumDistance) / count;
  let squaredError = 0;
  for (let index = start; index <= end; index += 1) {
    const sample = samples[index];
    const distance = sample.speedDistance - origin.speedDistance;
    squaredError += (sample.north - northIntercept - northSlope * distance) ** 2
      + (sample.east - eastIntercept - eastSlope * distance) ** 2;
  }
  const spanSeconds = count / 2;
  const weight = (spanSeconds / 50) ** 2 / (1 + squaredError / count / 25) ** 2;
  return { scale, weight, seconds: (samples[end].seconds + origin.seconds) / 2 };
}

export function estimateGpsDistance(points) {
  if (points.length < 2) return 0;
  const timeline = sampleTimeline(points);
  if (!timeline || timeline.samples.length < 2) return Number.NaN;
  const { samples, originLatitude, originScale } = timeline;

  const windows = [];
  for (const seconds of calibrationDurations) {
    const count = seconds * 2;
    for (let start = 0; start + count <= samples.length; start += 20) {
      const end = start + count - 1;
      if (samples[end].speedDistance - samples[start].speedDistance < 10) continue;
      const window = fitWindow(samples, start, end, originLatitude, originScale);
      if (window) windows.push(window);
    }
  }

  let total = 0;
  let scale = 1;
  for (let index = 1; index < samples.length; index += 1) {
    const a = samples[index - 1];
    const b = samples[index];
    if (index % 20 === 1) {
      let weightedScale = speedScalePriorWeight;
      let totalWeight = speedScalePriorWeight;
      for (const window of windows) {
        const offset = (window.seconds - a.seconds) / 250;
        if (Math.abs(offset) > 4) continue;
        const weight = window.weight * Math.exp(-0.5 * offset ** 2);
        weightedScale += window.scale * weight;
        totalWeight += weight;
      }
      scale = weightedScale / totalWeight;
    }
    total += (b.speedDistance - a.speedDistance) * scale;
  }
  return total;
}
