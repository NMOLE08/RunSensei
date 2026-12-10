import { getJourneyWorkoutStatus, nextEligibleWorkoutId } from '@/features/execution/journeyWorkoutStatus';

const today = '2026-10-24';

describe('journey workout status presentation', () => {
  it('maps saved execution states to marker fills, copy, and next eligibility', () => {
    expect(getJourneyWorkoutStatus({ state: 'scheduled', date: today, today })).toMatchObject({ fill: '#A0A0A0', label: 'TODAY', checkmark: false, darkMarker: true, nextEligible: true, saved: true });
    expect(getJourneyWorkoutStatus({ state: 'scheduled', date: today, today, isNext: true })).toMatchObject({ fill: '#F9D442', label: 'TODAY', darkMarker: true, nextEligible: true });
    expect(getJourneyWorkoutStatus({ state: 'future', date: '2026-10-25', today })).toMatchObject({ fill: '#A0A0A0', label: 'UPCOMING', darkMarker: true, nextEligible: true });
    expect(getJourneyWorkoutStatus({ state: 'future', date: '2026-10-25', today, isNext: true })).toMatchObject({ fill: '#F9D442', label: 'NEXT RUN', nextEligible: true });
    expect(getJourneyWorkoutStatus({ state: 'completed', date: today, today })).toMatchObject({ fill: '#82CB8C', label: 'COMPLETED', checkmark: true, darkMarker: true, nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'skipped', date: today, today })).toMatchObject({ fill: '#F47373', label: 'MISSED', nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'past_unresolved', date: '2026-10-20', today })).toMatchObject({ fill: '#F47373', label: 'CHECK-IN NEEDED', nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'partial', date: today, today })).toMatchObject({ fill: '#F59A4C', label: 'INCOMPLETE', nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'unavailable', date: today, today })).toMatchObject({ tone: 'neutral', fill: null, label: 'UNAVAILABLE', nextEligible: false });
  });

  it('leaves saved outcomes and neutral states unchanged when isNext is passed', () => {
    expect(getJourneyWorkoutStatus({ state: 'completed', date: today, today, isNext: true })).toMatchObject({ fill: '#82CB8C', label: 'COMPLETED', nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'partial', date: today, today, isNext: true })).toMatchObject({ fill: '#F59A4C', label: 'INCOMPLETE', nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'skipped', date: today, today, isNext: true })).toMatchObject({ fill: '#F47373', label: 'MISSED', nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'past_unresolved', date: '2026-10-20', today, isNext: true })).toMatchObject({ fill: '#F47373', label: 'CHECK-IN NEEDED', nextEligible: false });
    expect(getJourneyWorkoutStatus({ state: 'unavailable', date: today, today, isNext: true })).toMatchObject({ tone: 'neutral', fill: null, label: 'UNAVAILABLE', nextEligible: false, darkMarker: false });
    expect(getJourneyWorkoutStatus({ date: '2026-10-20', today, isNext: true })).toMatchObject({ state: null, fill: null, label: null, saved: false });
  });

  it('keeps past previews neutral while today and future previews stay pending', () => {
    expect(getJourneyWorkoutStatus({ date: '2026-10-20', today })).toMatchObject({ state: null, tone: 'neutral', fill: null, label: null, saved: false, nextEligible: false });
    expect(getJourneyWorkoutStatus({ date: today, today })).toMatchObject({ state: 'scheduled', fill: '#A0A0A0', label: 'TODAY', darkMarker: true, saved: false, nextEligible: true });
    expect(getJourneyWorkoutStatus({ date: '2026-10-25', today })).toMatchObject({ state: 'future', fill: '#A0A0A0', label: 'UPCOMING', saved: false });
    expect(getJourneyWorkoutStatus({ date: '2026-10-25', today, isNext: true })).toMatchObject({ state: 'future', fill: '#F9D442', label: 'NEXT RUN' });
    expect(getJourneyWorkoutStatus({ date: today, today, isNext: true })).toMatchObject({ state: 'scheduled', fill: '#F9D442', label: 'TODAY' });
  });

  it('lets an explicit saved state win over the date preview', () => {
    expect(getJourneyWorkoutStatus({ state: 'skipped', date: '2026-10-30', today })).toMatchObject({ fill: '#F47373', label: 'MISSED', saved: true });
  });

  it('finds the next eligible workout chronologically with a stable same-date tie break', () => {
    const workouts = [
      { id: 'today', date: today },
      { id: 'tomorrow', date: '2026-10-25' },
      { id: 'later', date: '2026-10-26' },
    ];
    expect(nextEligibleWorkoutId(workouts, { today: 'completed', tomorrow: 'future', later: 'future' }, today)).toBe('tomorrow');
    expect(getJourneyWorkoutStatus({ state: 'future', date: '2026-10-25', today, isNext: true }).label).toBe('NEXT RUN');
    expect(nextEligibleWorkoutId(workouts, { today: 'scheduled', tomorrow: 'future' }, today)).toBe('today');
    expect(nextEligibleWorkoutId(workouts, { today: 'skipped', tomorrow: 'future' }, today)).toBe('tomorrow');
    expect(nextEligibleWorkoutId([{ id: 'b', date: today }, { id: 'a', date: today }], {}, today)).toBe('a');
  });

  it('highlights only the next stop across a mixed plan while saved outcomes stay colored', () => {
    const plan = [
      { id: 'past-completed', date: '2026-10-20', state: 'completed' },
      { id: 'past-partial', date: '2026-10-21', state: 'partial' },
      { id: 'past-missed', date: '2026-10-22', state: 'past_unresolved' },
      { id: 'past-skipped', date: '2026-10-23', state: 'skipped' },
      { id: 'unavailable', date: today, state: 'unavailable' },
      { id: 'today', date: today, state: 'scheduled' },
      { id: 'later-this-week', date: '2026-10-25', state: 'future' },
      { id: 'next-week', date: '2026-11-01', state: 'future' },
    ] as const;
    const states = Object.fromEntries(plan.map(({ id, state }) => [id, state] as const));
    const nextId = nextEligibleWorkoutId(plan, states, today);
    const statuses = Object.fromEntries(
      plan.map(({ id, date, state }) => [id, getJourneyWorkoutStatus({ state, date, today, isNext: id === nextId })] as const),
    );

    expect(nextId).toBe('today');
    expect(plan.filter(({ id }) => statuses[id].fill === '#F9D442').map(({ id }) => id)).toEqual(['today']);
    expect(statuses['today']).toMatchObject({ fill: '#F9D442', label: 'TODAY', darkMarker: true, nextEligible: true });
    expect(statuses['later-this-week']).toMatchObject({ state: 'future', tone: 'pending', fill: '#A0A0A0', darkMarker: true, nextEligible: true, label: 'UPCOMING' });
    expect(statuses['next-week']).toMatchObject({ state: 'future', tone: 'pending', fill: '#A0A0A0', darkMarker: true, nextEligible: true, label: 'UPCOMING' });
    expect(statuses['past-completed']).toMatchObject({ fill: '#82CB8C', label: 'COMPLETED' });
    expect(statuses['past-partial']).toMatchObject({ fill: '#F59A4C', label: 'INCOMPLETE' });
    expect(statuses['past-missed']).toMatchObject({ fill: '#F47373', label: 'CHECK-IN NEEDED' });
    expect(statuses['past-skipped']).toMatchObject({ fill: '#F47373', label: 'MISSED' });
    expect(statuses['unavailable']).toMatchObject({ tone: 'neutral', fill: null, label: 'UNAVAILABLE' });
  });
});
