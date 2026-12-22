import { canConfirmCoach, CoachIntroductionCoordinator } from '@/domain/coachSelection';

function harness() {
  const calls: string[] = [];
  const player = (name: string) => ({
    status: 'readyToPlay',
    pause: () => calls.push('pause:' + name),
    replay: () => calls.push('replay:' + name),
  });
  const players = { moss: player('moss'), jett: player('jett') };
  return { calls, players, coordinator: new CoachIntroductionCoordinator(players) };
}

describe('coach selection introduction coordination', () => {
  it('requires a selected coach whose intro completed or was explicitly skipped', () => {
    expect(canConfirmCoach(null, new Set())).toBe(false);
    expect(canConfirmCoach('moss', new Set())).toBe(false);
    expect(canConfirmCoach('moss', new Set(['moss']))).toBe(true);
  });

  it('pauses the previous video before switching or replaying from the beginning', () => {
    const { calls, coordinator } = harness();
    coordinator.play('moss');
    coordinator.play('jett');
    coordinator.play('jett');
    expect(coordinator.current).toBe('jett');
    expect(calls).toEqual(['replay:moss', 'pause:moss', 'replay:jett', 'pause:jett', 'replay:jett']);
  });

  it('ignores stale completion events after a switch or skip', () => {
    const { coordinator } = harness();
    coordinator.play('moss');
    coordinator.play('jett');
    expect(coordinator.stop('moss')).toBe(false);
    expect(coordinator.current).toBe('jett');
    expect(coordinator.stop()).toBe(true);
    expect(coordinator.stop('jett')).toBe(false);
    expect(coordinator.current).toBeNull();
  });

  it('stops the previous clip even if the new clip failed to load', () => {
    const { players, coordinator } = harness();
    coordinator.play('moss');
    players.jett.status = 'error';
    expect(coordinator.play('jett')).toBe(false);
    expect(coordinator.current).toBeNull();
  });
});
