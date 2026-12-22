import { createContext } from 'react';
import { Platform } from 'react-native';

export const supportsDatePickerBlur =
  Platform.OS === 'web' || (Platform.OS === 'android' && Number(Platform.Version) >= 31);

export const DatePickerBackdropContext = createContext<((mounted: boolean) => void) | null>(null);
