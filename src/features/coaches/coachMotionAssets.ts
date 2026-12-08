/* eslint-disable @typescript-eslint/no-require-imports -- Metro resolves bundled native assets through literal requires. */
import type { ImageSourcePropType } from 'react-native';
import type { CoachId } from '@/domain/coachSelection';
import type { CoachAnimationKind } from '@/domain/coachMotion';

export const coachMotionAssets: Record<CoachId, Record<CoachAnimationKind, { file: number; animated: ImageSourcePropType; first: ImageSourcePropType; last: ImageSourcePropType }>> = {
  moss: {
    milestone: { file: require('../../../artifacts/moss/animation/Moss - Milestone Completion - 6s.riv'), animated: require('../../../artifacts/moss/animation/Moss - Milestone Completion - 6s.webp'), first: require('../../../assets/coaches/moss-milestone-first.webp'), last: require('../../../assets/coaches/moss-milestone-last.webp') },
    timer: { file: require('../../../artifacts/moss/animation/Moss - Timer Signal - Redrawn Hands.riv'), animated: require('../../../artifacts/moss/animation/Moss - Timer Signal - Redrawn Hands.webp'), first: require('../../../assets/coaches/moss-timer-first.webp'), last: require('../../../assets/coaches/moss-timer-last.webp') },
    timerAlternate: { file: require('../../../artifacts/moss/animation/Moss - Timer Signal - Wrist Turn.riv'), animated: require('../../../artifacts/moss/animation/Moss - Timer Signal - Wrist Turn.webp'), first: require('../../../assets/coaches/moss-timerAlternate-first.webp'), last: require('../../../assets/coaches/moss-timerAlternate-last.webp') },
    opening: { file: require('../../../artifacts/moss/animation/Moss - App Opening.riv'), animated: require('../../../artifacts/moss/animation/Moss - App Opening.webp'), first: require('../../../assets/coaches/moss-opening-first.webp'), last: require('../../../assets/coaches/moss-opening-last.webp') },
    recovery: { file: require('../../../artifacts/moss/animation/Moss - Recovery Sleep Loop - 6.8s.riv'), animated: require('../../../artifacts/moss/animation/Moss - Recovery Sleep Loop - 6.8s.webp'), first: require('../../../assets/coaches/moss-recovery-first.webp'), last: require('../../../assets/coaches/moss-recovery-last.webp') },
    waiting: { file: require('../../../artifacts/moss/animation/Moss - Waiting 45 Right.riv'), animated: require('../../../artifacts/moss/animation/Moss - Waiting 45 Right.webp'), first: require('../../../assets/coaches/moss-waiting-first.webp'), last: require('../../../assets/coaches/moss-waiting-last.webp') },
  },
  jett: {
    recovery: { file: require('../../../artifacts/jet/animation/Jett - Sleepy Wall Loop - 6.6s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Sleepy Wall Loop - 6.6s.webp'), first: require('../../../assets/coaches/jett-recovery-first.webp'), last: require('../../../assets/coaches/jett-recovery-last.webp') },
    waiting: { file: require('../../../artifacts/jet/animation/Jett - Waiting Loop - 10s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Waiting Loop - 10s.webp'), first: require('../../../assets/coaches/jett-waiting-first.webp'), last: require('../../../assets/coaches/jett-waiting-last.webp') },
    opening: { file: require('../../../artifacts/jet/animation/Jett-App-Opening-Lip-Corners.riv'), animated: require('../../../artifacts/jet/animation/Jett-App-Opening-Lip-Corners.webp'), first: require('../../../assets/coaches/jett-opening-first.webp'), last: require('../../../assets/coaches/jett-opening-last.webp') },
    milestone: { file: require('../../../artifacts/jet/animation/Jett - Milestone Celebration - 6s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Milestone Celebration - 6s.webp'), first: require('../../../assets/coaches/jett-milestone-first.webp'), last: require('../../../assets/coaches/jett-milestone-last.webp') },
    timer: { file: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.webp'), first: require('../../../assets/coaches/jett-timer-first.webp'), last: require('../../../assets/coaches/jett-timer-last.webp') },
    timerAlternate: { file: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.riv'), animated: require('../../../artifacts/jet/animation/Jett - Wait Signal to Thumbs-Up - 10s.webp'), first: require('../../../assets/coaches/jett-timer-first.webp'), last: require('../../../assets/coaches/jett-timer-last.webp') },
  },
};
