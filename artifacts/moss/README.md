# Moss lip-sync assets

Processed from the eight source JPEGs and original recording in `source/`.
The original files were not modified.

## Layout

- `source/`: the original eight `moss-*.jpg` frames and `moss intor.mp3` recording.
- `animation/`: the opening and waiting Rive files supplied by the animator.
- `frames/`: normalized 674×736 transparent PNGs for X, A, B, C, D, E, F and G.
- `moss-mouths-4x2.png`: row-major contact sheet: X, A, B, C / D, E, F, G.
- `base/moss-base-X.png`: normalized neutral reference.
- `audio/moss-intro.mp3`: original Moss recording copy.
- `audio/moss-intro.wav`: mono 16 kHz PCM input used by Rhubarb.
- `timing/moss-intro-mouth-cues.json`: Rhubarb timing data.
- `timing/validation-report.json`: state, continuity and duration validation.
- `manifest.json`: sprite-to-state mapping and audio hashes.
- `alignment-report.json`: background-removal and regional difference measurements.

## Important visual limitations

The inputs are complete-character JPEG redraws, not a stationary mascot with
interchangeable mouth layers. Their eyes, head, shell, jacket, zipper and logo
are not pixel-identical. The G source also contains a pale geometric artifact
over the lower-right jacket; it is preserved rather than silently retouched.
Physical-device switching may therefore jitter. Manual artwork correction is
recommended before treating these frames as production-final.

Background removal uses edge-connected near-white flood fill. It avoids using
all light pixels globally so the eyes and cream jacket are retained, but the
anti-aliased outline still needs Android visual review.

## Animated exports (2026-12-07)

User-supplied animated WebP files are preserved in `animation/` beside the matching Rive exports. See [the animation catalog](../mascot-animation-catalog.json) for measured durations, frame counts and SHA-256 hashes, and [the placement review](../../docs/mascot-animation-placements.md) for page/position recommendations. Android uses animated WebP for coach motion. Other supported platforms use Rive.
