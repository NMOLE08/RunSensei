// Thin-film soap bubble: undulating pearl shell, flowing iridescent ribbons and glints.
// Pure procedural Lottie data — no React, assets or runtime dependencies.

type Pt = [number, number];
type GradStop = [number, number, number, number];
type AlphaStop = [number, number];
type PathShape = { c: true; v: Pt[]; i: Pt[]; o: Pt[] };

const TAU = Math.PI * 2;
const CENTER: Pt = [50, 50];
const BASE_RADIUS = 43;
const SHELL_VERTICES = 16;
const DURATION_FRAMES = 240;
const INTERVALS = 20;
const FRAME_STEP = DURATION_FRAMES / INTERVALS;
const KEYFRAMES = INTERVALS + 1;

/** Round coordinates and tangent handles to 0.01px. */
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** Polar thin-film contour. The eccentricity breathes over time so the shell is sometimes nearly round. */
function pointAt(angle: number, time: number, inset = 0): Pt {
  const wobble =
    (0.075 + 0.026 * Math.sin(2 * time)) * Math.cos(2 * angle - 2 * time) +
    (0.032 + 0.012 * Math.cos(3 * time)) * Math.sin(3 * angle + 2 * time) +
    0.011 * Math.cos(4 * angle - time);
  const radius = BASE_RADIUS * (1 + wobble) - inset;
  return [r2(CENTER[0] + radius * Math.cos(angle)), r2(CENTER[1] + radius * Math.sin(angle))];
}

/** Smooth closed shape: outgoing tangent = neighbours' difference / 6; incoming is its opposite. */
function shapeFromPoints(points: Pt[], pointy: number[] = []): PathShape {
  const tangents = points.map((_, index) => {
    if (pointy.includes(index)) return [0, 0] as Pt;
    const prev = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    return [r2((next[0] - prev[0]) / 6), r2((next[1] - prev[1]) / 6)] as Pt;
  });
  return { c: true, v: points, i: tangents.map(([x, y]) => [r2(-x), r2(-y)] as Pt), o: tangents };
}

function shellPointsAt(time: number): Pt[] {
  return Array.from({ length: SHELL_VERTICES }, (_, i) => pointAt((i / SHELL_VERTICES) * TAU, time));
}

type Crescent = {
  start: number;
  arc: number;
  inset: number;
  thick: number;
  flowAmp: number;
  flowFreq: number;
  flowPhase: number;
  swell: number;
  swellFreq: number;
  swellPhase: number;
};

/** Crescent ribbon: 7 points out along the contour, 5 back inside it; both tips are pointy. */
function crescentPoints(crescent: Crescent, time: number): Pt[] {
  const start = crescent.start + crescent.flowAmp * Math.sin(crescent.flowFreq * time + crescent.flowPhase);
  const thick = crescent.thick * (1 + crescent.swell * Math.sin(crescent.swellFreq * time + crescent.swellPhase));
  const outer = Array.from({ length: 7 }, (_, i) => pointAt(start + (crescent.arc * i) / 6, time, crescent.inset));
  const inner = Array.from({ length: 5 }, (_, i) => {
    const u = (i + 1) / 6;
    return pointAt(start + crescent.arc * u, time, crescent.inset + Math.sin(Math.PI * u) * thick);
  }).reverse();
  return [...outer, ...inner];
}

/** One keyframe per interval plus a closing frame; step INTERVALS wraps to time 0, so the final frame equals the first. */
function animatedPath(sample: (time: number) => Pt[], pointy: number[] = []) {
  return {
    a: 1,
    k: Array.from({ length: KEYFRAMES }, (_, step) => {
      return {
        t: step * FRAME_STEP,
        s: [shapeFromPoints(sample(((step % INTERVALS) / INTERVALS) * TAU), pointy)],
        i: { x: [0.667], y: [0.667] },
        o: { x: [0.333], y: [0.333] },
      };
    }),
  };
}

function flattenStops(stops: GradStop[]): number[] {
  return stops.flat();
}

