import { useEffect, useState } from 'react';
import { FitnessAssessmentRepository } from '@/data/fitnessAssessmentRepository';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import type { CoachId } from '@/domain/coachSelection';
import { selectedCoachForOwner, validCoach } from '@/domain/coachMotion';
import { readCachedOnboardingState } from '@/services/account/accountStateCache';
import { useAuth } from '@/features/auth/AuthProvider';

export function useSelectedCoach(): CoachId | null {
  const auth = useAuth();
  const ownerId = auth.user?.id ?? null;
  // AuthProvider replaces the user before remote restoration finishes; its old
  // onboarding value must not cross that transition into another account.
  const answersCoach = auth.status === 'ready' || auth.status === 'network_error' ? validCoach(auth.onboarding?.answers?.coachId) : null;
  const [fallback, setFallback] = useState<{ ownerId: string; coach: CoachId | null } | null>(null);
  useEffect(() => {
    if (!ownerId || answersCoach) return;
    let cancelled = false;
    void (async () => {
      const database = await openAppDatabase();
      await migrate(database, new Date().toISOString());
      const draft = await new FitnessAssessmentRepository(database, ownerId).loadDraft();
      const coach = validCoach(draft?.coachId) ?? validCoach((await readCachedOnboardingState(ownerId))?.answers?.coachId);
      if (!cancelled) setFallback({ ownerId, coach });
    })().catch(() => { if (!cancelled) setFallback({ ownerId, coach: null }); });
    return () => { cancelled = true; };
  }, [ownerId, answersCoach]);
  return selectedCoachForOwner(ownerId, answersCoach, fallback);
}
