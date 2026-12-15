import { wgs84Distance } from '../../domain/tracking/wgs84.ts';

type Position = { latitude: number; longitude: number; accuracyMeters: number; emulated: boolean };
export type MapLocationFix = Position & { moving: boolean };
export type MapLocationEstimate = Position & { radiusMeters: number };

function roundedRadius(meters: number) {
  return Math.max(5, Math.ceil(meters / 5) * 5);
}

/** Stabilizes the display only. Workout recording owns its GPS evidence. */
export function createMapLocationEstimate() {
  let anchor: MapLocationFix | null = null;
  let candidate: MapLocationFix | null = null;
  let candidateCount = 0;
  let movementCount = 0;
  let tighteningCount = 0;
  let estimate: MapLocationEstimate | null = null;

  function moveTo(fix: MapLocationFix) {
    anchor = fix;
    candidate = null;
    candidateCount = 0;
    tighteningCount = 0;
    estimate = { ...fix, radiusMeters: roundedRadius(fix.accuracyMeters) };
    return estimate;
  }

  return {
    clear() {
      anchor = null;
      candidate = null;
      candidateCount = 0;
      movementCount = 0;
      tighteningCount = 0;
      estimate = null;
    },
    update(fix: MapLocationFix): MapLocationEstimate {
      if (!anchor || !estimate || anchor.emulated !== fix.emulated) return moveTo(fix);

      movementCount = fix.moving ? Math.min(movementCount + 1, 2) : 0;
      const displacement = wgs84Distance(anchor, fix);
      const combinedAccuracy = Math.hypot(anchor.accuracyMeters, fix.accuracyMeters);
      const movementThreshold = Math.max(3, Math.min(8, combinedAccuracy * 0.4));
      const movementIsPlausible = displacement <= Math.max(25, combinedAccuracy * 2);
      if (movementCount === 2 && displacement >= movementThreshold && movementIsPlausible) return moveTo(fix);

      // In the absence of confident speed, require several nearby fixes
      // beyond the anchor's uncertainty before treating a jump as movement.
      const beyondUncertainty = displacement >= Math.max(8, combinedAccuracy * 1.5);
      const improvesAccuracy = fix.accuracyMeters * 2 <= anchor.accuracyMeters && displacement >= 4;
      if (beyondUncertainty || improvesAccuracy) {
        const nearbyCandidate = candidate && wgs84Distance(candidate, fix) <= Math.max(8, candidate.accuracyMeters, fix.accuracyMeters);
        candidateCount = nearbyCandidate ? candidateCount + 1 : 1;
        candidate = fix;
        if (candidateCount >= 3) return moveTo(fix);
      } else {
        candidate = null;
        candidateCount = 0;
      }

      // Enclose the latest fix's reported uncertainty even when the visual
      // anchor stays put. Shrink only after three consistently better readings.
      const radiusMeters = roundedRadius(displacement + fix.accuracyMeters);
      tighteningCount = radiusMeters < estimate.radiusMeters ? tighteningCount + 1 : 0;
      if (radiusMeters > estimate.radiusMeters || tighteningCount >= 3) {
        estimate = { ...estimate, radiusMeters };
        tighteningCount = 0;
      }
      return estimate;
    },
  };
}
