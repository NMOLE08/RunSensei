import { AppText, Button, Card, Disclosure } from '@/design/components';
import type { PreparedPlanCandidateView } from '@/application/preparedPlanCandidate';

/**
 * Non-blocking provenance for a restored calendar. A changed profile never
 * deletes or hides the saved plan; it only tells the runner what to review.
 * A later health signal keeps the calendar visible but states the safety hold.
 */
export function PreparedPlanCandidateNotice({ value, onRegenerate }: { value?: PreparedPlanCandidateView; onRegenerate?: () => void }) {
  const healthHold = value?.healthHold;
  if (healthHold?.active) return <Card>
    <AppText variant="meta">SAVED CALENDAR · SAFETY HOLD</AppText>
    <AppText variant="label">Your saved calendar is kept, but training changes are paused</AppText>
    <AppText>The calendar below is the plan prepared earlier. New health information requires review before this plan can be activated, published, or rebuilt. No saved workouts in that calendar have been changed; do not treat it as cleared for training.</AppText>
    <AppText>Finish the health review before asking Torto for a fresh calendar.</AppText>
    {__DEV__ && <Disclosure title="Technical details" summary="Developer-only safety reasons"><AppText variant="meta">{healthHold.reasonCodes.join(' · ')}</AppText></Disclosure>}
  </Card>;
  const olderWorkoutRules = (value?.payload.kind === 'event_distance' || value?.payload.kind === 'half_marathon')
    && value.candidate.provenance.policyVersion !== '4.2.0-draft';
  if (olderWorkoutRules) return <Card>
    <AppText variant="meta">SAVED CALENDAR</AppText>
    <AppText variant="label">This calendar uses earlier workout rules</AppText>
    <AppText>Its runs do not include the current distance-specific progression. Rebuild the calendar from your saved running information to see the approved plan.</AppText>
    {onRegenerate && <Button label="Rebuild calendar" tone="secondary" onPress={onRegenerate} />}
  </Card>;
  const mismatch = value?.staleAgainstCurrentProfile;
  if (!mismatch?.changed) return null;
  return <Card>
    <AppText variant="meta">SAVED CALENDAR</AppText>
    <AppText variant="label">This calendar was prepared from earlier information</AppText>
    <AppText>Your running information has changed. Update the calendar before activating this plan.</AppText>
    {onRegenerate && <Button label="Update calendar" tone="secondary" onPress={onRegenerate} />}
    {__DEV__ && <Disclosure title="Technical details" summary="Developer-only evidence fingerprints"><AppText variant="meta">PREPARED · {mismatch.generatedEvidenceFingerprint}</AppText><AppText variant="meta">CURRENT · {mismatch.currentEvidenceFingerprint}</AppText></Disclosure>}
  </Card>;
}
