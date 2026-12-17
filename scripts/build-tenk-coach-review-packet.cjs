#!/usr/bin/env node
// Deterministic, synthetic review material for the current 10K draft generator.
const fs = require('node:fs');
const path = require('node:path');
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
    const compiled = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    module._compile(compiled.outputText, filename);
  };
}

const { generateEventDistanceCandidate } = require(path.join(root, 'src/application/eventDistanceCandidate.ts'));
const { emptyFitnessAssessmentDraft } = require(path.join(root, 'src/domain/assessment/types.ts'));
const assessment = {
  version: 'system-a-v1', code: 'eligible_for_policy_selection', classification: 'intermediate', confidence: 'reliable',
  reasons: [], missing: [], alternatives: [], inputFingerprint: 'synthetic-10k-review', createdAt: '2026-11-27T00:00:00.000Z',
};
const base = {
  ...emptyFitnessAssessmentDraft('synthetic-runner', 'Asia/Calcutta'),
  goal: '10k', trainingObjective: 'finish', currentTrainingStatus: 'currently_training', interruption: 'none',
  planStartDate: '2026-11-30', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3, preferredLongDay: 6,
  weeklyMinutes: '150', longestSessionMinutes: '50', comfortableRunMinutes: '40', currentCapabilityConfirmedAt: '2026-11-27',
};
const variants = [
  { id: 'fallback-finish-3-day', variant: 'finish_3_day', input: {} },
  { id: 'measured-finish-3-day', variant: 'finish_3_day', input: { weeklyDistance: '25', weeklyDistanceUnit: 'km' } },
  { id: 'fallback-finish-2-day', variant: 'finish_2_day', input: { trainingDays: [1, 6], preferredTrainingFrequency: 2 } },
  { id: 'fallback-improve-3-day', variant: 'improve_3_day', input: { trainingObjective: 'improve_performance' } },
  { id: 'fixed-event-maintenance', variant: 'finish_3_day', input: { trainingDays: [1, 3, 5, 6], goalDateFixed: true, goalDate: '2027-03-20' } },
];
const examples = variants.map(({ id, variant, input }) => {
  const result = generateEventDistanceCandidate({ ...base, ...input }, assessment);
  if (!result || result.kind !== 'plan' || result.policy.version !== '3.1.0-draft') throw new Error(`10K generation failed: ${id}: ${JSON.stringify(result)}`);
  const finalEvent = result.weeks.at(-1).workouts.find((workout) => workout.role === 'event');
  return {
    id, variant, durationWeeks: result.weeks.length, status: 'generated',
    fixture: {
      fixtureNote: 'Synthetic runner, no real user data. Baseline is 50 minutes. Measured variant uses 150 minutes / 25 km; otherwise 8:00 min/km is a duration-projection fallback only.',
      summary: { trainingObjective: input.trainingObjective ?? 'finish', preferredTrainingFrequency: input.preferredTrainingFrequency ?? 3 },
      inputs: { weeklyMinutes: 150, longestSessionMinutes: 50, comfortableRunMinutes: 40, weeklyDistanceKm: input.weeklyDistance ? 25 : null, fixedEventDate: input.goalDate ?? null },
    },
    plan: {
      title: result.title, band: 'established', sessionsPerWeek: result.policy.weeks[0].workouts.length,
      weeksCount: result.weeks.length, version: result.policy.version, validation: result.validation,
      finalEvent: finalEvent ? { date: finalEvent.date, distanceMeters: 10000, role: 'event' } : null,
    },
    allWeeks: result.weeks.map((week) => ({ week: week.week, recoveryWeek: week.recoveryWeek, taper: week.taper, workouts: week.workouts })),
  };
});
const packet = {
  schemaVersion: '1.0', packetKind: 'current-app-event-distance-successor-review',
  packetId: 'current-app-event-distance-successor-10k-3.1.0-draft',
  subject: '10K dynamic long-run progression and generated calendars for coach review',
  generatedBy: { script: 'scripts/build-tenk-coach-review-packet.cjs', deterministic: true, noTimestamp: true },
  scope: { classification: 'current_app_output', releaseAuthorized: false, coachApprovalRequired: true },
  sourcePolicy: { id: 'runsensei.event_distance_successor.10k', version: '3.1.0-draft', lifecycle: 'under_review', releaseAuthorized: false },
  goal: { family: '10k', label: '10K', finalGoalEvent: { distanceMeters: 10000, scheduledInFinalWeek: true } },
  entryThresholds: { weeklyRunningMinutes: 120, longestSessionMinutes: 40, comfortableRunMinutes: 30, minimumTrainingDays: { finish: 2, improve_performance: 3 }, note: 'Current established-runner entry checks are unchanged. Return and first-time pathways are separate unfinished work.' },
  progression: { buildMultiplier: 1.08, recoveryEveryWeeks: 4, recoveryMultiplier: 0.8, taperMultiplier: 0.75, fallbackEasyPaceSecondsPerKm: 480, fallbackUse: 'duration projection only; never numeric training pace' },
  limitations: [
    'This is a new draft policy. The earlier coach note did not approve these generated workouts.',
    'Eight percent is an engineering parameter for coach review, not an established universal safe growth rule.',
    'The projected event week is based on duration coverage, not proof of race readiness.',
    'No automatic adjustment from actual run results is included.',
  ],
  calendarExamples: { classification: 'synthetic_current_app_generator_output', examples },
};
const output = process.argv[2] ?? path.join(root, 'artifacts/coach-review/10k-3.1.0-draft.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(packet, null, 2)}\n`);
console.log(`${output}: ${examples.map((example) => `${example.id} ${example.durationWeeks} weeks`).join(', ')}`);
