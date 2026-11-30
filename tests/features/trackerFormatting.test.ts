import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from '@/features/tracker/trackerFormatting';

describe('tracker display formatting', () => {
  it('converts display units without changing stored metre or seconds-per-kilometre evidence', () => {
    expect(formatTrackerDistance(5_000, 'metric')).toBe('5.00');
    expect(formatTrackerDistance(1_609.344, 'imperial')).toBe('1.00');
    expect(formatTrackerPace(300, 'metric')).toBe('5:00');
    expect(formatTrackerPace(300, 'imperial')).toBe('8:03');
    expect(distanceUnit('imperial')).toBe('mi');
    expect(paceUnit('metric')).toBe('min/km');
  });

  it('keeps unavailable measurements unavailable instead of displaying zero', () => {
    expect(formatTrackerDistance(null, 'metric')).toBe('—');
    expect(formatTrackerDistance(Number.NaN, 'metric')).toBe('—');
    expect(formatTrackerPace(null, 'metric')).toBe('—');
    expect(formatTrackerPace(0, 'metric')).toBe('—');
  });

  it('formats long activity durations without wrapping the hour into minutes', () => {
    expect(formatTrackerTime(65_000)).toBe('1:05');
    expect(formatTrackerTime(3_723_000)).toBe('1:02:03');
    expect(formatTrackerTime(-1)).toBe('—');
  });
});
