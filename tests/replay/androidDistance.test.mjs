// Run with Node 22+: node --experimental-strip-types --test tests/replay/androidDistance.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replayAndroidFixes } from '../../scripts/replay-android-fixes.mjs';

function squareRoute({ speed, duration, noise, speedScale, phase }) {
  const points = [];
  const side = speed * 180;
  for (let second = 0; second <= duration; second += 1) {
    // Drop seven consecutive fixes at different positions on each lap.
    const cycle = (second + phase * 19) % 281;
    if (second > 0 && second < duration && cycle >= 125 && cycle < 132) continue;
    const time = second > 0 && second < duration ? second + 0.09 * Math.sin(second * 1.7) : second;
    const leg = Math.floor(time / 180) % 4;
    const along = (time % 180) * speed;
    const east = [along, side, side - along, 0][leg];
    const north = [0, along, side, side - along][leg];
    const jitter = noise * Math.sin(second * 2.1 + phase);
    points.push({
      latitude: (north + jitter) / 110574.2758,
      longitude: (east - jitter) / 111319.4908,
      timestampMs: Math.round(1700000000000 + time * 1000),
      elapsedRealtimeMs: Math.round(500000 + time * 1000),
      accuracyMeters: 3,
      speedMetersPerSecond: speed * speedScale,
      speedAccuracyMetersPerSecond: 0.2,
    });
  }
  return points;
}

for (const phase of [0, 1, 2]) {
  test(`42 km run with cornering, lateral noise and repeated missed fixes, phase ${phase}`, (context) => {
    const points = squareRoute({ speed: 3, duration: 14000, noise: 0.65, speedScale: 1, phase });
    const result = replayAndroidFixes(points, 11);
    context.diagnostic(`live ${result.live.toFixed(2)} m, saved ${result.saved.toFixed(2)} m`);
    assert.ok(result.reachedFinish);
    assert.ok(Math.abs(result.live - 42000) <= 10, `live ${result.live}`);
    assert.ok(Math.abs(result.saved - 42000) <= 12, `saved ${result.saved}`);
  });

  test(`900 m walk with biased speed and repeated missed fixes, phase ${phase}`, (context) => {
    const points = squareRoute({ speed: 1.25, duration: 720, noise: 0.3, speedScale: 0.9, phase });
    const result = replayAndroidFixes(points, 11);
    context.diagnostic(`live ${result.live.toFixed(2)} m, saved ${result.saved.toFixed(2)} m`);
    assert.ok(result.reachedFinish);
    assert.ok(Math.abs(result.live - 900) <= 6, `live ${result.live}`);
    assert.ok(Math.abs(result.live - 900) <= 6, `live ${result.live}`);
  });
}

test('regular position jitter and a rejected jump never create a stationary workout distance', () => {
  const fixes = Array.from({ length: 280 }, (_, second) => ({
    latitude: 19 + 0.000007 * Math.sin(second * 1.8),
    longitude: 73 + 0.000007 * Math.cos(second * 2.3) + (second === 90 ? 0.0008 : 0),
    timestampMs: 1700000000000 + second * 1000,
    elapsedRealtimeMs: 500000 + second * 1000,
    accuracyMeters: 3,
    speedMetersPerSecond: 0.12,
    speedAccuracyMetersPerSecond: 0.2,
  }));
  const result = replayAndroidFixes(fixes, 11);
  assert.equal(result.live, 0);
  assert.equal(result.saved, 0);
});
