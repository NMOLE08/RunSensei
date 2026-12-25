import { createReplay, replayReducer, replayScreens } from '@/features/onboarding/replayState';

const next = { type: 'next', experimental: false } as const;
const back = { type: 'back', experimental: false } as const;

function review() {
  let state = createReplay('UTC');
  for (const screen of replayScreens(state, false)) {
    expect(state.part).toBe(screen.id);
    if (screen.id === 'coach') return replayReducer(state, { type: 'coach', coach: 'jett' });
    state = replayReducer(state, next);
  }
  throw new Error('Review screen missing');
}

it('starts fresh with no account identity or answers from a previous run', () => {
  const first = createReplay('UTC');
  const edited = replayReducer(first, {
    type: 'update',
    change: { ownerId: 'account-id', goal: '10k', trainingDays: [1, 3] },
  });
  expect(edited.draft).toMatchObject({ ownerId: 'replay', goal: '10k', trainingDays: [1, 3] });
  const reopened = createReplay('UTC');
  expect(reopened.draft).toMatchObject({ goal: '5k', trainingDays: [], coachId: null });
  expect(reopened).toEqual(first);
  expect(reopened.draft.trainingDays).not.toBe(first.draft.trainingDays);
});

it('can discard or apply changes while reviewing the preview', () => {
  const original = review();
  const coachEdit = replayReducer(original, { type: 'edit', part: 'coach' });
  expect(replayReducer(coachEdit, { type: 'coach', coach: 'moss' })).toMatchObject({
    part: 'assessment',
    phase: 'questions',
    beforeEdit: null,
    draft: { coachId: 'moss', coachIntroAcknowledged: true },
  });
  const edit = replayReducer(original, { type: 'edit', part: 'goal-choice' });
  const changed = replayReducer(edit, { type: 'update', change: { goal: '10k' } });
  expect(replayReducer(changed, back)).toEqual(original);
  expect(replayReducer(changed, next)).toMatchObject({
    part: 'assessment',
    beforeEdit: null,
    draft: { goal: '10k' },
  });
});

it('supports the welcome, optional profile, conditional questions and tour without a real coach change', () => {
  const summary = review();
  expect(summary).toMatchObject({ phase: 'questions', part: 'assessment', draft: { coachId: 'jett' } });
  expect(replayReducer(summary, back).part).toBe('coach');
  const welcome = replayReducer(summary, next);
  expect(welcome).toMatchObject({ phase: 'welcome', draft: { coachId: 'jett', coachIntroAcknowledged: true } });
  expect(createReplay('UTC').draft.coachId).toBeNull();
  let state = replayReducer(welcome, { type: 'profile' });
  expect(state.part).toBe('running-history');
  expect(replayReducer(state, back).phase).toBe('welcome');
  expect(replayScreens(state, false).map((screen) => screen.id)).not.toContain('performance-context');
  state = replayReducer(state, { type: 'update', change: { performanceDate: '2026-01-01' } });
  const screens = replayScreens(state, false);
  expect(screens.map((screen) => screen.id)).toContain('performance-context');
  for (const screen of screens) {
    expect(state.part).toBe(screen.id);
    state = replayReducer(state, next);
  }
  expect(state.phase).toBe('welcome');
  expect(replayReducer(state, { type: 'tour' }).phase).toBe('tour');
});
