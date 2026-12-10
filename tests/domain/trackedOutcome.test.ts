import { meetsPrescriptionTarget } from '@/domain/training/trackedOutcome';

describe('tracked workout target matching', () => {
  it('accepts a duration-only timer run that meets the authored duration', () => {
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { durationSeconds: 1800, source: 'timer_only' })).toBe(true);
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { durationSeconds: 1799, source: 'timer_only' })).toBe(false);
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { source: 'timer_only' })).toBe(false);
  });

  it('requires every authored target to be met', () => {
    const target = { durationSeconds: 1800, distanceMeters: 5000 };
    expect(meetsPrescriptionTarget(target, { durationSeconds: 1800, distanceMeters: 5000, source: 'gps' })).toBe(true);
    expect(meetsPrescriptionTarget(target, { durationSeconds: 1801, distanceMeters: 5001, source: 'gps' })).toBe(true);
    expect(meetsPrescriptionTarget(target, { durationSeconds: 1799, distanceMeters: 5000, source: 'gps' })).toBe(false);
    expect(meetsPrescriptionTarget(target, { durationSeconds: 1800, distanceMeters: 4999, source: 'gps' })).toBe(false);
    expect(meetsPrescriptionTarget(target, { durationSeconds: 1800, source: 'gps' })).toBe(false);
  });

  it('requires a real distance for distance-only targets and rejects timer-only distance', () => {
    expect(meetsPrescriptionTarget({ distanceMeters: 5000 }, { distanceMeters: 5000, source: 'gps' })).toBe(true);
    expect(meetsPrescriptionTarget({ distanceMeters: 5000 }, { distanceMeters: 4999, source: 'gps' })).toBe(false);
    expect(meetsPrescriptionTarget({ distanceMeters: 5000 }, { durationSeconds: 1800, source: 'timer_only' })).toBe(false);
    expect(meetsPrescriptionTarget({ distanceMeters: 5000 }, { distanceMeters: 6000, source: 'timer_only' })).toBe(false);
  });

  it('rejects missing, malformed, and targetless measurements', () => {
    expect(meetsPrescriptionTarget({}, { durationSeconds: 1800 })).toBe(false);
    expect(meetsPrescriptionTarget({ durationSeconds: Number.NaN }, { durationSeconds: 1800 })).toBe(false);
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { durationSeconds: Number.NaN })).toBe(false);
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { durationSeconds: 0 })).toBe(false);
    expect(meetsPrescriptionTarget({ durationSeconds: 1800, distanceMeters: 0 }, { durationSeconds: 1800, distanceMeters: 5000 })).toBe(false);
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { durationSeconds: '1800', source: 'timer_only' })).toBe(true);
  });

  it('explicit distance priority: distance target is required even when duration is met', () => {
    expect(meetsPrescriptionTarget({ distanceMeters: 5000 }, { durationSeconds: 9999, distanceMeters: 5000, source: 'gps' })).toBe(true);
    expect(meetsPrescriptionTarget({ distanceMeters: 5000 }, { durationSeconds: 9999, source: 'gps' })).toBe(false);
  });

  it('timer-only invalid inputs', () => {
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { durationSeconds: -1, source: 'timer_only' })).toBe(false);
    expect(meetsPrescriptionTarget({ durationSeconds: 1800 }, { durationSeconds: NaN, source: 'timer_only' })).toBe(false);
  });
});
