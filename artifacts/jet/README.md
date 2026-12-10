# Jett lip-sync assets

Processed from eight source PNGs and the original `source/jet intro.mp3` recording.
The original source PNGs were not present in this checkout when the folders were consolidated; the eight processed PNGs remain in `frames/`. The alignment report retains their historical source paths.

## Layout

- `source/`: the original Jett introduction recording. Add the original `mouth-*.png` files here if they become available.
- `animation/`: the opening and waiting Rive files supplied by the animator.
- `frames/`: normalized 512×576 transparent PNGs for X, A, B, C, D, E, F and G.
- `jett-mouths-4x2.png`: row-major contact sheet: X, A, B, C / D, E, F, G.
- `base/jett-base-X.png`: stationary normalized X reference frame.
- `audio/jett-intro.mp3`: original Jett recording copy.
- `audio/jett-intro.wav`: mono 16 kHz PCM input used by Rhubarb.
- `timing/jett-intro-mouth-cues.json`: Rhubarb 1.13.0 timing data.
- `timing/validation-report.json`: state, continuity and duration validation.
- `manifest.json`: sprite-to-state mapping and anchor information.
- `alignment-report.json`: source dimensions, translations and regional difference measurements.

## Timing generation

Rhubarb was run with PocketSphinx and `--extendedShapes GX`. This enables G and X but
disables H, because no H sprite was supplied. The resulting 115 cues are contiguous from
0.00 to 22.20 seconds and reference only the eight available sprites.

## Alignment warning

The inputs are eight whole-character redraws, not one stationary character with different
mouth layers. Nose alignment removes the largest translation, but ears, eyes, nose shape,
whiskers, muzzle, neck and clothing still vary. Full-frame playback can therefore shimmer.

Automatic transparent mouth overlays were not produced because cutting them from these
frames would either leave parts of the old mouth visible or overwrite changing muzzle and
whisker details. For a stable production mascot, use `base/jett-base-X.png` as the master
and manually redraw only the eight mouth/muzzle states while keeping every other pixel fixed.

## Reproduce

```powershell
node scripts/process-jett-lipsync.mjs

# Convert MP3 to Rhubarb-compatible WAV using a local FFmpeg executable.
ffmpeg -y -i "artifacts/jet/source/jet intro.mp3" -ac 1 -ar 16000 -c:a pcm_s16le `
  "artifacts/jet/audio/jett-intro.wav"

rhubarb -r pocketSphinx -f json --extendedShapes GX `
  -o "artifacts/jet/timing/jett-intro-mouth-cues.json" `
  "artifacts/jet/audio/jett-intro.wav"

node scripts/validate-jett-lipsync.mjs
```

## Animated exports (2026-12-07)

User-supplied animated WebP files are preserved in `animation/` beside the matching Rive exports. See [the animation catalog](../mascot-animation-catalog.json) for measured durations, frame counts and SHA-256 hashes, and [the placement review](../../docs/mascot-animation-placements.md) for page/position recommendations. Android uses animated WebP for coach motion. Other supported platforms use Rive.
