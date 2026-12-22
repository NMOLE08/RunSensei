import { bubbleSpot } from '@/features/onboarding/weekLayout';

const screens = [
  [240, 150],
  [350, 242],
  [560, 274],
  [240, 274],
  [560, 150],
] as const;

describe('bubbleSpot', () => {
  it.each(screens)('invariants at %s x %s, counts 1-7', (width, height) => {
    for (let count = 1; count <= 7; count++) {
      const spots = Array.from({ length: count }, (_, rank) => bubbleSpot(width, height, count, rank));
      const { size } = spots[0]!;
      expect(new Set(spots.map((spot) => spot.size)).size).toBe(1);
      spots.forEach((spot) => {
        expect(spot.x - size / 2).toBeGreaterThanOrEqual(12 - 1e-6);
        expect(spot.x + size / 2).toBeLessThanOrEqual(width - 12 + 1e-6);
        expect(spot.y - size / 2).toBeGreaterThanOrEqual(12 - 1e-6);
        expect(spot.y + size / 2).toBeLessThanOrEqual(height - 12 + 1e-6);
      });
      spots.slice(1).forEach((spot, i) => {
        expect(spot.x).toBeGreaterThan(spots[i]!.x);
        expect(spot.x - spots[i]!.x - 6).toBeGreaterThan(size);
      });
      if (count === 1) {
        expect(spots[0]!.x).toBeCloseTo(width / 2, 5);
        expect(spots[0]!.y).toBeCloseTo(height / 2, 5);
      }
      if (count === 3) {
        expect(spots[1]!.y).toBeLessThan(spots[0]!.y);
        expect(spots[1]!.y).toBeLessThan(spots[2]!.y);
      }
    }
  });
});
