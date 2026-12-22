const GAP = 10;
const PADDING = 12;

export function bubbleSpot(
  width: number,
  height: number,
  count: number,
  rank: number,
): { x: number; y: number; size: number } {
  const n = Math.min(7, Math.max(1, Math.trunc(count) || 1));
  const r = Math.min(n - 1, Math.max(0, Math.trunc(rank) || 0));

  let size = Math.min(110, (width - 48) / 3, (height - 32) * 0.66);
  if (n > 3) {
    size = Math.min(size, (width - 2 * PADDING - (n - 1) * GAP) / n);
  }

  const total = n * size + (n - 1) * GAP;
  const x = (width - total) / 2 + size / 2 + r * (size + GAP);

  let y = height / 2;
  if (n === 2) {
    y += (r === 0 ? 0.09 : -0.09) * height;
  } else if (n > 2) {
    const t = r / (n - 1);
    y -= Math.sin(Math.PI * t) * 0.11 * height;
    // Slight tilt keeps larger arcs from looking perfectly symmetric.
    if (n > 3) y += (0.5 - t) * 0.03 * height;
  }

  return { x, y, size };
}
