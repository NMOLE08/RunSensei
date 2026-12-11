// Node 22: node --experimental-strip-types scripts/replay-pedroam.mjs <extracted recordings folder>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { acceptTrackPoint, emptyTrack, trackPointDistanceMeters } from '../src/domain/tracking/metrics.ts';
import { estimateGpsDistance } from './estimate-gps-distance.mjs';

const recordings = process.argv[2];
if (!recordings) throw new Error('Pass the path to the extracted PedROAM session recordings.');

function readCsv(...parts) {
  const [header, ...lines] = readFileSync(join(recordings, ...parts), 'utf8').trim().split(/\r?\n/);
  const columns = header.split(',');
  return lines.map(line => Object.fromEntries(line.split(',').map((value, i) => [columns[i], value])));
}

function pathDistance(points) {
  return points.slice(1).reduce((total, point, i) => total + trackPointDistanceMeters(points[i], point), 0);
}

function replay(points, version) {
  return points.reduce((state, point) => acceptTrackPoint(state, point, point.timestampMs, version).state, emptyTrack());
}

function continuousReferenceSpans(reference) {
  const spans = [];
  for (const point of reference) {
    let span = spans.at(-1);
    if (!span || point.timestampMs - span.at(-1).timestampMs > 1700) {
      span = [];
      spans.push(span);
    }
    span.push(point);
  }
  return spans;
}

for (const participant of process.argv.slice(3).length ? process.argv.slice(3) : ['P02', 'P04']) {
  const phone = readCsv('phones', participant, 'sensorlogger', 'Location.csv').map(row => ({
    timestampMs: Math.round(Number(row.time) / 1e6),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    speedMetersPerSecond: row.speed && Number.isFinite(Number(row.speed)) ? Number(row.speed) : null,
    accuracyMeters: row.horizontalAccuracy && Number.isFinite(Number(row.horizontalAccuracy)) ? Number(row.horizontalAccuracy) : null,
  })).sort((a, b) => a.timestampMs - b.timestampMs);
  const reference = readCsv('reference', participant, 'trajectory-gt.csv').filter(row => row.gt_valid === 'true').map(row => ({
    timestampMs: Math.round(Number(row.observation_utc_seconds) * 1000),
    latitude: Number(row.gt_latitude),
    longitude: Number(row.gt_longitude),
  }));

  const results = [];
  for (const span of continuousReferenceSpans(reference)) {
    if (span.length < 2) continue;
    const start = span[0].timestampMs;
    const end = span.at(-1).timestampMs;
    const samples = phone.filter(point => point.timestampMs >= start - 500 && point.timestampMs <= end + 500);
    if (samples.length < 2) continue;
    const referenceMeters = pathDistance(span);
    const v5Meters = replay(samples, 5).distanceMeters;
    const v6Meters = replay(samples, 6).distanceMeters;
    const prototypeMeters = estimateGpsDistance(samples, trackPointDistanceMeters);
    results.push({
      participant,
      durationSeconds: Math.round((end - start) / 1000),
      phoneSamples: samples.length,
      referenceMeters: Number(referenceMeters.toFixed(1)),
      v5ErrorMeters: Number((v5Meters - referenceMeters).toFixed(1)),
      v6ErrorMeters: Number((v6Meters - referenceMeters).toFixed(1)),
      prototypeErrorMeters: Number((prototypeMeters - referenceMeters).toFixed(1)),
    });
  }
  if (!results.length) throw new Error(`No matching reference spans for ${participant}`);
  console.table(results);
}
