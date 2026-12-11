#!/usr/bin/env node
/**
 * Build four deterministic coach-review packets for the CURRENT app
 * event-distance successor (v3.0.0-draft), one each for 5K, 10K, 21K and 42K.
 *
 * Two kinds of content are produced:
 *   1. Week-by-week duration matrices, obtained only by calling
 *      `eventWorkoutMinutes`. No distance-specific workout array is copied
 *      into this script.
 *   2. Compact full generated-plan examples obtained by calling
 *      the CURRENT application generators with deterministic synthetic
 *      fixtures copied from the two referenced test files. Every generated
 *      week is reproduced with full workout and step detail; these examples
 *      are non-release candidates, not real athletes and not saved plans.
 *
 * App modules are loaded read-only through a local CommonJS require hook:
 * `@/` maps to `src` and `.ts`/`.tsx` files are transpiled in memory with
 * `typescript.transpileModule({ fileName, ... })`. No app code and no database
 * is read from or written by this script.
 *
 * Run with Node 24 (plain `node` also works; the flag keeps the direct TS
 * import below quiet on Node 24 builds that still warn):
 *
 *   node --experimental-strip-types scripts/build-coach-review-packets.mjs artifacts/coach-review/current-app
 *
 * The output directory is a required command argument. Nothing is written
 * until the script is invoked; no generation-time timestamp or other
 * nondeterministic value enters the packets.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eventWorkoutMinutes } from '../src/domain/coaching/eventDistanceWorkoutProgression.ts';

// --- Local CommonJS require hook for current app modules -------------------
// Declared before any app module is required. Only this script is changed.
const require = createRequire(import.meta.url);
const Module = require('node:module');
const typescript = require('typescript');
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = resolve(SCRIPT_DIR, '..', 'src');

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  const mapped = request.startsWith('@/') ? join(SRC_DIR, request.slice(2)) : request;
  return resolveFilename.call(this, mapped, parent, isMain, options);
};
const compileTypescript = (module, filename) => {
  const source = readFileSync(filename, 'utf8');
  const { outputText } = typescript.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2022,
      jsx: typescript.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  module._compile(outputText, filename);
};
require.extensions['.ts'] = compileTypescript;
require.extensions['.tsx'] = compileTypescript;

const { generateEventDistanceCandidate } = require(join(SRC_DIR, 'application/eventDistanceCandidate.ts'));
const { generateCurrentHalfMarathonEventCandidate } = require(join(SRC_DIR, 'application/halfMarathonEventCandidate.ts'));
const { emptyFitnessAssessmentDraft } = require(join(SRC_DIR, 'domain/assessment/types.ts'));
const { assessFitness } = require(join(SRC_DIR, 'domain/assessment/assessFitness.ts'));

// Deterministic fixtures copied from the two referenced test files. The
// dates and numbers below are fixed test values; no live clock is consulted.
const EVENT_FIXTURE_SOURCE = 'tests/domain/eventDistanceCandidate.test.ts';
const HALF_FIXTURE_SOURCE = 'tests/application/halfMarathonEventCandidateSuccessor.test.ts';
const EVENT_ASSESSMENT = Object.freeze({
  version: 'system-a-v1', code: 'eligible_for_policy_selection', classification: 'intermediate', confidence: 'reliable',
  reasons: [], missing: [], alternatives: [], inputFingerprint: 'candidate-input', createdAt: '2026-11-27T00:00:00.000Z',
});
const HALF_EVALUATION_DATE = '2027-01-01';

function eventDraft(goal, overrides = {}) {
  return {
    ...emptyFitnessAssessmentDraft('runner-a', 'Asia/Calcutta'),
    goal,
    trainingObjective: 'finish',
    currentTrainingStatus: 'currently_training',
    interruption: 'none',
    planStartDate: '2026-11-30',
    trainingDays: [1, 3, 5, 6],
    preferredTrainingFrequency: 3,
    preferredLongDay: 6,
    weeklyMinutes: goal === '5k' ? '90' : goal === '10k' ? '150' : '240',
    longestSessionMinutes: goal === '5k' ? '35' : goal === '10k' ? '60' : '90',
    comfortableRunMinutes: goal === '5k' ? '30' : goal === '10k' ? '40' : '60',
    currentCapabilityConfirmedAt: '2026-11-27',
    ...overrides,
  };
}

function halfFacts(overrides = {}) {
  const draft = {
    ...emptyFitnessAssessmentDraft('account-successor', 'Asia/Calcutta'),
    goal: 'half_marathon',
    goalFocus: 'finish',
    trainingObjective: 'finish',
    planStartDate: '2027-01-04',
    trainingDays: [1, 3, 6],
    minuteLimits: { 1: '75', 3: '75', 6: '100' },
    minuteLimitConfirmedDays: [1, 3, 6],
    interruption: 'none',
    weeklyMinutes: '110',
    weeklyEvidenceConfirmedAt: '2026-12-30',
    currentCapabilityConfirmedAt: '2026-12-30',
    currentTrainingStatus: 'currently_training',
    lastRunningDate: '2026-12-30',
    interruptionReason: 'schedule_or_travel',
    longestSessionMinutes: '45',
    longestSessionDate: '2026-12-30',
    comfortableRunMinutes: '40',
    ...overrides,
  };
  return {
    ownerId: 'account-successor',
    draft,
    assessment: assessFitness(draft, `${HALF_EVALUATION_DATE}T00:00:00.000Z`),
    activeSnapshot: null,
    pathwayIntent: null,
  };
}

// Mirrored verbatim from src/domain/coaching/eventDistanceSuccessorPolicy.ts
// (EVENT_DISTANCE_SUCCESSOR_POLICY_ID_PREFIX / _POLICY_VERSION / _LIFECYCLE /
// _AVAILABILITY_TIME_REQUIREMENT / _TIME_WARNING). Kept as stable packet literals
// rather than imported runtime values so this review artifact does not change
// with module internals. Do not change these without changing source.
const POLICY_ID_PREFIX = 'runsensei.event_distance_successor';
const POLICY_VERSION = '3.0.0-draft';
const LIFECYCLE = 'under_review';
const AVAILABILITY_TIME_REQUIREMENT = 'not_collected';
const TIME_WARNING = 'personal_time_availability_not_assessed';

const PROGRESSION_MODULE = 'src/domain/coaching/eventDistanceWorkoutProgression.ts';
const PROGRESSION_FUNCTION = 'eventWorkoutMinutes';
const REQUIRED_EVIDENCE = [
  'current_weekly_minutes',
  'current_longest_session_minutes',
  'comfortable_run_minutes',
  'current_capacity_confirmation',
  'available_days',
];
const MISSING_CAPABILITIES = ['coach_review_required', 'no_automatic_adaptation', TIME_WARNING];
const ROLES = ['easy', 'quality', 'long'];

// A single established-runner baseline that satisfies the strictest current
// entry values across all four distances (42K: 180 weekly / 40 longest) and is
// therefore representative for comparing the four v3.0.0-draft progressions.
// Only these two fields are consumed by eventWorkoutMinutes; the comfortable
// continuous-running entry fact is checked separately by the candidate adapters.
const ESTABLISHED_BASELINE = Object.freeze({ weeklyMinutes: 180, longestSessionMinutes: 70 });

const PROGRESSION_SOURCE = {
  '5k': 'nyrr-5k-conservative-reference',
  '10k': 'nyrr-10k-conservative-reference',
  '21k': 'nyrr-half-marathon-conservative-reference',
  '42k': 'nyrr-marathon-conservative-reference',
};

const GOALS = [
  {
    key: '5k',
    family: '5k',
    label: '5K',
    eventDistanceMeters: 5_000,
    eventDistanceKm: 5,
    durations: [12],
    durationSelection: '12 weeks is the only supported 5K duration; fixed event dates must allow the full 12-week lead time.',
    entry: {
      sourceFile: 'src/application/eventDistanceCandidate.ts',
      sourceSymbol: 'entryBlockers',
      weeklyRunningMinutes: 60,
      longestSessionMinutes: 20,
      comfortableRunMinutes: 20,
      minimumTrainingDays: { finish: 2, improve_performance: 3 },
      reasonCodes: [
        'weekly_running_below_candidate_entry',
        'longest_session_below_candidate_entry',
        'comfortable_running_below_candidate_entry',
        'insufficient_training_days',
      ],
    },
    variants: {
      finish_2_day: { supported: true, sessionsPerWeek: 2, requiredRoles: ['easy', 'long'], recommendedRoles: [], band: null },
      finish_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'long'], recommendedRoles: ['quality'], band: null },
      improve_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'quality', 'long'], recommendedRoles: [], band: null },
    },
    goalLimitations: [
      'The 12-week distance-specific 5K easy/quality/long sequences are new v3.0.0-draft outputs and were not among the numbers covered by the photographed 23 November 2026 note.',
    ],
  },
  {
    key: '10k',
    family: '10k',
    label: '10K',
    eventDistanceMeters: 10_000,
    eventDistanceKm: 10,
    durations: [12],
    durationSelection: '12 weeks is the only supported 10K duration; fixed event dates must allow the full 12-week lead time.',
    entry: {
      sourceFile: 'src/application/eventDistanceCandidate.ts',
      sourceSymbol: 'entryBlockers',
      weeklyRunningMinutes: 120,
      longestSessionMinutes: 40,
      comfortableRunMinutes: 30,
      minimumTrainingDays: { finish: 2, improve_performance: 3 },
      reasonCodes: [
        'weekly_running_below_candidate_entry',
        'longest_session_below_candidate_entry',
        'comfortable_running_below_candidate_entry',
        'insufficient_training_days',
      ],
    },
    variants: {
      finish_2_day: { supported: true, sessionsPerWeek: 2, requiredRoles: ['easy', 'long'], recommendedRoles: [], band: null },
      finish_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'long'], recommendedRoles: ['quality'], band: null },
      improve_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'quality', 'long'], recommendedRoles: [], band: null },
    },
    goalLimitations: [
      'The v3.0.0-draft progression adapts the conservative 10K source sequence for running only; its intermediate 5K/8K time trials are represented as lower-load recovery weeks rather than silently becoming long quality sessions.',
    ],
  },
  {
    key: '21k',
    family: 'half_marathon',
    label: '21K',
    eventDistanceMeters: 21_097.5,
    eventDistanceKm: 21.0975,
    durations: [14, 16],
    durationSelection: 'With no fixed event date the app defaults to 16 weeks; a fixed date selects 14 or 16 weeks after lead-time checks, and fewer than 14 weeks is blocked.',
    entry: {
      sourceFile: 'src/application/halfMarathonEventCandidate.ts',
      sourceSymbol: 'entryBlockers',
      weeklyRunningMinutes: 90,
      longestSessionMinutes: 40,
      comfortableRunMinutes: 20,
      minimumTrainingDays: { finish: 2, improve_performance: 3 },
      reasonCodes: [
        'weekly_running_below_candidate_entry',
        'longest_session_below_candidate_entry',
        'comfortable_running_below_candidate_entry',
        'insufficient_training_days',
      ],
    },
    variants: {
      finish_2_day: { supported: true, sessionsPerWeek: 2, requiredRoles: ['easy', 'long'], recommendedRoles: [], band: 'successor_finish_2_day' },
      finish_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'long'], recommendedRoles: ['quality'], band: 'successor_finish_3_day' },
      improve_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'quality', 'long'], recommendedRoles: [], band: 'successor_performance_3_day' },
    },
    goalLimitations: [
      'The 14/16-week half-marathon expansion is a new v3.0.0-draft output; the older 10-week PolicyPack/half_marathon draft is a different plan and is not described by these packets.',
      "The separate v0.2/v0.3 half-marathon research simulation still blocks fewer than three available days with two_day_half_marathon_policy_not_authored; the current successor's two-day finish band is a distinct current-app path.",
      'For the 14-week three-day and performance calendar examples the fixed goal date is 2027-04-11 rather than the two-day test fixture\'s 2027-04-08, so the goal event lands on the fixture long-run weekday and the current app does not block those variants with fixed_goal_date_conflict.',
    ],
  },
  {
    key: '42k',
    family: 'marathon',
    label: '42K',
    eventDistanceMeters: 42_195,
    eventDistanceKm: 42.195,
    durations: [16, 18],
    durationSelection: 'With no fixed event date the app defaults to 18 weeks; a fixed date selects 16 or 18 weeks after lead-time checks, and fewer than 16 weeks is blocked.',
    entry: {
      sourceFile: 'src/application/eventDistanceCandidate.ts',
      sourceSymbol: 'entryBlockers',
      weeklyRunningMinutes: 180,
      longestSessionMinutes: 40,
      comfortableRunMinutes: 40,
      minimumTrainingDays: { finish: 3, improve_performance: 3 },
      reasonCodes: [
        'weekly_running_below_candidate_entry',
        'longest_session_below_candidate_entry',
        'comfortable_running_below_candidate_entry',
        'insufficient_training_days',
      ],
    },
    variants: {
      finish_2_day: {
        supported: false,
        sessionsPerWeek: 2,
        requiredRoles: [],
        recommendedRoles: [],
        band: null,
        unsupportedReason: 'The marathon path requires at least three available days for both finish and performance objectives, so no two-day finish successor is authored.',
      },
      finish_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'quality', 'long'], recommendedRoles: [], band: null },
      improve_3_day: { supported: true, sessionsPerWeek: 3, requiredRoles: ['easy', 'quality', 'long'], recommendedRoles: [], band: null },
    },
    goalLimitations: [
      'The 16/18-week marathon expansion is a new v3.0.0-draft output. A two-day finish variant is not supported at 42K, unlike 5K/10K/21K.',
    ],
  },
];

const SHARED_LIMITATIONS = [
  'Draft only: lifecycle "under_review" and releaseAuthorized false. This packet is not publication authorization, a signed release artifact, or medical clearance.',
  'Calendar-only minutes: personal time availability is not collected (availabilityTimeRequirement "not_collected"), no confirmed day-limit evidence is used, and the policy carries personal_time_availability_not_assessed.',
  'No automatic adaptation: missed sessions, interruptions, and logged outcomes do not revise these durations; coach_review_required and no_automatic_adaptation remain open.',
  'Not a complete personalized calendar: weekday placement, fixed-goal-date scheduling, pace presentation, and required/recommended enforcement are produced elsewhere by the app and are outside this packet.',
  'Pace is out of scope: the app attaches pace only from reliable performance calibration or a lower-confidence onboarding estimate, with an optional goal pace; no pace prescription is represented here.',
  'The photographed 23 November 2026 coach note predates the v3.0.0-draft distance-specific numbers and did not identify a policy version, runner profile, or frequency option. It does not approve these minutes.',
  'Approval of four sample calendars would not cover every personalized variation; all finish/performance and frequency variants need explicit review scope before release.',
  'The final week replaces the long session with exactly one goal event at the target distance. The week-by-week long minutes here are eventWorkoutMinutes prescriptions, not an event-duration promise.',
  'Baseline adjustment is bounded: easy shifts at most 5 minutes against its distance reference (floor 15), long at most 10 minutes (floor 25), and quality is unchanged; offsets are derived from weeklyMinutes/3 and longestSessionMinutes.',
  'Entry thresholds are gating checks in the candidate adapters. Comfortable continuous running is a required entry fact but is not an input to eventWorkoutMinutes and must be confirmed separately.',
  'Health concerns, interruptions, first-time runners, and returning-after-break runners are blocked by separate readiness contracts; a zero/beginner baseline is not a supported input to these packets.',
  'Generated calendar examples are synthetic: their inputs are deterministic fixtures copied from the two referenced test files, not a real athlete, a saved plan, or database state. This script reads no database and changes no app code.',
  'Every generated calendar example is a non-release candidate: the successor policy is under_review/draft with releaseAuthorized false and scheduling uses researchOnly true; 21K examples are additionally researchOnly true and productionEligible false.',
  'Every generated week is reproduced with full workout and step detail in "allWeeks", in order, including the final event week; no weeks are sampled or omitted. Weekday placement reflects fixture available days only and is not a personalized schedule.',
  'Pace ranges in example steps appear only where the fixture evidence produces them; this packet makes no independent pace prescription claim.',
  'Calendar examples cover the supported duration and finish/performance frequency variants in "variants"; any combination the current app blocks is recorded with status "not_generated" and its reason codes instead of being invented.',
];

function buildDuration(family, totalWeeks) {
  const weeks = [];
  for (let week = 1; week <= totalWeeks; week += 1) {
    weeks.push({
      week,
      easyMinutes: eventWorkoutMinutes(family, 'easy', week, totalWeeks, ESTABLISHED_BASELINE),
      qualityMinutes: eventWorkoutMinutes(family, 'quality', week, totalWeeks, ESTABLISHED_BASELINE),
      longMinutes: eventWorkoutMinutes(family, 'long', week, totalWeeks, ESTABLISHED_BASELINE),
    });
  }
  return {
    totalWeeks,
    roleOrder: [...ROLES],
    weeks,
    note: 'Quality minutes are listed in every week for completeness; variants that do not schedule a quality session ignore them.',
  };
}

// One example per supported duration x supported finish/performance frequency
// variant. Fixtures mirror the referenced tests; the two 14-week three-day
// half-marathon cases use an adapted fixed goal date (see fixtureNote) so the
// event is not blocked by the current app's fixed-date conflict rule.
const CALENDAR_SPECS = {
  '5k': [
    { id: '12w-finish-2-day', variant: 'finish_2_day', durationWeeks: 12, kind: 'event',
      draft: eventDraft('5k', { trainingDays: [1, 6], preferredTrainingFrequency: 2 }),
      provenance: "draft('5k', { trainingDays: [1, 6], preferredTrainingFrequency: 2 })" },
    { id: '12w-finish-3-day', variant: 'finish_3_day', durationWeeks: 12, kind: 'event',
      draft: eventDraft('5k'), provenance: "draft('5k')" },
    { id: '12w-improve-3-day', variant: 'improve_3_day', durationWeeks: 12, kind: 'event',
      draft: eventDraft('5k', { trainingObjective: 'improve_performance' }),
      provenance: "draft('5k', { trainingObjective: 'improve_performance' })" },
  ],
  '10k': [
    { id: '12w-finish-2-day', variant: 'finish_2_day', durationWeeks: 12, kind: 'event',
      draft: eventDraft('10k', { trainingDays: [1, 6], preferredTrainingFrequency: 2 }),
      provenance: "draft('10k', { trainingDays: [1, 6], preferredTrainingFrequency: 2 })" },
    { id: '12w-finish-3-day', variant: 'finish_3_day', durationWeeks: 12, kind: 'event',
      draft: eventDraft('10k'), provenance: "draft('10k')" },
    { id: '12w-improve-3-day', variant: 'improve_3_day', durationWeeks: 12, kind: 'event',
      draft: eventDraft('10k', { trainingObjective: 'improve_performance' }),
      provenance: "draft('10k', { trainingObjective: 'improve_performance' })" },
  ],
  '21k': [
    { id: '16w-finish-2-day', variant: 'finish_2_day', durationWeeks: 16, kind: 'half',
      facts: halfFacts({ trainingDays: [1, 3], minuteLimits: { 1: '75', 3: '75' }, minuteLimitConfirmedDays: [1, 3], preferredTrainingFrequency: 2 }),
      provenance: "facts({ trainingDays: [1, 3], minuteLimits: { 1: '75', 3: '75' }, minuteLimitConfirmedDays: [1, 3], preferredTrainingFrequency: 2 })" },
    { id: '16w-finish-3-day', variant: 'finish_3_day', durationWeeks: 16, kind: 'half',
      facts: halfFacts({ trainingDays: [1, 3, 6], minuteLimits: { 1: '75', 3: '75', 6: '100' }, minuteLimitConfirmedDays: [1, 3, 6], preferredTrainingFrequency: 3 }),
      provenance: "facts({ trainingDays: [1, 3, 6], preferredTrainingFrequency: 3, minuteLimits: { 1: '75', 3: '75', 6: '100' }, minuteLimitConfirmedDays: [1, 3, 6] })" },
    { id: '16w-improve-3-day', variant: 'improve_3_day', durationWeeks: 16, kind: 'half',
      facts: halfFacts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 }),
      provenance: "facts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 })" },
    { id: '14w-finish-2-day', variant: 'finish_2_day', durationWeeks: 14, kind: 'half',
      facts: halfFacts({ goalDateFixed: true, goalDate: '2027-04-08', trainingDays: [1, 3], minuteLimits: { 1: '75', 3: '75' }, minuteLimitConfirmedDays: [1, 3], preferredTrainingFrequency: 2 }),
      provenance: "facts({ goalDateFixed: true, goalDate: '2027-04-08', trainingDays: [1, 3], preferredTrainingFrequency: 2, minuteLimits: { 1: '75', 3: '75' }, minuteLimitConfirmedDays: [1, 3] })" },
    { id: '14w-finish-3-day', variant: 'finish_3_day', durationWeeks: 14, kind: 'half',
      facts: halfFacts({ goalDateFixed: true, goalDate: '2027-04-11', trainingDays: [1, 3, 6], minuteLimits: { 1: '75', 3: '75', 6: '100' }, minuteLimitConfirmedDays: [1, 3, 6], preferredTrainingFrequency: 3 }),
      provenance: "facts({ goalDateFixed: true, goalDate: '2027-04-11', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3, ... })",
      fixtureNote: 'Adapted from the test 14-week fixture: 2027-04-11 aligns the event with the three-day long-run weekday so the app does not return fixed_goal_date_conflict.' },
    { id: '14w-improve-3-day', variant: 'improve_3_day', durationWeeks: 14, kind: 'half',
      facts: halfFacts({ goalDateFixed: true, goalDate: '2027-04-11', trainingObjective: 'improve_performance', trainingDays: [1, 3, 6], minuteLimits: { 1: '75', 3: '75', 6: '100' }, minuteLimitConfirmedDays: [1, 3, 6], preferredTrainingFrequency: 3 }),
      provenance: "facts({ goalDateFixed: true, goalDate: '2027-04-11', trainingObjective: 'improve_performance', preferredTrainingFrequency: 3, ... })",
      fixtureNote: 'Adapted from the test 14-week fixture: 2027-04-11 aligns the event with the three-day long-run weekday so the app does not return fixed_goal_date_conflict.' },
  ],
  '42k': [
    { id: '18w-finish-3-day', variant: 'finish_3_day', durationWeeks: 18, kind: 'event',
      draft: eventDraft('marathon'), provenance: "draft('marathon')" },
    { id: '18w-improve-3-day', variant: 'improve_3_day', durationWeeks: 18, kind: 'event',
      draft: eventDraft('marathon', { trainingObjective: 'improve_performance' }),
      provenance: "draft('marathon', { trainingObjective: 'improve_performance' })" },
    { id: '16w-finish-3-day', variant: 'finish_3_day', durationWeeks: 16, kind: 'event',
      draft: eventDraft('marathon', { goalDateFixed: true, goalDate: '2027-03-20' }),
      provenance: "draft('marathon', { goalDateFixed: true, goalDate: '2027-03-20' })" },
    { id: '16w-improve-3-day', variant: 'improve_3_day', durationWeeks: 16, kind: 'event',
      draft: eventDraft('marathon', { trainingObjective: 'improve_performance', goalDateFixed: true, goalDate: '2027-03-20' }),
      provenance: "draft('marathon', { trainingObjective: 'improve_performance', goalDateFixed: true, goalDate: '2027-03-20' })" },
  ],
};

function summarizeEventFixture(draft) {
  return {
    ownerId: draft.ownerId,
    goal: draft.goal,
    goalFocus: draft.goalFocus,
    trainingObjective: draft.trainingObjective,
    currentTrainingStatus: draft.currentTrainingStatus,
    planStartDate: draft.planStartDate,
    trainingDays: [...draft.trainingDays],
    preferredTrainingFrequency: draft.preferredTrainingFrequency,
    weeklyMinutes: draft.weeklyMinutes,
    longestSessionMinutes: draft.longestSessionMinutes,
    comfortableRunMinutes: draft.comfortableRunMinutes,
    currentCapabilityConfirmedAt: draft.currentCapabilityConfirmedAt,
    ...(draft.goalDateFixed ? { goalDateFixed: true, goalDate: draft.goalDate } : {}),
  };
}

function summarizeHalfFixture(factsValue) {
  const draft = factsValue.draft;
  return {
    ownerId: factsValue.ownerId,
    goal: draft.goal,
    goalFocus: draft.goalFocus,
    trainingObjective: draft.trainingObjective,
    currentTrainingStatus: draft.currentTrainingStatus,
    planStartDate: draft.planStartDate,
    trainingDays: [...draft.trainingDays],
    preferredTrainingFrequency: draft.preferredTrainingFrequency,
    minuteLimits: { ...draft.minuteLimits },
    minuteLimitConfirmedDays: [...draft.minuteLimitConfirmedDays],
    weeklyMinutes: draft.weeklyMinutes,
    longestSessionMinutes: draft.longestSessionMinutes,
    comfortableRunMinutes: draft.comfortableRunMinutes,
    weeklyEvidenceConfirmedAt: draft.weeklyEvidenceConfirmedAt,
    currentCapabilityConfirmedAt: draft.currentCapabilityConfirmedAt,
    ...(draft.goalDateFixed ? { goalDateFixed: true, goalDate: draft.goalDate } : {}),
  };
}

function compactWeek(week) {
  return {
    week: week.week,
    recoveryWeek: week.recoveryWeek,
    taper: week.taper,
    ...(typeof week.weeklyMinutes === 'number' ? { weeklyMinutes: week.weeklyMinutes } : {}),
    ...(typeof week.targetWeeklyMinutes === 'number' ? { targetWeeklyMinutes: week.targetWeeklyMinutes } : {}),
    ...(typeof week.longRunMinutes === 'number' ? { longRunMinutes: week.longRunMinutes } : {}),
    ...(typeof week.targetLongRunMinutes === 'number' ? { targetLongRunMinutes: week.targetLongRunMinutes } : {}),
    ...(week.warnings?.length ? { warnings: [...week.warnings] } : {}),
    workouts: week.workouts.map((workout) => ({
      slot: workout.slot,
      role: workout.role,
      phase: workout.phase,
      requirement: workout.requirement ?? 'required',
      week: workout.week,
      date: workout.date,
      target: workout.target,
      protected: workout.protected,
      steps: workout.steps.map((step) => ({
        kind: step.kind,
        instruction: step.instruction,
        purpose: step.purpose,
        effort: step.effort ?? null,
        target: step.target,
        repeats: step.repeats,
        ...(step.paceRange ? { paceRange: step.paceRange } : {}),
      })),
    })),
  };
}

function buildCalendarExample(goal, spec) {
  const result = spec.kind === 'half'
    ? generateCurrentHalfMarathonEventCandidate(spec.facts, HALF_EVALUATION_DATE)
    : generateEventDistanceCandidate(spec.draft, EVENT_ASSESSMENT);
  const base = {
    id: `${goal.key}-${spec.id}`,
    variant: spec.variant,
    durationWeeks: spec.durationWeeks,
  };
  if (!result || (result.kind !== 'plan' && result.kind !== 'candidate')) {
    return { ...base, status: 'not_generated', reasonCodes: result?.reasonCodes ?? ['unknown_blocker'] };
  }
  const isHalf = result.kind === 'candidate';
  const plan = isHalf ? result.simulation : result;
  const weeks = plan.weeks;
  const finalEvent = weeks.at(-1)?.workouts.find((workout) => workout.role === 'event');
  return {
    ...base,
    status: 'generated',
    generator: {
      module: isHalf ? 'src/application/halfMarathonEventCandidate.ts' : 'src/application/eventDistanceCandidate.ts',
      function: isHalf ? 'generateCurrentHalfMarathonEventCandidate' : 'generateEventDistanceCandidate',
      resultKind: result.kind,
      scheduledWithResearchOnly: true,
    },
    fixture: {
      synthetic: true,
      source: isHalf ? HALF_FIXTURE_SOURCE : EVENT_FIXTURE_SOURCE,
      provenance: spec.provenance,
      ...(spec.fixtureNote ? { fixtureNote: spec.fixtureNote } : {}),
      assessment: isHalf
        ? `assessFitness(draft, '${HALF_EVALUATION_DATE}T00:00:00.000Z')`
        : 'literal assessment object in the test (version system-a-v1, createdAt 2026-11-27T00:00:00.000Z)',
      ...(isHalf ? { evaluationDate: HALF_EVALUATION_DATE } : {}),
      summary: isHalf ? summarizeHalfFixture(spec.facts) : summarizeEventFixture(spec.draft),
    },
    plan: {
      title: isHalf ? `${weeks.length}-week half-marathon successor (${plan.band})` : plan.title,
      titleSource: isHalf ? 'script label for the synthetic example' : 'current app generator',
      band: plan.band ?? null,
      policy: {
        id: plan.policy.id,
        version: plan.policy.version,
        reference: isHalf ? plan.diagnostics.policyReference : `${plan.policy.id}@${plan.policy.version}`,
        lifecycle: isHalf ? plan.policy.reviewStatus : plan.policy.lifecycle,
        releaseAuthorized: isHalf ? false : plan.policy.releaseAuthorized,
      },
      researchOnly: isHalf ? plan.researchOnly : null,
      productionEligible: isHalf ? plan.productionEligible : null,
      validation: plan.validation,
      weeksCount: weeks.length,
      sessionsPerWeek: weeks[0]?.workouts.length ?? null,
      finalEvent: finalEvent
        ? { date: finalEvent.date, role: finalEvent.role, distanceMeters: finalEvent.target.value }
        : null,
    },
    allWeeks: weeks.map((week) => compactWeek(week)),
  };
}

function buildCalendarExamples(goal) {
  return {
    classification: 'synthetic_current_app_generator_output',
    statement: 'Compact full generated-plan examples from the current application generators, with every generated week reproduced with full workout and step detail, using deterministic synthetic fixtures copied from the two referenced test files. Non-release candidates only.',
    synthetic: true,
    releaseAuthorized: false,
    deterministic: true,
    noDatabaseOrAppChanges: true,
    fixtureSources: [EVENT_FIXTURE_SOURCE, HALF_FIXTURE_SOURCE],
    weekCoverage: 'All generated weeks are reproduced in order in "allWeeks", with full workout and step detail for each; no weeks are sampled or omitted.',
    examples: (CALENDAR_SPECS[goal.key] ?? []).map((spec) => buildCalendarExample(goal, spec)),
  };
}

function buildPacket(goal) {
  const policyId = `${POLICY_ID_PREFIX}.${goal.family}`;
  const packet = {
    schemaVersion: '1.0',
    packetKind: 'current-app-event-distance-successor-review',
    packetId: `current-app-event-distance-successor-${goal.key}-${POLICY_VERSION}`,
    subject: `${goal.label} week-by-week duration prescriptions and synthetic generated-calendar examples from the current app event-distance successor`,
    generatedBy: {
      script: 'scripts/build-coach-review-packets.mjs',
      runtime: 'Node 24 (local CommonJS TypeScript transpile hook for @/ modules; --experimental-strip-types compatible)',
      deterministic: true,
      noTimestamp: true,
      applicationGeneratorsCalled: [
        'src/application/eventDistanceCandidate.ts::generateEventDistanceCandidate',
        'src/application/halfMarathonEventCandidate.ts::generateCurrentHalfMarathonEventCandidate',
      ],
    },
    scope: {
      classification: 'current_app_output',
      statement: 'These are the current app event-distance successor v3.0.0-draft prescriptions for an established runner baseline, not a proposal for a future dynamic policy.',
      isUnfinishedDynamicProposal: false,
      excludedUnfinishedDynamicProposal: {
        module: 'src/domain/coaching/dynamicHalfMarathonProjection.ts',
        policyVersion: 'dynamic-half-marathon.long-run.v0.1.0.draft',
        reason: 'Prototype long-run-only distance-coverage projection. It does not feed active plan generation and lacks stage transitions, outcome adaptation, taper, and publication integration.',
      },
      coverage: 'Distance-specific minutes plus compact full generated-plan examples covering every week from the current app generators. No real-athlete data, approval record, publication authorization, or release authorization.',
    },
    sourcePolicy: {
      id: policyId,
      version: POLICY_VERSION,
      policyReference: `${policyId}@${POLICY_VERSION}`,
      idPrefix: POLICY_ID_PREFIX,
      lifecycle: LIFECYCLE,
      releaseAuthorized: false,
      availabilityTimeRequirement: AVAILABILITY_TIME_REQUIREMENT,
      timeWarning: TIME_WARNING,
      removedEvidence: 'confirmed_day_limits',
      sourceReferences: [
        'workload-engine.v1.draft',
        'workload-selection.v1.draft',
        PROGRESSION_SOURCE[goal.key],
        'distance-specific-workout-progression.v1.draft',
      ],
      additionalGeneratedReferences: 'A built policy also includes workloadPlan.version, workloadPlan.policyVersion, and pacePrescription.policyVersion; those are runner-specific and are not fixed packet values.',
      requiredEvidence: [...REQUIRED_EVIDENCE],
      missingCapabilities: [...MISSING_CAPABILITIES],
    },
    goal: {
      family: goal.family,
      label: goal.label,
      finalGoalEvent: {
        distanceMeters: goal.eventDistanceMeters,
        distanceKm: goal.eventDistanceKm,
        scheduledInFinalWeek: true,
        replacesFinalWeekLongRun: true,
      },
      durationSelection: goal.durationSelection,
      supportedDurations: [...goal.durations],
    },
    representativeBaseline: {
      weeklyMinutes: ESTABLISHED_BASELINE.weeklyMinutes,
      longestSessionMinutes: ESTABLISHED_BASELINE.longestSessionMinutes,
      rationale: 'Single established-runner baseline meeting the strictest current entry values across all four distances (42K: 180 weekly minutes and 40 longest-session minutes), used unchanged so the four progressions are comparable.',
      meetsWeeklyAndLongEntryThresholds: true,
      comfortableRunMinutes: 'Confirmed separately at entry (at least 40 minutes for the strictest distance); not consumed by eventWorkoutMinutes.',
    },
    entryThresholds: {
      sourceFile: goal.entry.sourceFile,
      sourceSymbol: goal.entry.sourceSymbol,
      displaySource: 'src/features/execution/planBlockerRouting.ts (entryRequirements / planBlockerExplanation)',
      weeklyRunningMinutes: goal.entry.weeklyRunningMinutes,
      longestSessionMinutes: goal.entry.longestSessionMinutes,
      comfortableRunMinutes: goal.entry.comfortableRunMinutes,
      minimumTrainingDays: { ...goal.entry.minimumTrainingDays },
      reasonCodes: [...goal.entry.reasonCodes],
      note: 'Thresholds gate the current-app candidate; they are not modified by this packet and are not inferred from the baseline.',
    },
    variants: Object.fromEntries(Object.entries(goal.variants).map(([key, value]) => [key, { ...value }])),
    progression: {
      source: {
        module: PROGRESSION_MODULE,
        function: PROGRESSION_FUNCTION,
        runtimeImport: "import { eventWorkoutMinutes } from '../src/domain/coaching/eventDistanceWorkoutProgression.ts';",
        workoutArraysCopied: false,
        note: 'Every minute value below is a direct call to eventWorkoutMinutes(goal, role, week, totalWeeks, baseline).',
      },
      baselineAdjustment: {
        easy: 'baseline.weeklyMinutes / 3 compared with the distance reference, rounded to 5 minutes and bounded to +/-5, with a floor of 15 minutes.',
        long: 'baseline.longestSessionMinutes compared with the distance reference, rounded to 5 minutes and bounded to +/-10, with a floor of 25 minutes.',
        quality: 'No baseline adjustment.',
      },
      durations: goal.durations.map((totalWeeks) => buildDuration(goal.family, totalWeeks)),
    },
    calendarExamples: buildCalendarExamples(goal),
    limitations: [...SHARED_LIMITATIONS, ...goal.goalLimitations],
  };
  const digest = createHash('sha256').update(JSON.stringify(packet)).digest('hex');
  return { ...packet, contentDigest: { algorithm: 'sha256', value: digest } };
}

function outputDirectory(argv) {
  let directory = null;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--out') {
      directory = argv[index + 1] ?? null;
      index += 1;
    } else if (argument !== '--help' && argument !== '-h' && !argument.startsWith('-') && directory === null) {
      directory = argument;
    }
  }
  if (!directory) {
    throw new Error('Usage: node --experimental-strip-types scripts/build-coach-review-packets.mjs <output-directory>');
  }
  return directory;
}

function main() {
  const directory = outputDirectory(process.argv.slice(2));
  mkdirSync(directory, { recursive: true });
  const notGenerated = [];
  for (const goal of GOALS) {
    const packet = buildPacket(goal);
    for (const example of packet.calendarExamples.examples) {
      if (example.status !== 'generated') {
        notGenerated.push(`${packet.packetId}: ${example.id}: ${example.reasonCodes.join(',')}`);
      }
    }
    const contents = `${JSON.stringify(packet, null, 2)}\n`;
    writeFileSync(join(directory, `${goal.key}.json`), contents, 'utf8');
  }
  if (notGenerated.length) {
    console.error(`Calendar examples not generated (${notGenerated.length}):`);
    for (const item of notGenerated) console.error(`  - ${item}`);
  }
}

main();
