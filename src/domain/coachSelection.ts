export type CoachId = 'moss' | 'jett';

type IntroPlayer = { pause(): void; replay(): void; readonly status: string };

export class CoachIntroductionCoordinator {
  private active: CoachId | null = null;

  constructor(private readonly players: Record<CoachId, IntroPlayer>) {}

  get current() {
    return this.active;
  }

  play(id: CoachId) {
    this.stop();
    const player = this.players[id];
    if (player.status === 'error') return false;
    this.active = id;
    player.replay();
    return true;
  }

  // Ignore late player events from a stopped or previously selected coach.
  stop(id = this.active) {
    if (!id || this.active !== id) return false;
    this.active = null;
    this.players[id].pause();
    return true;
  }
}