function gradientFill(stops: GradStop[], from: Pt, to: Pt, kind: 1 | 2, opacity: number, alphas?: AlphaStop[]) {
  return {
    ty: 'gf',
    o: { a: 0, k: opacity },
    r: 1,
    bm: 0,
    // With alpha stops, Lottie's flattened gradient appends pos/alpha pairs after the RGB stops; p stays the colour count.
    g: {
      p: stops.length,
      k: { a: 0, k: alphas ? [...flattenStops(stops), ...alphas.flat()] : flattenStops(stops) },
    },
    s: { a: 0, k: from },
    e: { a: 0, k: to },
    t: kind,
    h: { a: 0, k: 0 },
    a: { a: 0, k: 0 },
  };
}

/** Small radial film reflection near the rim, fading to transparent at its radius. */
function filmLight(center: Pt, radius: number, stops: GradStop[]) {
  return gradientFill(stops, center, [center[0] + radius, center[1]], 2, 68, [
    [0, 0.9],
    [0.26, 0.72],
    [0.53, 0.43],
    [0.78, 0.09],
    [1, 0],
  ]);
}

function gradientStroke(stops: GradStop[], from: Pt, to: Pt, opacity: number, width: number) {
  return {
    ty: 'gs',
    o: { a: 0, k: opacity },
    w: { a: 0, k: width },
    lc: 2,
    lj: 2,
    ml: 4,
    bm: 0,
    g: { p: stops.length, k: { a: 0, k: flattenStops(stops) } },
    s: { a: 0, k: from },
    e: { a: 0, k: to },
    t: 1,
    r: 1,
  };
}

function flatFill(color: [number, number, number, number], opacity: number) {
  return { ty: 'fl', c: { a: 0, k: color }, o: { a: 0, k: opacity }, r: 1, bm: 0 };
}

type Paint = ReturnType<typeof gradientFill> | ReturnType<typeof gradientStroke> | ReturnType<typeof flatFill>;

function identityTransform() {
  return {
    ty: 'tr',
    p: { a: 0, k: [0, 0] },
    a: { a: 0, k: [0, 0] },
    s: { a: 0, k: [100, 100] },
    r: { a: 0, k: 0 },
    o: { a: 0, k: 100 },
    sk: { a: 0, k: 0 },
    sa: { a: 0, k: 0 },
  };
}

function shapeGroup(name: string, path: ReturnType<typeof animatedPath>, paints: Paint[]) {
  return {
    ty: 'gr',
    nm: name,
    np: paints.length + 2,
    it: [{ ty: 'sh', ks: path }, ...paints, identityTransform()],
  };
}

type Ribbon = Crescent & { name: string; paint: Paint };

// Foreground crescents, topmost first: glints, then vivid rim ribbons. Angles are screen radians (0 east, PI/2 south).
// Each glint shares its ribbon's flow, so it stays on the coloured band as the band slides.
const RIBBONS: Ribbon[] = [
  {
    name: 'Glint long top-left',
    start: -2.75,
    arc: 0.84,
    inset: 5.8,
    thick: 3.8,
    flowAmp: 0.52,
    flowFreq: 1,
    flowPhase: 0.9,
    swell: 0.22,
    swellFreq: 2,
    swellPhase: 1.1,
    paint: flatFill([1, 1, 1, 1], 100),
  },
  {
    name: 'Glint short top-left',
    start: -2.48,
    arc: 0.22,
    inset: 10.5,
    thick: 2.6,
    flowAmp: 0.52,
    flowFreq: 1,
    flowPhase: 0.9,
    swell: 0.28,
    swellFreq: 1,
    swellPhase: 0.4,
    paint: flatFill([1, 1, 1, 1], 100),
  },
  {
    name: 'Glint bottom-right',
    start: 0.4,
    arc: 0.67,
    inset: 5.5,
    thick: 3.2,
    flowAmp: 0.58,
    flowFreq: 2,
    flowPhase: 2.4,
    swell: 0.24,
    swellFreq: 2,
    swellPhase: 3.4,
    paint: flatFill([1, 1, 1, 1], 100),
  },
  {
    name: 'Vivid ribbon top',
    start: -2.9,
    arc: 1.8,
    inset: 1.2,
    thick: 4.3,
    flowAmp: 0.52,
    flowFreq: 1,
    flowPhase: 0.9,
    swell: 0.52,
    swellFreq: 2,
    swellPhase: 0.9,
    paint: gradientFill(
      [
        [0, 1, 0.2, 0.68],
        [0.25, 0.62, 0.3, 1],
        [0.5, 0.12, 0.5, 1],
        [0.75, 0, 0.88, 1],
        [1, 0.45, 1, 0.85],
      ],
      [8, 40],
      [63, 12],
      1,
      88,
    ),
  },
  {
    name: 'Vivid sparkling ribbon bottom-right',
    start: -0.1,
    arc: 1.5,
    inset: 1,
    thick: 4.7,
    flowAmp: 0.58,
    flowFreq: 2,
    flowPhase: 2.4,
    swell: 0.49,
    swellFreq: 1,
    swellPhase: 2.2,
    paint: gradientFill(
      [
        [0, 0.1, 0.9, 1],
        [0.25, 0.15, 0.55, 1],
        [0.5, 0.62, 0.38, 1],
        [0.75, 1, 0.32, 0.74],
        [1, 1, 0.74, 0.42],
      ],
      [88, 32],
      [55, 87],
      1,
      80,
    ),
  },
  {
    name: 'Vivid ribbon bottom-left',
    start: 1.3,
    arc: 2.05,
    inset: 2.2,
    thick: 3.9,
    flowAmp: 0.46,
    flowFreq: 1,
    flowPhase: 3.8,
    swell: 0.55,
    swellFreq: 2,
    swellPhase: 2.8,
    paint: gradientFill(
      [
        [0, 1, 0.72, 0.22],
        [0.25, 0.45, 1, 0.78],
        [0.5, 0, 0.9, 1],
        [0.75, 0.12, 0.48, 1],
        [1, 1, 0.28, 0.7],
      ],
      [62, 86],
      [7, 57],
      1,
      86,
    ),
  },
];

