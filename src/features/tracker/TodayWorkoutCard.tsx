import { MotionPressable, Reveal } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { isDateOnly } from '@/domain/calendar/dateOnly';
import { loadCurrentAccountPlanFacts } from '@/application/planAvailability';
import { openingLongRunIssue } from '@/application/activeDistancePaceProposal';
import { runnerLocalDate } from '@/domain/planning/beginner5kRunnerEvidence';
import { localDateOnly, sessionsForDate } from '@/features/execution/viewModel';
import { presentAuthoredWorkout } from '@/features/execution/workoutPresentation';

export type TodayWorkout = {
  title: string;
  detail?: string;
  sessionId?: string;
};

const ORANGE = '#CB400D';
const BURNT = '#A6481C';
const INK = '#1D1917';
const MUTED = '#67615B';
const BORDER = '#EADFD6';

const fontFamily = Platform.select({
  ios: 'System',
  android: 'Inter',
  default: 'System',
});

export async function readTodayWorkout(owner: string): Promise<TodayWorkout> {
  const facts = await loadCurrentAccountPlanFacts();
  if (facts.ownerId !== owner) throw new Error('ownerId mismatch');

  const snapshot = facts.activeSnapshot;
  if (!snapshot) return { title: 'No active plan' };
  if (snapshot.plan.mode !== 'real' || snapshot.plan.recommendationState !== 'active') {
    return { title: 'Review your plan' };
  }

  const resolutions = [...(facts.activeResolutions ?? [])];
  if (facts.draft && resolutions.length === 0) {
    const date = runnerLocalDate(new Date().toISOString(), facts.draft.timezone);
    if (date && isDateOnly(date) && openingLongRunIssue(snapshot, facts.draft, date)) {
      return { title: 'Review your plan' };
    }
  }

  const today = localDateOnly();
  const sessions = sessionsForDate(snapshot.assignments, resolutions, today, today);

  const scheduled = sessions.find(session => session.state === 'scheduled');
  if (scheduled) {
    const presented = presentAuthoredWorkout(
      scheduled.prescription,
      scheduled.assignment.role,
      facts.activeUnits ?? facts.draft?.units ?? 'metric',
    );
    return {
      sessionId: scheduled.assignment.id,
      title: presented.title,
      detail: presented.target ?? undefined,
    };
  }

  if (sessions.length < snapshot.assignments.filter(a => a.plannedDate === today).length) {
    return { title: 'Check your plan' };
  }
  if (sessions.some(session => session.state === 'completed')) return { title: 'Workout complete' };
  if (sessions.some(session => session.state === 'partial')) return { title: 'Partially completed' };
  if (sessions.some(session => session.state === 'skipped')) return { title: 'Workout skipped' };
  return { title: 'No workout scheduled' };
}

type LoadState = {
  loading: boolean;
  error: boolean;
  data: TodayWorkout | null;
};

export default function TodayWorkoutCard({ owner }: { owner: string }) {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({
    loading: true,
    error: false,
    data: null,
  });
  const generation = useRef(0);
  const tapping = useRef(false);

  const load = useCallback(() => {
    const gen = ++generation.current;
    return readTodayWorkout(owner)
      .then((data) => {
        if (gen === generation.current) {
          setState({ loading: false, error: false, data });
        }
      })
      .catch(() => {
        if (gen === generation.current) {
          setState({ loading: false, error: true, data: null });
        }
      });
  }, [owner]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const scheduleLocalMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      );
      const delay = Math.max(nextMidnight.getTime() - now.getTime(), 1000);
      timer = setTimeout(() => {
        if (cancelled) return;
        setState((prev) => ({ ...prev, loading: true, error: false }));
        void load();
        scheduleLocalMidnight();
      }, delay);
    };

    void load();
    scheduleLocalMidnight();

    return () => {
      cancelled = true;
      generation.current += 1;
      if (timer) clearTimeout(timer);
    };
  }, [load]);

  const onPress = useCallback(async () => {
    if (tapping.current) return;
    const current = state.data;
    if (!current) return;

    const gen = generation.current;
    tapping.current = true;
    haptic('selection');
    try {
      if (!current.sessionId) {
        router.push('/plan');
        return;
      }

      const fresh = await readTodayWorkout(owner);
      if (gen !== generation.current) return;

      if (fresh.sessionId === current.sessionId) {
        router.push({
          pathname: '/training/[sessionId]',
          params: { sessionId: current.sessionId },
        });
      } else {
        router.push('/plan');
      }
    } catch {
      if (gen === generation.current) router.push('/plan');
    } finally {
      tapping.current = false;
    }
  }, [state.data, owner, router]);

  const isInitialLoading = state.loading && !state.data;
  const buttonLabel = state.data?.sessionId ? 'Start workout' : 'View plan';

  return (
    <Reveal style={styles.card}>
      <View style={styles.left}>
        <Text style={styles.eyebrow}>Today’s workout</Text>
        {isInitialLoading ? (
          <Text style={styles.title}>Checking your plan…</Text>
        ) : state.error ? (
          <Text style={styles.title}>Couldn’t load today’s workout</Text>
        ) : (
          <>
            <Text style={styles.title} numberOfLines={2}>
              {state.data?.title ?? 'View your plan'}
            </Text>
            {state.data?.detail ? (
              <Text style={styles.detail} numberOfLines={1}>
                {state.data.detail}
              </Text>
            ) : null}
          </>
        )}
      </View>

      {isInitialLoading ? (
        <View style={styles.capsule}>
          <ActivityIndicator color="#FFFFFF" size="small" />
        </View>
      ) : state.error ? (
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading today's workout"
          onPress={() => {
          setState((prev) => ({ ...prev, loading: true, error: false }));
          void load();
        }}
          style={({ pressed }) => [styles.capsule, pressed && styles.capsulePressed]}
        >
          <Text style={styles.capsuleText}>Retry</Text>
        </MotionPressable>
      ) : (
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={buttonLabel}
          accessibilityHint={
            state.data?.sessionId
              ? 'Opens today’s scheduled workout'
              : 'Opens your training plan'
          }
          disabled={state.loading}
          onPress={onPress}
          style={({ pressed }) => [styles.capsule, pressed && styles.capsulePressed]}
        >
          <Text style={styles.capsuleText}>{buttonLabel}</Text>
        </MotionPressable>
      )}
    </Reveal>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 15,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    shadowColor: '#2E2118',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  left: {
    flexShrink: 1,
    flexBasis: 120,
    flexGrow: 1,
    maxWidth: '100%',
  },
  eyebrow: {
    fontFamily,
    fontSize: 12,
    fontWeight: '600',
    color: BURNT,
    letterSpacing: 0.2,
    marginBottom: 4,
  },
  title: {
    fontFamily,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 23,
    color: INK,
  },
  detail: {
    fontFamily,
    fontSize: 13,
    color: MUTED,
    marginTop: 4,
  },
  capsule: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
    backgroundColor: ORANGE,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  capsulePressed: {
    opacity: 0.85,
  },
  capsuleText: {
    fontFamily,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
