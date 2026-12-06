import { buildSeededChatEvidence } from '../../supabase/functions/_shared/coachChatSeed';
test('seeded examples have deterministic expected metrics and explicit synthetic provenance', () => {
  const now=Date.parse('2026-12-05T12:00:00Z'); const e=buildSeededChatEvidence(now);
  const value=(id:string)=>e.facts.find(f=>f.id===id)?.value;
  expect(e.context.dataMode).toBe('synthetic'); expect(e.warnings[0]).toContain('SYNTHETIC');
  expect(value('recent_distance')).toBe(23000); expect(value('previous_distance')).toBe(18000);
  expect(value('recent_pace')).toBeCloseTo(319.565217); expect(value('distance_change')).toBeCloseTo(27.777777);
  const gap=buildSeededChatEvidence(now,'gaps'); expect(gap.facts.find(f=>f.id==='distance_change')?.value).toBeNull();
  const timer=buildSeededChatEvidence(now,'timer'); expect(timer.facts.find(f=>f.id==='latest_pace')?.value).toBeNull();
  expect(buildSeededChatEvidence(now,'health').context.healthConcern).toBe(true);
});
