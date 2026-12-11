import { Platform } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import type { Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { CoachId } from '@/domain/coachSelection';

export type CoachHomeHandle = {
  deliver(message: string): Promise<void>;
  microphoneResult(approved: boolean): Promise<void>;
};
type Props = {
  coach: CoachId;
  style: StyleProp<ViewStyle>;
  ref: Ref<CoachHomeHandle>;
  onCoachMessage(event: { nativeEvent: { message: string } }): void;
};
function loadNativeView() {
  if (Platform.OS !== 'android') return null;
  try { return requireNativeViewManager<Props>('TortoCoach'); }
  catch { return null; }
}
export const CoachHomeView = loadNativeView();
