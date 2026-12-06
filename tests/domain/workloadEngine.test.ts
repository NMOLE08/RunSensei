import { selectWorkloadPlan, type WorkloadPlanInput } from '@/domain/coaching/workloadEngine';

const baseInput = (overrides: Partial<WorkloadPlanInput> = {}): WorkloadPlanInput => ({
  goalFamily: '5k',
  objective: 'finish',
  availableDays: [1, 2, 3],
  preferredFrequency: 3,
  runnerBand: 'established',
  startDate: '2026-01-05',
  fixedEventDate: null,
  healthHeld: false,
  reassessmentHeld: false,
  qualityEligible: true,
  ...overrides,
});

describe('workload engine Stage 2', () => {
  it('returns draft release-blocked output', () => {
    const plan = selectWorkloadPlan(baseInput());
    expect(plan.reviewStatus).toBe('draft');
    expect(plan.releaseBlocked).toBe(true);
    expect(plan.notForProduction).toBe(true);
  });

  it('matrix: finish 5k established has required easy+long and recommended quality', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: '5k', objective: 'finish', runnerBand: 'established' }));
    expect(plan.weeks).toBe(12);
    expect(plan.sessionsPerWeek).toBe(3);
    const roles = plan.sessions.filter((s) => s.weekNumber === 1).map((s) => [s.role, s.requirement]);
    expect(roles).toContainEqual(['easy', 'required']);
    expect(roles).toContainEqual(['long', 'required']);
    expect(roles).toContainEqual(['quality', 'recommended']);
  });

  it('matrix: true beginner 5k does not add high-intensity quality', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: '5k', objective: 'finish', runnerBand: 'true_beginner' }));
    const recommended = plan.sessions.filter((s) => s.requirement === 'recommended');
    expect(recommended.every((s) => s.role === 'easy')).toBe(true);
    expect(plan.sessions.some((s) => s.role === 'quality' && s.requirement === 'recommended')).toBe(false);
    expect(plan.weekMetadata!.every((w) => w.quality === 'none')).toBe(true);
    expect(plan.qualityRotation).toHaveLength(0);
  });

  it('matrix: finish 10k/HM require at least 2 days with easy+long required and third recommended', () => {
    for (const goalFamily of ['10k', 'half_marathon'] as const) {
      const plan = selectWorkloadPlan(baseInput({ goalFamily, objective: 'finish', availableDays: [1, 2], preferredFrequency: 2 }));
      expect(plan.weeks).not.toBeNull();
      const required = plan.sessions.filter((s) => s.requirement === 'required').map((s) => s.role);
      expect(required).toContain('easy');
      expect(required).toContain('long');
      expect(plan.sessions.some((s) => s.requirement === 'recommended')).toBe(false);
    }
  });

  it('matrix: finish marathon requires 3 days easy+quality+long all required', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', objective: 'finish', availableDays: [1, 2, 3], preferredFrequency: 3 }));
    expect(plan.weeks).toBe(18);
    const required = plan.sessions.filter((s) => s.weekNumber === 1 && s.requirement === 'required').map((s) => s.role);
    expect(required).toEqual(expect.arrayContaining(['easy', 'quality', 'long']));
  });

  it('matrix: improve-performance every distance requires 3 days easy+quality+long', () => {
    for (const goalFamily of ['5k', '10k', 'half_marathon', 'marathon'] as const) {
      const plan = selectWorkloadPlan(baseInput({ goalFamily, objective: 'improve_performance', availableDays: [1, 2, 3], preferredFrequency: 3 }));
      expect(plan.weeks).not.toBeNull();
      const required = plan.sessions.filter((s) => s.weekNumber === 1 && s.requirement === 'required').map((s) => s.role);
      expect(required).toEqual(expect.arrayContaining(['easy', 'quality', 'long']));
    }
  });

  it('blocks insufficient available days', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: '5k', objective: 'finish', availableDays: [1] }));
    expect(plan.weeks).toBeNull();
    expect(plan.sessions).toHaveLength(0);
    expect(plan.reasonCodes).toContain('insufficient_available_days');
  });

  it('blocks marathon with 2 available days', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', objective: 'finish', availableDays: [1, 2] }));
    expect(plan.weeks).toBeNull();
    expect(plan.sessions).toHaveLength(0);
    expect(plan.reasonCodes).toContain('insufficient_available_days');
  });

  it('duration: 5k and 10k are 12 weeks', () => {
    expect(selectWorkloadPlan(baseInput({ goalFamily: '5k' })).weeks).toBe(12);
    expect(selectWorkloadPlan(baseInput({ goalFamily: '10k' })).weeks).toBe(12);
  });

  it('duration: HM flexible default 16', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'half_marathon', fixedEventDate: null }));
    expect(plan.weeks).toBe(16);
  });

  it('duration: HM fixed date 14-15 weeks chooses 14', () => {
    const plan98 = selectWorkloadPlan(baseInput({ goalFamily: 'half_marathon', startDate: '2026-01-05', fixedEventDate: '2026-04-13' }));
    expect(plan98.weeks).toBe(14);
  });

  it('duration: HM fixed date >=16 weeks chooses 16', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'half_marathon', startDate: '2026-01-05', fixedEventDate: '2026-05-11' }));
    expect(plan.weeks).toBe(16);
  });

  it('duration: HM blocks <14 weeks', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'half_marathon', startDate: '2026-01-05', fixedEventDate: '2026-03-02' }));
    expect(plan.weeks).toBeNull();
    expect(plan.reasonCodes).toContain('insufficient_lead_time');
  });

  it('duration: marathon flexible default 18', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', fixedEventDate: null }));
    expect(plan.weeks).toBe(18);
  });

  it('duration: marathon fixed date 16-17 weeks chooses 16', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', startDate: '2026-01-05', fixedEventDate: '2026-04-27' }));
    expect(plan.weeks).toBe(16);
  });

  it('duration: marathon fixed date >=18 weeks chooses 18', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', startDate: '2026-01-05', fixedEventDate: '2026-05-11' }));
    expect(plan.weeks).toBe(18);
  });

  it('duration: marathon blocks <16 weeks', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', startDate: '2026-01-05', fixedEventDate: '2026-03-30' }));
    expect(plan.weeks).toBeNull();
    expect(plan.reasonCodes).toContain('insufficient_lead_time');
  });

  it('optional semantics: preferredFrequency 2 omits recommended session', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: '5k', objective: 'finish', availableDays: [1, 2, 3], preferredFrequency: 2 }));
    expect(plan.sessionsPerWeek).toBe(2);
    expect(plan.sessions.some((s) => s.requirement === 'recommended')).toBe(false);
  });

  it('recovery/taper metadata present', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'half_marathon' }));
    expect(plan.recoveryWeeks).not.toHaveLength(0);
    expect(plan.taperWeeks).not.toHaveLength(0);
    expect(plan.weekMetadata).toHaveLength(plan.weeks!);
  });

  it('quality safety: high intensity unavailable for true beginner', () => {
    const plan = selectWorkloadPlan(baseInput({ runnerBand: 'true_beginner', qualityEligible: true }));
    expect(plan.highIntensityAvailable).toBe(false);
    expect(plan.qualityRotation).not.toContain('norwegian_4x4');
  });

  it('quality safety: health held blocks plan', () => {
    const plan = selectWorkloadPlan(baseInput({ healthHeld: true }));
    expect(plan.kind).toBe('blocked');
    expect(plan.weeks).toBeNull();
    expect(plan.sessions).toHaveLength(0);
    expect(plan.reasonCodes).toContain('health_review_required');
    expect(plan.highIntensityAvailable).toBe(false);
  });

  it('quality safety: reassessment held blocks plan', () => {
    const plan = selectWorkloadPlan(baseInput({ reassessmentHeld: true }));
    expect(plan.kind).toBe('blocked');
    expect(plan.weeks).toBeNull();
    expect(plan.sessions).toHaveLength(0);
    expect(plan.reasonCodes).toContain('reassessment_required');
    expect(plan.highIntensityAvailable).toBe(false);
  });

  it('quality safety: qualityEligible false blocks high intensity', () => {
    const plan = selectWorkloadPlan(baseInput({ qualityEligible: false }));
    expect(plan.highIntensityAvailable).toBe(false);
    expect(plan.qualityRotation).not.toContain('norwegian_4x4');
  });

  it('quality ineligible finish omits recommended quality session', () => {
    const plan = selectWorkloadPlan(baseInput({ qualityEligible: false, availableDays: [1, 2, 3], preferredFrequency: 3 }));
    expect(plan.kind).toBe('plan');
    expect(plan.sessions.some((s) => s.role === 'quality')).toBe(false);
    expect(plan.weekMetadata!.every((w) => w.quality === 'none')).toBe(true);
    expect(plan.qualityRotation).toHaveLength(0);
  });

  it('quality rotation alternates norwegian and controlled when eligible', () => {
    const plan = selectWorkloadPlan(baseInput({ runnerBand: 'established', healthHeld: false, reassessmentHeld: false, qualityEligible: true }));
    const normalWeeks = plan.weekMetadata!.filter((w) => !w.recoveryWeek && !w.taperWeek);
    const qualities = normalWeeks.map((w) => w.quality);
    expect(qualities).toContain('norwegian_4x4');
    expect(qualities).toContain('controlled_quality');
  });

  it('recovery/taper weeks use controlled_steady or none', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'half_marathon' }));
    const special = plan.weekMetadata!.filter((w) => w.recoveryWeek || w.taperWeek);
    expect(special.every((w) => w.quality === 'controlled_steady' || w.quality === 'none')).toBe(true);
  });

  it('deterministic: same input same output', () => {
    const a = selectWorkloadPlan(baseInput());
    const b = selectWorkloadPlan(baseInput());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('blocker: invalid goal', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'not-a-goal' as any }));
    expect(plan.reasonCodes).toContain('invalid_goal');
    expect(plan.reasonCodes).not.toContain('insufficient_available_days');
  });

  it('blocker: invalid objective', () => {
    const plan = selectWorkloadPlan(baseInput({ objective: 'not-an-objective' as any }));
    expect(plan.reasonCodes).toContain('invalid_objective');
    expect(plan.reasonCodes).not.toContain('insufficient_available_days');
  });

  it('blocker: invalid runner band', () => {
    const plan = selectWorkloadPlan(baseInput({ runnerBand: 'not-a-band' as any }));
    expect(plan.reasonCodes).toContain('invalid_runner_band');
    expect(plan.reasonCodes).not.toContain('insufficient_available_days');
  });

  it('blocker: health review required', () => {
    const plan = selectWorkloadPlan(baseInput({ healthHeld: true }));
    expect(plan.reasonCodes).toContain('health_review_required');
  });

  it('blocker: reassessment required', () => {
    const plan = selectWorkloadPlan(baseInput({ reassessmentHeld: true }));
    expect(plan.reasonCodes).toContain('reassessment_required');
  });

  it('blocker: quality not eligible for improve performance', () => {
    const plan = selectWorkloadPlan(baseInput({ objective: 'improve_performance', qualityEligible: false, availableDays: [1, 2, 3] }));
    expect(plan.reasonCodes).toContain('quality_not_eligible');
    expect(plan.weeks).toBeNull();
  });

  it('blocker: quality not eligible for marathon', () => {
    const plan = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', qualityEligible: false, availableDays: [1, 2, 3] }));
    expect(plan.reasonCodes).toContain('quality_not_eligible');
    expect(plan.weeks).toBeNull();
  });

  it('invalid start date', () => {
    const plan = selectWorkloadPlan(baseInput({ startDate: 'not-a-date' }));
    expect(plan.reasonCodes).toContain('invalid_start_date');
  });

  it('invalid fixed event date', () => {
    const plan = selectWorkloadPlan(baseInput({ fixedEventDate: 'not-a-date' }));
    expect(plan.reasonCodes).toContain('invalid_fixed_event_date');
  });
});

