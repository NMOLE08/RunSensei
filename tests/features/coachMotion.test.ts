import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coachMotionSpec, selectedCoachForOwner } from '@/domain/coachMotion';

describe('coach motion policy', () => {
  it('uses one-shot gestures and looping contextual animations', () => {
    for (const coach of ['moss', 'jett'] as const) {
      for (const kind of ['opening', 'timer', 'timerAlternate', 'milestone'] as const) expect(coachMotionSpec(coach, kind).playOnce).toBe(true);
      for (const kind of ['waiting', 'recovery'] as const) expect(coachMotionSpec(coach, kind).playOnce).toBe(false);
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
test.each(catalog.assets)('maps a real artboard and state machine for $riveFile', ({ coach, riveFile, durationMs }) => {
  const kind = riveFile.includes('Opening') ? 'opening' : riveFile.includes('Waiting') ? 'waiting' : riveFile.includes('Milestone') ? 'milestone' : riveFile.includes('Recovery') || riveFile.includes('Sleepy') ? 'recovery' : riveFile.includes('Wrist') ? 'timerAlternate' : 'timer';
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
