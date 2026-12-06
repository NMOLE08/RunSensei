#!/usr/bin/env node
/* global __dirname */
// Deterministic synthetic output for coach review of future pace revisions.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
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
    const compiled = ts.transpileModule(source, { fileName: filename, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } });
    module._compile(compiled.outputText, filename);
  };
}
const { generateEventDistanceCandidate } = require(path.join(root, 'src/application/eventDistanceCandidate.ts'));
const { emptyFitnessAssessmentDraft } = require(path.join(root, 'src/domain/assessment/types.ts'));
const { assessFitness } = require(path.join(root, 'src/domain/assessment/assessFitness.ts'));
const goals = ['5k', '10k', 'half_marathon', 'marathon'];
const outputDir = process.argv[2] || path.join(root, 'artifacts/coach-review/dynamic-distance-v4.2');
fs.mkdirSync(outputDir, { recursive: true });
for (const goal of goals) {
  const examples = [];
  for (const objective of ['finish', 'improve_performance']) {
    for (const measuredPace of [420, 540]) {
      const draft = { ...emptyFitnessAssessmentDraft('synthetic-runner', 'Asia/Calcutta'),
        goal, trainingObjective: objective, currentTrainingStatus: 'currently_training', interruption: 'none',
        planStartDate: '2027-01-04', trainingDays: [1, 3, 6], preferredTrainingFrequency: objective === 'finish' ? 2 : 3,
        longestSessionMinutes: '40', longestSessionDate: '2026-12-20', weeklyMinutes: '120', weeklyDistance: '15', weeklyDistanceUnit: 'km',
      };
      const result = generateEventDistanceCandidate(draft, assessFitness(draft, '2026-12-27T12:00:00Z'), {
        completedEasyPaceSecondsPerKm: measuredPace, observedLongestRunMinutes: 40,
        easyStartMinutes: 25, easyBuildProgression: 'eight_percent',
      });
      if (!result || result.kind !== 'plan' || result.policy.version !== '4.2.0-draft') {
        throw new Error(`${goal} ${objective} ${measuredPace}: ${JSON.stringify(result?.reasonCodes || result?.kind)}`);
      }
      examples.push({ objective, measuredEasyPaceSecondsPerKm: measuredPace, startingEasyMinutes: 25,
        observedLongestMinutes: 40, weekCount: result.weeks.length, weeks: result.weeks });
    }
  }
  const distanceMeters = { '5k': 5000, '10k': 10000, half_marathon: 21097.5, marathon: 42195 }[goal];
  const displayedExamples = examples.map((item) => ({
    id: `${item.objective}-${item.measuredEasyPaceSecondsPerKm}`,
    variant: item.objective === 'finish' ? 'finish_2_day' : 'improve_3_day',
    durationWeeks: item.weekCount, status: 'generated',
    fixture: { fixtureNote: `Future-only revision after two consistent completed GPS easy runs at ${item.measuredEasyPaceSecondsPerKm / 60} min/km. Starting easy run 25 minutes; latest completed long run 40 minutes.`,
      summary: { trainingObjective: item.objective, preferredTrainingFrequency: item.objective === 'finish' ? 2 : 3 } },
    plan: { title: `${item.weekCount}-week ${goal} continuation`, band: 'measured_completed_easy_runs',
      sessionsPerWeek: item.objective === 'finish' ? 2 : 3, weeksCount: item.weekCount,
      validation: { valid: true, issues: [] },
      finalEvent: { date: item.weeks.at(-1).workouts.at(-1).date, distanceMeters, role: 'event' } },
    allWeeks: item.weeks,
  }));
  for (const [comfortable, longest] of [[30, 60], [60, 200]]) {
    const draft = { ...emptyFitnessAssessmentDraft('synthetic-runner', 'Asia/Calcutta'),
      goal, trainingObjective: 'finish', currentTrainingStatus: 'currently_training', interruption: 'none',
      planStartDate: '2027-01-04', trainingDays: [1, 3, 6], preferredTrainingFrequency: 2,
      comfortableRunMinutes: String(comfortable), longestSessionMinutes: String(longest),
      longestSessionDate: '2026-12-20', weeklyMinutes: '120', weeklyDistance: '15', weeklyDistanceUnit: 'km' };
    const result = generateEventDistanceCandidate(draft, assessFitness(draft, '2026-12-27T12:00:00Z'), { easyBuildProgression: 'eight_percent' });
    if (!result || result.kind !== 'plan' || result.policy.version !== '4.2.0-draft') {
      throw new Error(`${goal} comfort ${comfortable} longest ${longest}: ${JSON.stringify(result?.reasonCodes || result?.kind)}`);
    }
    displayedExamples.push({ id: `initial-comfort-${comfortable}-longest-${longest}`, variant: 'finish_2_day',
      durationWeeks: result.weeks.length, status: 'generated',
      fixture: { fixtureNote: `Initial plan: comfortable run ${comfortable} minutes; longest session ${longest} minutes. First long run ${result.weeks[0].workouts.find((workout) => workout.role === 'long').target.value / 60} minutes.`,
        summary: { trainingObjective: 'finish', preferredTrainingFrequency: 2 } },
      plan: { title: result.title, band: 'current_training_onboarding', sessionsPerWeek: 2,
        weeksCount: result.weeks.length, validation: result.validation,
        finalEvent: { date: result.weeks.at(-1).workouts.at(-1).date, distanceMeters, role: 'event' } },
      allWeeks: result.weeks });
  }
  const calendarDigest = crypto.createHash('sha256').update(JSON.stringify(displayedExamples)).digest('hex');
  const packet = { schemaVersion: '1.0', packetKind: 'dynamic-distance-v4.2-review', calendarDigest,
    policyId: `runsensei.event_distance_successor.${goal}`, policyVersion: '4.2.0-draft',
    goal, status: 'coach_review_required', priorApprovedVersion: '4.1.0-draft',
    rules: { evidence: 'two independent completed easy GPS runs within 30 days, consistent within 15%',
      pace: 'use the newest consistent pair; measured easy pace remains easy pace',
      projection: 'recalculate remaining weeks from measured easy pace and latest completed long-run time',
      easyBuild: 'each build peak x 1.08; every fourth recovery at 80%; taper at 75%',
      longBuild: 'each build peak x 1.08; every fourth recovery at 80%; taper at 75%',
      history: 'keep recorded workouts and their original prescriptions; revise future weeks only' },
    initialLongRun: 'for a new established-runner plan, start at min(geometric mean of comfortable and longest session, 1.25 × comfortable), rounded to minutes; if answers disagree, do not exceed longest',
    limitations: [
      'No weekly-volume balance check or minimum rest spacing is enforced by this policy.',
      'Compounding the easy session may produce very long easy workouts on long plans.',
      'Full race-distance marathon training runs can exceed five hours; coach must assess suitability.',
      'Faster pace evidence does not by itself establish readiness or recovery.',
    ], calendarExamples: { classification: 'synthetic_current_app_generator_output', examples: displayedExamples } };
  const body = `${JSON.stringify(packet, null, 2)}\n`;
  const output = path.join(outputDir, `${goal}-4.2.0-draft.json`);
  fs.writeFileSync(output, body);
  console.log(`${goal}: ${examples.map((item) => `${item.objective}/${item.measuredEasyPaceSecondsPerKm} ${item.weekCount} weeks`).join(', ')} calendarDigest ${calendarDigest}`);
}