describe('dynamic distance weekly workout structure', () => {
  for (const goalFamily of ['5k', '10k', 'half_marathon', 'marathon'] as const) {
    it(`${goalFamily} finish keeps exactly easy and long on two available days`, () => {
      const plan = selectWorkloadPlan(baseInput({ goalFamily, objective: 'finish', availableDays: [1, 6], preferredFrequency: 2, runnerBand: 'true_beginner', qualityEligible: false, dynamicDistance: true, projectedWeeks: 20 }));
      expect(plan.kind).toBe('plan');
      expect(plan.sessionsPerWeek).toBe(2);
      expect(plan.sessions.filter((session) => session.weekNumber === 1).map((session) => [session.role, session.requirement])).toEqual([['easy', 'required'], ['long', 'required']]);
      expect(plan.releaseBlocked).toBe(true);
    });

    it(`${goalFamily} performance keeps exactly easy, quality and long on three available days`, () => {
      const plan = selectWorkloadPlan(baseInput({ goalFamily, objective: 'improve_performance', availableDays: [1, 3, 6], preferredFrequency: 3, runnerBand: 'true_beginner', qualityEligible: false, dynamicDistance: true, projectedWeeks: 20 }));
      expect(plan.kind).toBe('plan');
      expect(plan.sessionsPerWeek).toBe(3);
      expect(plan.sessions.filter((session) => session.weekNumber === 1).map((session) => [session.role, session.requirement])).toEqual([['easy', 'required'], ['quality', 'required'], ['long', 'required']]);
      expect(plan.qualityRotation.every((quality) => quality === 'controlled_steady')).toBe(true);
      expect(plan.releaseBlocked).toBe(true);
    });
  }

  it('keeps the same required roles when extra days are available', () => {
    const finish = selectWorkloadPlan(baseInput({ goalFamily: 'marathon', objective: 'finish', availableDays: [1, 2, 3, 6], preferredFrequency: 4, dynamicDistance: true, projectedWeeks: 20 }));
    expect(finish.sessionsPerWeek).toBe(2);
    expect(finish.sessions.filter((session) => session.weekNumber === 1).map((session) => session.role)).toEqual(['easy', 'long']);
  });

  it('blocks missing distinct days or an insufficient selected frequency', () => {
    const common = { dynamicDistance: true, projectedWeeks: 20 };
    expect(selectWorkloadPlan(baseInput({ ...common, availableDays: [6, 6], preferredFrequency: 2 })).reasonCodes).toContain('insufficient_available_days');
    expect(selectWorkloadPlan(baseInput({ ...common, objective: 'improve_performance', availableDays: [1, 6], preferredFrequency: 3 })).reasonCodes).toContain('insufficient_available_days');
    expect(selectWorkloadPlan(baseInput({ ...common, objective: 'improve_performance', availableDays: [1, 3, 6], preferredFrequency: 2 })).reasonCodes).toContain('insufficient_preferred_frequency');
  });
});
