import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chatSystemPrompt } from '../../supabase/functions/_shared/coachChat';
import {
  brandDirection,
  billingDirection,
  dataDirection,
  languageDirection,
  lockedWeekDirection,
  practiceDirection,
  relayDirections,
  safetyDirection,
  scenarioDirections,
  scenarioExamples,
  scenarioRules,
} from '../../supabase/functions/_shared/coachPersonality.js';

const coaches = ['moss', 'jett'] as const;
const requiredScenarios = [
  'identity', 'aiQuestion', 'lockedFutureWeek', 'quitRun', 'subscriptionCancellation',
  'refundRequest', 'rest', 'plateau', 'overtraining', 'missedRuns', 'teasingOptOut',
  'celebration', 'poorData', 'codeSwitch', 'multilingual',
] as const;

describe('Moss and Jett personality scenarios', () => {
  it('provides distinct calibration examples per coach for every required scenario', () => {
    expect(Object.keys(scenarioExamples).sort()).toEqual(['jett', 'moss']);
    for (const coach of coaches) {
      expect(Object.keys(scenarioExamples[coach]).sort()).toEqual([...requiredScenarios].sort());
      for (const scenario of requiredScenarios) {
        expect(String(scenarioExamples[coach][scenario]).trim().length).toBeGreaterThan(0);
      }
    }
    for (const scenario of requiredScenarios) {
      expect(scenarioExamples.moss[scenario]).not.toBe(scenarioExamples.jett[scenario]);
    }
  });

  it('keeps the shared rules explicit and complete', () => {
    expect(scenarioRules).toBe([brandDirection, lockedWeekDirection, billingDirection, practiceDirection, safetyDirection, dataDirection].join(' '));
    expect(brandDirection).toMatch(/from Torto in the first person/i);
    expect(brandDirection).toMatch(/detached AI coach/i);
    expect(brandDirection).not.toMatch(/AI coach by Torto/i);
    expect(brandDirection).toMatch(/explicitly asks whether you are an AI/i);
    expect(brandDirection).toMatch(/truthfully/i);

    expect(lockedWeekDirection).toMatch(/locked future week/i);
    expect(lockedWeekDirection).toMatch(/never reveal, guess, reconstruct/i);
    expect(lockedWeekDirection).toMatch(/brief, playful quip/i);
    expect(lockedWeekDirection).toMatch(/CURRENT unlocked focus/i);
    expect(lockedWeekDirection).toMatch(/never promise when it will unlock/i);
    expect(lockedWeekDirection).toMatch(/particular date or by a particular rule/i);

    expect(billingDirection).toMatch(/subscription cancellation or a refund request/i);
    expect(billingDirection).toMatch(/acknowledge the request promptly/i);
    expect(billingDirection).toMatch(/without teasing, shaming, stalling, pressure to stay or obstruction/i);
    expect(billingDirection).toMatch(/Never claim you can change billing/i);
    expect(billingDirection).toMatch(/Distinguish cancelling a subscription from stopping a run/i);

    expect(practiceDirection).toMatch(/quitting a run/i);
    expect(practiceDirection).toMatch(/Rest is part of training/i);
    expect(practiceDirection).toMatch(/plateau is not a verdict/i);
    expect(practiceDirection).toMatch(/missed run is not a debt/i);
    expect(practiceDirection).toMatch(/unreported sessions as unknown, not missed/i);

    expect(safetyDirection).toMatch(/Never shame, humiliate or mock/i);
    expect(safetyDirection).toMatch(/pain, injury, illness, distress, persistent exhaustion or overtraining/i);
    expect(safetyDirection).toMatch(/drop the jokes and quips immediately/i);
    expect(safetyDirection).toMatch(/Respect an opt-out from teasing on the first request/i);

    expect(dataDirection).toMatch(/poor, missing, gapped or unreliable data/i);
    expect(dataDirection).toMatch(/do not guess or invent values/i);
    expect(dataDirection).toMatch(/infer feelings, pace or effort from distance and time alone/i);
  });

  it.each(coaches)('includes scenarios, brand truth and existing format guardrails in %s text prompt', coach => {
    const prompt = chatSystemPrompt(coach);
    expect(prompt).toContain(scenarioDirections[coach]);
    expect(prompt).toContain(scenarioRules);
    expect(prompt).toContain(languageDirection);
    expect(prompt).toMatch(/Stay in the selected coach's voice/);
    expect(prompt).toMatch(/Return ONLY JSON with exactly paragraphs/);
    expect(prompt).toContain('Never change a training plan');
    expect(prompt).toMatch(/promise a race result/i);
    expect(prompt).toMatch(/clear a health hold/);
    expect(prompt).toMatch(/DO NOT put any digits in paragraphs or suggestedQuestions/);
    expect(prompt).toMatch(/locked future week or another workout/i);
    expect(prompt).toMatch(/never reveal, guess or reconstruct/i);
    expect(prompt).toMatch(/never promise an unlock date or plan change/i);
    expect(prompt).toMatch(/runner asks you to stop teasing/i);
  });

  it('keeps live relay directions aligned with the shared coach scenarios', () => {
    expect(relayDirections).toContain('get_running_context');
    expect(relayDirections).toMatch(/Never reveal, guess or reconstruct a locked future week/i);
    expect(relayDirections).toMatch(/brief in-character quip/i);
    expect(relayDirections).toMatch(/CURRENT unlocked workout or recorded focus/i);
    expect(relayDirections).toMatch(/never promise an unlock date or plan-change rule/i);
    expect(relayDirections).toMatch(/subscription cancellation or refund requests/i);
    expect(relayDirections).toMatch(/never obstruct, claim billing access or say it is done/i);
    expect(relayDirections).toMatch(/first person as Moss or Jett from Torto/i);
    expect(relayDirections).toMatch(/truthfully if explicitly asked whether you are an AI/i);
    expect(relayDirections).toMatch(/Match the runner’s language and code-switching/i);
    expect(relayDirections).toMatch(/When pain, distress or persistent exhaustion appears, stop jokes/i);
  });

  it('wires scenarios into the live personas and relay guidance', () => {
    const root = join(__dirname, '../..');
    const personas = readFileSync(join(root, 'server/coach-live/personas.mjs'), 'utf8');
    const server = readFileSync(join(root, 'server/coach-live/server.mjs'), 'utf8');
    const runningContext = readFileSync(join(root, 'server/coach-live/runningContext.mjs'), 'utf8');
    expect(personas).toContain('scenarioDirections.moss');
    expect(personas).toContain('scenarioDirections.jett');
    expect(personas).toContain('export { relayDirections }');
    expect(server).toContain("import {coaches, relayDirections} from './personas.mjs'");
    expect(server).toContain('const guidance = relayDirections');
    expect(runningContext).toMatch(/Locked future weeks are unavailable: never reveal or guess them/);
  });
});
