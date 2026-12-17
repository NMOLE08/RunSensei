// Regenerate the original matte flagstone artwork with `node scripts/generate-journey-stones.mjs`.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

const stones = [
  ['landing-1', 150, 132, 'C6D68B', '789653', 'E6EDB4', [[.08,.18],[.27,.07],[.69,.04],[.91,.17],[.97,.48],[.86,.82],[.64,.94],[.24,.91],[.05,.72]]],
  ['landing-2', 150, 132, 'B4CB79', '6C8E4C', 'DAE8A3', [[.12,.08],[.44,.04],[.78,.10],[.95,.31],[.92,.70],[.72,.92],[.36,.96],[.08,.81],[.03,.39]]],
  ['landing-3', 150, 132, 'D7DDA0', '879B5E', 'F1EFC4', [[.06,.28],[.21,.09],[.55,.04],[.88,.12],[.97,.43],[.89,.79],[.66,.95],[.29,.91],[.05,.70]]],
  ['link-1', 112, 92, 'C0D48A', '739253', 'E1ECB2', [[.05,.19],[.30,.06],[.74,.10],[.96,.26],[.91,.76],[.70,.94],[.24,.89],[.03,.69]]],
  ['link-2', 112, 92, 'A9C575', '65894D', 'D3E4A0', [[.09,.09],[.43,.03],[.83,.15],[.98,.40],[.87,.85],[.58,.96],[.19,.86],[.04,.57]]],
  ['link-3', 112, 92, 'D8DFA3', '849D61', 'F1EFC4', [[.06,.23],[.25,.05],[.67,.04],[.96,.23],[.94,.66],[.75,.92],[.34,.96],[.03,.72]]],
];

function roundedOutline(corners, width, height) {
  const points = corners.map(([x,y]) => [x * width, y * height]);
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const previous = points[(i + points.length - 1) % points.length];
    const current = points[i];
    const next = points[(i + 1) % points.length];
    const before = current.map((value, axis) => value * .82 + previous[axis] * .18);
    const after = current.map((value, axis) => value * .82 + next[axis] * .18);
    result.push(before);
    for (let t = 1; t <= 5; t++) {
      const fraction = t / 5;
      result.push([0,1].map((axis) => (1-fraction)**2 * before[axis] + 2*(1-fraction)*fraction * current[axis] + fraction**2 * after[axis]));
    }
  }
  return result;
}

function contains(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < (bx-ax) * (y-ay) / (by-ay) + ax) inside = !inside;
  }
  return inside;
}

function rgb(hex) { return [0,2,4].map((offset) => parseInt(hex.slice(offset, offset+2), 16)); }

mkdirSync('assets/images/journey', { recursive: true });
const scale = 3;
for (const [name, width, height, faceHex, edgeHex, rimHex, corners] of stones) {
  const png = new PNG({ width: width * scale, height: height * scale });
  const face = roundedOutline(corners, png.width, png.height);
  const edge = face.map(([x,y]) => [x, y + 6 * scale]);
  const inner = face.map(([x,y]) => [png.width/2 + (x-png.width/2) * .98, png.height/2 + (y-png.height/2) * .98]);
  const faceColor = rgb(faceHex), edgeColor = rgb(edgeHex), rimColor = rgb(rimHex);
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
    const color = contains(inner, x+.5, y+.5) ? faceColor : contains(face, x+.5, y+.5) ? rimColor : contains(edge, x+.5, y+.5) ? edgeColor : null;
    if (!color) continue;
    const pixel = (y * png.width + x) * 4;
    png.data[pixel] = color[0]; png.data[pixel+1] = color[1]; png.data[pixel+2] = color[2]; png.data[pixel+3] = 255;
  }
  writeFileSync(`assets/images/journey/${name}.png`, PNG.sync.write(png));
}
