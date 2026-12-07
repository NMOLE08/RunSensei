import { requireOptionalNativeModule } from 'expo-modules-core';

export type NativeReminderPayload = {
  id: string;
  ownerId: string;
  sessionId: string;
  revisionId: string;
  coach: 'moss' | 'jett';
  scheduledAtMs: number;
  title: string;
  durationSeconds?: number;
  timezone: string;
  preview?: boolean;
  mossTimerVariant?: 'redrawn' | 'wrist';
};
export type ReminderCapabilities = {
  available: boolean;
  notifications: boolean;
  exactAlarms: boolean;
  fullScreen: boolean;
};
export type TortoRemindersNative = {
  getCapabilities(): Promise<ReminderCapabilities>;
  setOwner(ownerId: string | null): Promise<void>;
  setForeground(active: boolean): Promise<void>;
  schedule(payload: NativeReminderPayload): Promise<string>;
  updatePresentation(ownerId: string, coach: 'moss' | 'jett', mossTimerVariant: 'redrawn' | 'wrist'): Promise<void>;
  getDeliveryState(id: string): Promise<'scheduled' | 'snoozed' | 'delivered' | 'dismissed' | 'unknown'>;
  cancel(id: string): Promise<void>;
  cancelOwner(ownerId: string): Promise<void>;
  setAlarmStyle(enabled: boolean, ownerId?: string | null): Promise<void>;
  openFullScreenSettings(): Promise<void>;
  openExactAlarmSettings(): Promise<void>;
  preview(payload: NativeReminderPayload): Promise<void>;
};
const native = requireOptionalNativeModule<TortoRemindersNative>('TortoReminders');
export default native;
export const getCapabilities = async (): Promise<ReminderCapabilities> => native?.getCapabilities() ?? {
  available: false, notifications: false, exactAlarms: false, fullScreen: false,
};
const required = (): TortoRemindersNative => {
  if (!native) throw new Error('TortoReminders is unavailable on this build/platform');
  return native;
};
export const setOwner = (ownerId: string | null) => native?.setOwner(ownerId) ?? Promise.resolve();
export const setForeground = (active: boolean) => native?.setForeground(active) ?? Promise.resolve();
export const schedule = (payload: NativeReminderPayload) => required().schedule(payload);
export const updatePresentation = (ownerId: string, coach: 'moss' | 'jett', mossTimerVariant: 'redrawn' | 'wrist') => native?.updatePresentation(ownerId, coach, mossTimerVariant) ?? Promise.resolve();
export const getDeliveryState = (id: string) => native?.getDeliveryState(id) ?? Promise.resolve('unknown' as const);
export const cancel = (id: string) => native?.cancel(id) ?? Promise.resolve();
export const cancelOwner = (ownerId: string) => native?.cancelOwner(ownerId) ?? Promise.resolve();
export const setAlarmStyle = (enabled: boolean, ownerId: string | null = null) => native?.setAlarmStyle(enabled, ownerId) ?? Promise.resolve();
export const openFullScreenSettings = () => required().openFullScreenSettings();
export const openExactAlarmSettings = () => required().openExactAlarmSettings();
export const preview = (payload: NativeReminderPayload) => required().preview(payload);
