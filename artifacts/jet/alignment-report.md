# Jett lip-sync asset report

- Source: eight separate PNG frames (not a combined sheet).
- Row-major output: X, A, B, C / D, E, F, G.
- Normalized frame size: 512 × 576.
- Alignment anchor: nose at (320, 350).
- Originals were not modified.

## Alignment translations

- X: source 471×529; translate (17, 19).
- A: source 473×527; translate (28, 18).
- B: source 473×528; translate (22, 38).
- C: source 473×528; translate (14, 17).
- D: source 474×526; translate (23, 40).
- E: source 473×527; translate (2, 39).
- F: source 473×527; translate (31, 38).
- G: source 473×528; translate (24, 18).

## Overlay feasibility

The inputs are whole-character redraws. Stable facial regions change between states, so a rectangular mouth overlay would introduce seams, ghosting, or overwrite original muzzle details. The normalized X frame is supplied as a stationary base; mouth overlays require manual redrawing/retouching against that base.

See `alignment-report.json` for regional pixel-difference measurements.