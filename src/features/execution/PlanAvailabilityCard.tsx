import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { PlanStatus, PlanLink } from './PlanStatus';
import { AppText, Disclosure } from '@/design/components';
import type { PlanAvailability } from '@/domain/assessment/planAvailability';
import { consumerStatusForPlanAvailability, planAvailabilityRecoveryPath, presentPlanAvailability } from './planAvailabilityPresentation';

export function PlanAvailabilityCard({ value, footer }: { value: PlanAvailability; footer?: ReactNode }) {
  const status = consumerStatusForPlanAvailability(value);
  const recovery = presentPlanAvailability(value);
  // Publication services own their runner-facing status. For local
  // availability states, use the more specific explanation layer so an
  // unsupported marathon does not look like a missing runner answer.
  const presentation = value.consumerStatus ? { title: status.title, message: status.message } : { title: recovery.title, message: recovery.explanation };
  const actionLabel = value.consumerStatus ? status.recovery?.actionLabel ?? categoryActionLabel(status.code) : recovery.actionLabel ?? categoryActionLabel(status.code);
  const actionPath = planAvailabilityRecoveryPath(value, status, recovery);
  return <PlanStatus title={presentation.title} actionLabel={actionLabel}
    onAction={actionPath ? () => router.push(actionPath as Href) : undefined}
    footer={<>
      <PlanLink label="Start a run" onPress={() => router.push('/run?mode=run' as Href)} />
      {footer}
      {__DEV__ && status.diagnostics.reasonCodes.length > 0 && <Disclosure title="Technical details" summary="Developer-only reason codes"><AppText variant="meta">{status.diagnostics.reasonCodes.join(' · ')}</AppText></Disclosure>}
    </>}>
    {presentation.message}
  </PlanStatus>;
}

function categoryActionLabel(code: ReturnType<typeof consumerStatusForPlanAvailability>['code']) {
  if (code === 'production_authorization_failure' || code === 'plan_persistence_failure' || code === 'publication_conflict') return 'Try again';
  return ({ more_information_needed: 'Add running information', reassessment_required: 'Review your running level', schedule_conflict: 'Edit training days', health_review_required: 'Review health information', program_not_supported: 'Review your goal', policy_approval_pending: 'Review your starting point', preview_available: 'Open preview', plan_ready: 'Open plan' })[code];
}
