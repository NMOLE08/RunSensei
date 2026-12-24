import { StyleSheet, Text as NativeText, TextInput as NativeInput, type TextProps, type TextInputProps } from 'react-native';
import { fontFamily } from './tokens';

// Select the actual bundled face after style overrides, without synthesizing bold on Android.
export function resolveTextStyle(style: TextProps['style']) {
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  const weight = fontWeight === 'bold' ? 700 : Number(fontWeight);
  const family = weight >= 700 ? fontFamily.bold
    : weight >= 600 ? fontFamily.semiBold
    : weight >= 500 ? fontFamily.medium
    : fontFamily.regular;
  return { ...rest, fontFamily: family };
}

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={resolveTextStyle(style)} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  return <NativeInput {...props} style={resolveTextStyle(style)} />;
}
