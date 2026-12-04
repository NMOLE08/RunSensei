import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8');

describe('plan blocker routing UI wiring', () => {
  it('uses the shared blocker mapping in both plan cards', () => {
    const eventCard = source('src/features/execution/EventDistancePlanCard.tsx');
    const halfCard = source('src/features/execution/ExperimentalHalfMarathonPreviewCard.tsx');
    for (const card of [eventCard, halfCard]) {
      expect(card).toContain("from './planBlockerRouting'");
      expect(card).toContain('planBlockerExplanation');
      expect(card).toContain('primaryPlanBlockerFor');
    }
  });

  it('surfaces a blocked half-marathon candidate before the optional preview hook', () => {
    const plan = source('src/app/(tabs)/plan.tsx');
    const blockedBranch = plan.indexOf('const blockedHalfCandidate = availability.data.halfMarathonCandidate;');
    expect(blockedBranch).toBeGreaterThanOrEqual(0);
    expect(blockedBranch).toBeLessThan(plan.indexOf('const researchPreview = selectResearchPreview'));
    expect(plan.slice(blockedBranch, plan.indexOf('const researchPreview = selectResearchPreview'))).toContain('<ExperimentalHalfMarathonPreviewCard value={blockedHalfCandidate}');
  });

  it('keeps the current-capacity question conditional on currently training', () => {
    const questionFlow = source('src/features/onboarding/questionFlow.ts');
    expect(questionFlow).toContain('requiresCurrentCapacityConfirmation(draft)');
    expect(questionFlow).not.toContain("draft.goal === 'half_marathon' && draft.currentTrainingStatus === 'currently_training'");
  });

  it('uses 14- or 16-week half-marathon copy instead of the stale ten-week wording', () => {
    const halfCard = source('src/features/execution/ExperimentalHalfMarathonPreviewCard.tsx');
    expect(halfCard).not.toContain('ten-week');
    expect(halfCard).toContain('14- or 16-week');
  });
});
