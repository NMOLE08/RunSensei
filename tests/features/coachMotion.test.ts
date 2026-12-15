import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coachMotionSpec, selectedCoachForOwner } from '@/domain/coachMotion';

describe('coach motion policy', () => {
  it('uses one-shot gestures and looping contextual animations', () => {
    for (const coach of ['moss', 'jett'] as const) {
      for (const kind of ['opening', 'timer', 'timerAlternate', 'milestone'] as const) expect(coachMotionSpec(coach, kind).playOnce).toBe(true);
      for (const kind of ['waiting', 'recovery', 'headShake', 'takingNotes', 'goalPeek', 'onboardingNotes'] as const) expect(coachMotionSpec(coach, kind).playOnce).toBe(false);
    }
  });
  it('resolves only valid coach selections belonging to the current owner', () => {
    expect(selectedCoachForOwner('b', 'moss', { ownerId: 'a', coach: 'jett' })).toBe('moss');
    expect(selectedCoachForOwner('b', null, { ownerId: 'a', coach: 'jett' })).toBeNull();
    expect(selectedCoachForOwner(null, 'moss', { ownerId: 'a', coach: 'jett' })).toBeNull();
    expect(selectedCoachForOwner('b', 'invalid', { ownerId: 'b', coach: 'jett' })).toBe('jett');
  });
});

// Asset names are checked against the shipped binary, so mismatched artboard
// or machine wiring fails before a native build is attempted.
const root = join(__dirname, '../..');
const catalog = JSON.parse(readFileSync(join(root, 'artifacts/mascot-animation-catalog.json'), 'utf8')) as { assets: { coach: 'jett' | 'moss'; riveFile: string; durationMs: number }[] };
const nativeAssets = catalog.assets.filter(({ riveFile }) => !/Recovery Sleep Loop|Sleepy Wall Loop|Opening/.test(riveFile));
test.each(nativeAssets)('maps a real artboard and state machine for $riveFile', ({ coach, riveFile, durationMs }) => {
  const kind = riveFile.includes('Waiting') ? 'waiting' : riveFile.includes('Milestone') ? 'milestone' : riveFile.includes('Wrist') ? 'timerAlternate' : 'timer';
  const spec = coachMotionSpec(coach, kind);
  expect(spec.webpDurationMs).toBe(durationMs);
  const binary = readFileSync(join(root, riveFile));
  expect(binary.includes(Buffer.from(spec.artboard))).toBe(true);
  expect(binary.includes(Buffer.from(spec.stateMachine))).toBe(true);
  if (kind === 'timer' || kind === 'timerAlternate') {
    expect(binary.includes(Buffer.from('WorkoutTimer'))).toBe(true);
    expect(binary.includes(Buffer.from('timerUp'))).toBe(true);
    expect(spec.approvalAfterMs).toBeLessThan(spec.durationMs);
  }
  for (const pose of ['first', 'last']) {
    const still = readFileSync(join(root, `assets/coaches/${coach}-${kind}-${pose}.webp`));
    expect(still.includes(Buffer.from('ANIM'))).toBe(false);
    expect(still.subarray(8, 12).toString()).toBe('WEBP');
  }
});

test.each([
  ['moss', 'Moss', 'goalPeek'], ['jett', 'Jett', 'goalPeek'],
  ['moss', 'Moss', 'onboardingNotes'], ['jett', 'Jett', 'onboardingNotes'],
  ['moss', 'Moss', 'recovery'], ['jett', 'Jett', 'recovery'],
  ['moss', 'Moss', 'opening'], ['jett', 'Jett', 'opening'],
  ['moss', 'Moss', 'headShake'], ['jett', 'Jett', 'headShake'],
  ['moss', 'Moss', 'takingNotes'], ['jett', 'Jett', 'takingNotes'],
] as const)('bundles the %s %s %s animation', (coach, name, kind) => {
  const animationDir = join(root, 'artifacts', coach === 'jett' ? 'jet' : coach, 'animation');
  const base = join(animationDir, {
    goalPeek: `goal-peek/${name}-Goal-Peek`,
    onboardingNotes: `onboarding-notes/${name}-Onboarding-Notes`,
    opening: `hi-wave/${name}-Hi`,
    recovery: `${name} - Recovery Snore`,
    headShake: `head-nod/${name}-Head-Nod`,
    takingNotes: `taking-notes/${name}-Taking-Notes`,
  }[kind]);
  const webp = readFileSync(base + '.webp');
  let durationMs = 0;
  let frames = 0;
  for (let offset = 12; offset + 8 <= webp.length;) {
    const size = webp.readUInt32LE(offset + 4);
    if (webp.toString('ascii', offset, offset + 4) === 'ANMF') {
      frames += 1;
      durationMs += webp.readUIntLE(offset + 20, 3);
    }
    offset += 8 + size + size % 2;
  }
  expect(frames).toBeGreaterThan(1);
  expect(durationMs).toBe(coachMotionSpec(coach, kind).webpDurationMs);
  expect(readFileSync(base + '-ios.gif').subarray(0, 6).toString()).toBe('GIF89a');
  const still = { goalPeek: 'goal-peek', onboardingNotes: 'onboarding-notes', opening: 'hi', recovery: 'recovery-snore', headShake: 'head-shake', takingNotes: 'taking-notes' }[kind];
  expect(readFileSync(join(root, 'assets/coaches', `${coach}-${still}-still.webp`)).includes(Buffer.from('ANIM'))).toBe(false);
});
