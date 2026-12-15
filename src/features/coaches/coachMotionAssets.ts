/* eslint-disable @typescript-eslint/no-require-imports -- Metro resolves bundled native assets through literal requires. */
import type { ImageSourcePropType } from 'react-native';
import type { CoachId } from '@/domain/coachSelection';
import type { CoachAnimationKind } from '@/domain/coachMotion';

type MotionAssets = { sound?: number; animated: ImageSourcePropType; first: ImageSourcePropType; last: ImageSourcePropType } & (
  | { file: number; iosAnimated?: never }
  | { file?: never; iosAnimated: ImageSourcePropType }
);

export const coachMotionAssets: Record<CoachId, Record<CoachAnimationKind, MotionAssets>> = {
  moss: {
    goalPeek: {
      animated: require('../../../artifacts/moss/animation/goal-peek/Moss-Goal-Peek.webp'),
      iosAnimated: require('../../../artifacts/moss/animation/goal-peek/Moss-Goal-Peek-ios.gif'),
      first: require('../../../assets/coaches/moss-goal-peek-still.webp'),
      last: require('../../../assets/coaches/moss-goal-peek-still.webp'),
    },
    onboardingNotes: {
      animated: require('../../../artifacts/moss/animation/onboarding-notes/Moss-Onboarding-Notes.webp'),
      iosAnimated: require('../../../artifacts/moss/animation/onboarding-notes/Moss-Onboarding-Notes-ios.gif'),
      first: require('../../../assets/coaches/moss-onboarding-notes-still.webp'),
      last: require('../../../assets/coaches/moss-onboarding-notes-still.webp'),
    },
    takingNotes: {
      animated: require('../../../artifacts/moss/animation/taking-notes/Moss-Taking-Notes.webp'),
      iosAnimated: require('../../../artifacts/moss/animation/taking-notes/Moss-Taking-Notes-ios.gif'),
      first: require('../../../assets/coaches/moss-taking-notes-still.webp'),
      last: require('../../../assets/coaches/moss-taking-notes-still.webp'),
    },
    headShake: {
      animated: require('../../../artifacts/moss/animation/head-nod/Moss-Head-Nod.webp'),
      iosAnimated: require('../../../artifacts/moss/animation/head-nod/Moss-Head-Nod-ios.gif'),
      first: require('../../../assets/coaches/moss-head-shake-still.webp'),
      last: require('../../../assets/coaches/moss-head-shake-still.webp'),
    },
    milestone: { file: require('../../../artifacts/moss/animation/Moss - Milestone Completion - 6s.riv'), animated: require('../../../artifacts/moss/animation/Moss - Milestone Completion - 6s.webp'), first: require('../../../assets/coaches/moss-milestone-first.webp'), last: require('../../../assets/coaches/moss-milestone-last.webp') },
    timer: { file: require('../../../artifacts/moss/animation/Moss - Timer Signal - Redrawn Hands.riv'), animated: require('../../../artifacts/moss/animation/Moss - Timer Signal - Redrawn Hands.webp'), first: require('../../../assets/coaches/moss-timer-first.webp'), last: require('../../../assets/coaches/moss-timer-last.webp') },
    timerAlternate: { file: require('../../../artifacts/moss/animation/Moss - Timer Signal - Wrist Turn.riv'), animated: require('../../../artifacts/moss/animation/Moss - Timer Signal - Wrist Turn.webp'), first: require('../../../assets/coaches/moss-timerAlternate-first.webp'), last: require('../../../assets/coaches/moss-timerAlternate-last.webp') },
    opening: {
      animated: require('../../../artifacts/moss/animation/hi-wave/Moss-Hi.webp'),
      iosAnimated: require('../../../artifacts/moss/animation/hi-wave/Moss-Hi-ios.gif'),
      first: require('../../../assets/coaches/moss-hi-still.webp'),
      last: require('../../../assets/coaches/moss-hi-still.webp'),
    },
    recovery: {
      sound: require('../../../artifacts/moss/audio/recovery-snore.wav'),
      animated: require('../../../artifacts/moss/animation/Moss - Recovery Snore.webp'),
      iosAnimated: require('../../../artifacts/moss/animation/Moss - Recovery Snore-ios.gif'),
      first: require('../../../assets/coaches/moss-recovery-snore-still.webp'),
      last: require('../../../assets/coaches/moss-recovery-snore-still.webp'),
    },
    waiting: { file: require('../../../artifacts/moss/animation/Moss - Waiting 45 Right.riv'), animated: require('../../../artifacts/moss/animation/Moss - Waiting 45 Right.webp'), first: require('../../../assets/coaches/moss-waiting-first.webp'), last: require('../../../assets/coaches/moss-waiting-last.webp') },
  },
  jett: {
    goalPeek: {
      animated: require('../../../artifacts/jet/animation/goal-peek/Jett-Goal-Peek.webp'),
      iosAnimated: require('../../../artifacts/jet/animation/goal-peek/Jett-Goal-Peek-ios.gif'),
      first: require('../../../assets/coaches/jett-goal-peek-still.webp'),
      last: require('../../../assets/coaches/jett-goal-peek-still.webp'),
    },
    onboardingNotes: {
      animated: require('../../../artifacts/jet/animation/onboarding-notes/Jett-Onboarding-Notes.webp'),
      iosAnimated: require('../../../artifacts/jet/animation/onboarding-notes/Jett-Onboarding-Notes-ios.gif'),
      first: require('../../../assets/coaches/jett-onboarding-notes-still.webp'),
      last: require('../../../assets/coaches/jett-onboarding-notes-still.webp'),
    },
    takingNotes: {
      animated: require('../../../artifacts/jet/animation/taking-notes/Jett-Taking-Notes.webp'),
      iosAnimated: require('../../../artifacts/jet/animation/taking-notes/Jett-Taking-Notes-ios.gif'),
      first: require('../../../assets/coaches/jett-taking-notes-still.webp'),
      last: require('../../../assets/coaches/jett-taking-notes-still.webp'),
    },
    headShake: {
      animated: require('../../../artifacts/jet/animation/head-nod/Jett-Head-Nod.webp'),
      iosAnimated: require('../../../artifacts/jet/animation/head-nod/Jett-Head-Nod-ios.gif'),
      first: require('../../../assets/coaches/jett-head-shake-still.webp'),
      last: require('../../../assets/coaches/jett-head-shake-still.webp'),
    },
    recovery: {
      sound: require('../../../artifacts/jet/audio/recovery-snore.wav'),
      animated: require('../../../artifacts/jet/animation/Jett - Recovery Snore.webp'),
      iosAnimated: require('../../../artifacts/jet/animation/Jett - Recovery Snore-ios.gif'),
      first: require('../../../assets/coaches/jett-recovery-snore-still.webp'),
      last: require('../../../assets/coaches/jett-recovery-snore-still.webp'),
    },
    waiting: { file: require('../../../artifacts/jet/animation/Jett - Waiting Loop - 10s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Waiting Loop - 10s.webp'), first: require('../../../assets/coaches/jett-waiting-first.webp'), last: require('../../../assets/coaches/jett-waiting-last.webp') },
    opening: {
      animated: require('../../../artifacts/jet/animation/hi-wave/Jett-Hi.webp'),
      iosAnimated: require('../../../artifacts/jet/animation/hi-wave/Jett-Hi-ios.gif'),
      first: require('../../../assets/coaches/jett-hi-still.webp'),
      last: require('../../../assets/coaches/jett-hi-still.webp'),
    },
    milestone: { file: require('../../../artifacts/jet/animation/Jett - Milestone Celebration - 6s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Milestone Celebration - 6s.webp'), first: require('../../../assets/coaches/jett-milestone-first.webp'), last: require('../../../assets/coaches/jett-milestone-last.webp') },
    timer: { file: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.webp'), first: require('../../../assets/coaches/jett-timer-first.webp'), last: require('../../../assets/coaches/jett-timer-last.webp') },
    timerAlternate: { file: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.webp'), first: require('../../../assets/coaches/jett-timer-first.webp'), last: require('../../../assets/coaches/jett-timer-last.webp') },
  },
};
