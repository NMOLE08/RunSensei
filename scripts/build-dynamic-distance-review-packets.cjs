#!/usr/bin/env node
/* global __dirname */
// Reproducible synthetic examples of the current v4 draft generator. No account data.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  return originalResolve.call(this, request.startsWith('@/') ? path.join(root, 'src', request.slice(2)) : request, parent, isMain, options);
};
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = function (module, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, { fileName: filename, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
    module._compile(compiled.outputText, filename);
  };
}
const { generateEventDistanceCandidate } = require(path.join(root, 'src/application/eventDistanceCandidate.ts'));
const { generateCurrentHalfMarathonEventCandidate } = require(path.join(root, 'src/application/halfMarathonEventCandidate.ts'));
const { emptyFitnessAssessmentDraft } = require(path.join(root, 'src/domain/assessment/types.ts'));
const { assessFitness } = require(path.join(root, 'src/domain/assessment/assessFitness.ts'));
const { missingOnboardingRequirements } = require(path.join(root, 'src/domain/assessment/onboardingRequirements.ts'));
const { projectDistanceLongRuns } = require(path.join(root, 'src/domain/coaching/distanceLongRunProjection.ts'));
const goals = [
  { family: '5k', distance: 5000, label: '5K' },
  { family: '10k', distance: 10000, label: '10K' },
  { family: 'half_marathon', distance: 21097.5, label: '21K' },
  { family: 'marathon', distance: 42195, label: '42K' },
];
const variants = [
  { id: 'first-time-two-day', variant: 'finish_2_day', input: { currentTrainingStatus: 'first_time_runner', trainingDays: [3, 6], preferredTrainingFrequency: 2 }, note: 'No observed running history. Week one includes easy running and a prescribed 20-minute long run/walk; 8:00 min/km is a projection fallback, not a training pace.' },
  { id: 'first-time-performance', variant: 'improve_3_day', input: { currentTrainingStatus: 'first_time_runner', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3 }, note: 'Three distinct days produce easy, controlled quality, and long sessions without high-intensity 4x4 work for a beginner.' },
  { id: 'returning-unconfirmed', variant: 'finish_2_day', input: { currentTrainingStatus: 'returning_after_break', longestSessionMinutes: '30', longestSessionDate: '2026-11-20', trainingDays: [3, 6], preferredTrainingFrequency: 2, interruption: 'over_four_weeks' }, note: 'A historical 30-minute session is not treated as current; Week 1 prescribes 20 minutes of run/walk.' },
  { id: 'returning-confirmed', variant: 'finish_2_day', input: { currentTrainingStatus: 'returning_after_break', longestSessionMinutes: '30', longestSessionDate: '2026-11-20', currentCapabilityConfirmedAt: '2026-11-27', trainingDays: [3, 6], preferredTrainingFrequency: 2, interruption: 'over_four_weeks' }, note: 'Runner confirmed the 30-minute session still describes current capacity.' },
  { id: 'measured-performance', variant: 'improve_3_day', input: { currentTrainingStatus: 'currently_training', weeklyMinutes: '120', weeklyDistance: '15', weeklyDistanceUnit: 'km', longestSessionMinutes: '40', longestSessionDate: '2026-11-20', comfortableRunMinutes: '30', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3 }, note: 'Weekly time and distance calibrate an estimated pace; no fixed weekly improvement is assumed.' },
];
const outputDir = process.argv[2] ?? path.join(root, 'artifacts/coach-review/dynamic-distance-v4.1');
fs.mkdirSync(outputDir, { recursive: true });
for (const goal of goals) {
  const naturalFixedWeeks = projectDistanceLongRuns({ goalDistanceMeters: goal.distance, observedLongestRunMinutes: 50, easyPaceSecondsPerKm: null }).estimatedWeeks;
  const fixedDate = new Date(Date.UTC(2026, 10, 30) + ((naturalFixedWeeks + 4 - 1) * 7 + 6) * 86400000).toISOString().slice(0, 10);
  const goalVariants = [...variants, { id: 'later-fixed-event', variant: 'finish_2_day', input: { currentTrainingStatus: 'currently_training', longestSessionMinutes: '50', longestSessionDate: '2026-11-20', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3, goalDateFixed: true, goalDate: fixedDate }, note: 'A later fixed event delays the build; finish still schedules exactly easy and long runs despite three available days.' }];
  const probe = { ...emptyFitnessAssessmentDraft('synthetic-runner', 'Asia/Calcutta'), goal: goal.family, trainingObjective: 'finish', currentTrainingStatus: 'first_time_runner', interruption: 'none', planStartDate: '2026-11-30', trainingDays: [3, 6], preferredTrainingFrequency: 2 };
  const tooSoon = { ...probe, goalDateFixed: true, goalDate: '2026-12-20' };
  const tooSoonResult = generateEventDistanceCandidate(tooSoon, assessFitness(tooSoon, '2026-11-27T00:00:00.000Z'));
  assert.equal(tooSoonResult?.kind, 'blocked');
  assert(tooSoonResult.reasonCodes.includes('insufficient_lead_time'));
  const healthHeld = { ...probe, healthConcern: true };
  const healthResult = generateEventDistanceCandidate(healthHeld, assessFitness(healthHeld, '2026-11-27T00:00:00.000Z'));
  assert.equal(healthResult?.kind, 'blocked');
  assert(healthResult.reasonCodes.includes('health_review_required'));
  const examples = goalVariants.map(({ id, variant, input, note }) => {
    const draft = { ...emptyFitnessAssessmentDraft('synthetic-runner', 'Asia/Calcutta'), goal: goal.family, trainingObjective: variant.startsWith('improve') ? 'improve_performance' : 'finish', interruption: 'none', planStartDate: '2026-11-30', goalDateFixed: false, ...input };
    const assessment = assessFitness(draft, '2026-11-27T00:00:00.000Z');
    if (id === 'first-time-two-day') assert(!missingOnboardingRequirements(draft).some((requirement) => ['weekly_running_minutes', 'weekly_running_distance', 'longest_session_minutes', 'comfortable_running_minutes'].includes(requirement)));
    const result = generateEventDistanceCandidate(draft, assessment);
    if (!result || result.kind !== 'plan' || result.policy.version !== '4.1.0-draft') throw new Error(`${goal.family} ${id}: ${JSON.stringify(result?.reasonCodes ?? result?.kind)}`);
    if (goal.family === 'half_marathon') {
      const half = generateCurrentHalfMarathonEventCandidate({ ownerId: draft.ownerId, draft, assessment, activeSnapshot: null, pathwayIntent: null }, '2026-11-27');
      assert.equal(half.kind, 'candidate', `21K app route should produce a calendar for ${id}`);
      assert.equal(half.simulation.weeks.length, result.weeks.length);
      assert.equal(half.simulation.policy.version, result.policy.version);
    }
    assert.equal(result.policy.releaseAuthorized, false);
    assert.equal(result.policy.weeks.length, result.weeks.length);
    const longRuns = result.weeks.slice(0, -1).map((week) => week.workouts.find((workout) => workout.role === 'long')?.target.value / 60);
    assert(longRuns.every((minutes) => typeof minutes === 'number' && minutes > 0));
    const expectedRoles = variant.startsWith('improve') ? ['easy', 'long', 'quality'] : ['easy', 'long'];
    for (const week of result.weeks.slice(0, -1)) assert.deepEqual(week.workouts.map((workout) => workout.role).sort(), expectedRoles, `${goal.family} ${id} week ${week.week}: wrong session roles`);
    if (id === 'first-time-two-day') {
      assert.equal(longRuns[0], 20);
      assert(longRuns.at(-2) * 60 >= goal.distance * 480 / 1000);
      assert(result.weeks.every((week) => week.workouts.length === 2));
      assert(result.weeks[0].workouts[0].steps.every((step) => !step.paceRange));
    }
    const finalEvent = result.weeks.at(-1).workouts.find((workout) => workout.role === 'event');
    if (id === 'later-fixed-event') {
      assert.equal(finalEvent.date, draft.goalDate);
      assert.equal(result.weeks[0].workouts.find((workout) => workout.role === 'long')?.target.value, 50 * 60);
      assert(result.weeks[0].recoveryWeek === false);
    }
    return { id, variant, durationWeeks: result.weeks.length, status: 'generated', fixture: { fixtureNote: note, summary: { trainingObjective: draft.trainingObjective, preferredTrainingFrequency: draft.preferredTrainingFrequency }, inputs: { weeklyMinutes: draft.weeklyMinutes || null, weeklyDistance: draft.weeklyDistance || null, longestSessionMinutes: draft.longestSessionMinutes || null, fixedEventDate: null } }, plan: { title: result.title, band: draft.currentTrainingStatus, sessionsPerWeek: result.policy.weeks[0].workouts.length, weeksCount: result.weeks.length, version: result.policy.version, validation: result.validation, finalEvent: finalEvent ? { date: finalEvent.date, distanceMeters: goal.distance, role: 'event' } : null }, allWeeks: result.weeks.map((week) => ({ week: week.week, recoveryWeek: week.recoveryWeek, taper: week.taper, workouts: week.workouts })) };
  });
  const projection = projectDistanceLongRuns({ goalDistanceMeters: goal.distance, observedLongestRunMinutes: null, easyPaceSecondsPerKm: null });
  const packet = { schemaVersion: '1.0', packetKind: 'current-app-dynamic-distance-successor-review', packetId: `current-app-dynamic-distance-${goal.family}-4.1.0-draft`, subject: `${goal.label} dynamic training calendar and progression for coach review`, generatedBy: { script: 'scripts/build-dynamic-distance-review-packets.cjs', deterministic: true, noTimestamp: true }, scope: { classification: 'current_app_output', releaseAuthorized: false, coachApprovalRequired: true }, sourcePolicy: { id: `runsensei.event_distance_successor.${goal.family}`, version: '4.1.0-draft', lifecycle: 'under_review', releaseAuthorized: false }, goal: { family: goal.family, label: goal.label, finalGoalEvent: { distanceMeters: goal.distance, scheduledInFinalWeek: true } }, progression: { baseline: 'observed longest session, otherwise prescribed 20-minute run/walk', buildMultiplier: 1.08, recoveryEveryWeeks: 4, recoveryMultiplier: 0.8, taperMultiplier: 0.75, fallbackEasyPaceSecondsPerKm: 480, fallbackUse: 'duration projection only; never numeric training pace', naturalWeeksAtFallbackPace: projection.estimatedWeeks, fullGoalDistanceTrainingRun: true }, limitations: ['New exact workouts require coach approval; earlier approvals do not apply.', 'Eight-percent growth is a requested coaching rule, not a universal safety guarantee.', 'Duration coverage alone does not establish race readiness.', 'Automatic pace revision from recorded activities and active-plan release are not included in this draft.'], calendarExamples: { classification: 'synthetic_current_app_generator_output', examples } };
  const output = path.join(outputDir, `${goal.family}-4.1.0-draft.json`);
  fs.writeFileSync(output, `${JSON.stringify(packet, null, 2)}\n`);
  console.log(`${goal.label}: ${examples.map((example) => `${example.id} ${example.durationWeeks} weeks`).join(', ')}`);
}
