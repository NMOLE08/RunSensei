import { openCurrentExperimentalHalfMarathonPreviewWithProvenance } from '@/application/experimentalHalfMarathonPreview';
import { generateCurrentHalfMarathonEventCandidate } from '@/application/halfMarathonEventCandidate';
import { loadCurrentAccountPlanFacts } from '@/application/planAvailability';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import { generateCurrentFoundationProgram } from '@/domain/planning/foundationProgram';
import { nextMondayOnOrAfter } from '@/domain/planning/runnerConstraints';

jest.mock('@/application/planAvailability', () => ({ loadCurrentAccountPlanFacts: jest.fn() }));
jest.mock('@/application/halfMarathonEventCandidate', () => {
  const actual = jest.requireActual('@/application/halfMarathonEventCandidate');
  return { ...actual, generateCurrentHalfMarathonEventCandidate: jest.fn(actual.generateCurrentHalfMarathonEventCandidate) };
});

const mockedFacts = loadCurrentAccountPlanFacts as jest.MockedFunction<typeof loadCurrentAccountPlanFacts>;
const mockedEventCandidate = generateCurrentHalfMarathonEventCandidate as jest.MockedFunction<typeof generateCurrentHalfMarathonEventCandidate>;

function foundationFacts() {
  const draft = {
    ...emptyFitnessAssessmentDraft('foundation-account', 'Asia/Calcutta'),
    goal: 'half_marathon' as const,
    planStartDate: '2027-01-04',
    currentTrainingStatus: 'currently_training' as const,
    interruption: 'none' as const,
    weeklyMinutes: '50',
    comfortableRunMinutes: '45',
    longestSessionMinutes: '75',
    foundationEvidenceConfirmedAt: '2027-01-01',
    foundationFrequency: 3,
    trainingDays: [0, 1, 3, 6],
    minuteLimits: { 0: '30', 1: '30', 3: '30', 6: '30' },
    minuteLimitConfirmedDays: [0, 1, 3, 6],
  };
  return { ownerId: 'foundation-account', draft, assessment: assessFitness(draft, '2027-01-01T00:00:00.000Z'), activeSnapshot: null, pathwayIntent: null };
}

afterEach(() => jest.clearAllMocks());

describe('half-marathon foundation path is preserved', () => {
  it('routes explicit foundation intent to generateCurrentFoundationProgram without touching event generation', async () => {
    const value = foundationFacts();
    value.pathwayIntent = { ownerId: value.ownerId, goal: 'half_marathon', choice: 'foundation', schemaVersion: 1, revision: 1, updatedAt: '2027-01-01T00:00:00.000Z' };
    mockedFacts.mockResolvedValue(value);

    const result = await openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01');

    expect(result.source).toBe('foundation');
    expect(result.value.kind).toBe('foundation_program');
    // The event-distance successor engine is never invoked for foundation.
    expect(mockedEventCandidate).not.toHaveBeenCalled();

    const d = value.draft;
    const expected = generateCurrentFoundationProgram(
      {
        context: d.currentTrainingStatus,
        currentWeeklyRunningSeconds: 50 * 60,
        currentContinuousRunningSeconds: 45 * 60,
        currentEvidenceConfirmed: true,
        comfortableWalkingConfirmed: true,
        demonstratedAfterBreak: d.foundationPostBreakConfirmed === true,
        requestedFrequency: 3,
        healthConcern: false,
        healthRelatedInterruption: false,
      },
      {
        ownerId: value.ownerId,
        goalFamily: d.goal,
        startDate: nextMondayOnOrAfter('2027-01-04'),
        fixedGoalDate: null,
        availableDays: d.trainingDays.map((weekday) => ({ weekday, maxMinutes: 30, confirmedByRunner: true })),
        unavailableDates: [],
        preferredLongRunDay: null,
      },
    );
    expect(result.value).toEqual(expected);
    // Foundation stays research-only and unchanged by the successor integration.
    expect((result.value as { researchOnly: boolean; productionEligible: boolean }).researchOnly).toBe(true);
    expect((result.value as { researchOnly: boolean; productionEligible: boolean }).productionEligible).toBe(false);
  });
});