// Back group, front to back: fine prismatic rim stroke, three soft radial film lights fading into the centre,
// a softly light pearl surface, then the broad pale lavender pearl body behind it. All share the one shell path.
const shellGroup = shapeGroup('Pearl shell', animatedPath(shellPointsAt), [
  gradientStroke(
    [
      [0, 1, 0.36, 0.76],
      [0.34, 1, 0.78, 0.3],
      [0.67, 0.2, 0.85, 1],
      [1, 0.36, 0.32, 1],
    ],
    [7, 9],
    [93, 91],
    80,
    0.85,
  ),
  filmLight([20, 77], 34, [
    [0, 0.87, 0.98, 1],
    [0.26, 0.08, 0.88, 0.86],
    [0.53, 0.12, 0.58, 1],
    [0.78, 0.45, 0.5, 1],
    [1, 1, 1, 1],
  ]),
  filmLight([56, 8], 37, [
    [0, 1, 0.85, 0.55],
    [0.26, 0.8, 0.65, 1],
    [0.53, 1, 0.3, 0.62],
    [0.78, 1, 0.72, 0.45],
    [1, 1, 1, 1],
  ]),
  filmLight([89, 65], 32, [
    [0, 1, 1, 1],
    [0.26, 0.55, 1, 0.85],
    [0.53, 0.35, 0.75, 1],
    [0.78, 0.65, 0.35, 1],
    [1, 1, 1, 1],
  ]),
  gradientFill(
    [
      [0, 1, 1, 1],
      [0.54, 1, 1, 1],
      [0.78, 0.87, 0.82, 0.99],
      [0.93, 0.56, 0.4, 0.94],
      [1, 0.25, 0.85, 1],
    ],
    [50, 46],
    [50, 94],
    2,
    30,
  ),
  gradientFill(
    [
      [0, 1, 0.98, 0.93],
      [0.54, 0.96, 0.92, 1],
      [0.78, 0.88, 0.82, 1],
      [1, 0.75, 0.68, 0.99],
    ],
    [50, 50],
    [50, 94],
    2,
    52,
  ),
]);

const ribbonGroups = RIBBONS.map((ribbon) =>
  shapeGroup(
    ribbon.name,
    animatedPath((time) => crescentPoints(ribbon, time), [0, 6]),
    [ribbon.paint],
  ),
);

export const soapFilm = {
  v: '5.9.0',
  fr: 30,
  ip: 0,
  op: DURATION_FRAMES,
  w: 100,
  h: 100,
  nm: 'Soap Film',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'Soap Film',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [0, 0] },
        a: { a: 0, k: [0, 0] },
        s: { a: 0, k: [100, 100] },
      },
      ao: 0,
      shapes: [...ribbonGroups, shellGroup],
      ip: 0,
      op: DURATION_FRAMES,
      st: 0,
      bm: 0,
    },
  ],
};
