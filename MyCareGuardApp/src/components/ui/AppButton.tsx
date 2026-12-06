import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useApp } from '../../context/AppContext';
import { brandGradient, radius, spacing, typography } from '../../theme';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'dangerSoft';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  subtitle?: string;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}

export function AppButton({
  label,
  onPress,
  icon: Icon,
  subtitle,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  style,
  accessibilityHint,
}: AppButtonProps) {
  const { theme } = useApp();
  const { colors } = theme;
  const isDisabled = disabled || loading;

  const palette = {
    primary: {
      fg: colors.onPrimary,
      bg: colors.primary,
      border: 'transparent',
    },
    secondary: {
      fg: colors.text,
      bg: colors.surfaceMuted,
      border: colors.border,
    },
    ghost: {
      fg: colors.primaryText,
      bg: 'transparent',
      border: 'transparent',
    },
    danger: {
      fg: '#FFFFFF',
      bg: colors.criticalStrong,
      border: colors.criticalStrong,
    },
    dangerSoft: {
      fg: colors.critical,
      bg: colors.criticalSoft,
      border: colors.criticalBorder,
    },
  }[variant];

  const content = (
    <>
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : Icon ? (
        <Icon size={size === 'lg' ? 21 : 18} color={palette.fg} strokeWidth={2.2} />
      ) : null}
      <View style={styles.labelGroup}>
        <Text
          style={[
            typography.bodyStrong,
            { color: palette.fg, fontSize: size === 'lg' ? 16 : 15 },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {subtitle ? (
          <Text
            style={[
              typography.caption,
              {
                color: palette.fg,
                opacity: 0.72,
                marginTop: 1,
              },
            ]}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${label}. ${subtitle}` : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pressable,
        size === 'lg' && styles.pressableLarge,
        subtitle ? styles.withSubtitle : null,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {variant === 'primary' || variant === 'danger' ? (
        <LinearGradient
          colors={
            variant === 'danger'
              ? (['#EF4444', '#DC2626'] as const)
              : brandGradient
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.fill,
            {
              borderColor: palette.border,
            },
          ]}
        >
          {content}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.fill,
            {
              backgroundColor: palette.bg,
              borderColor: palette.border,
              borderWidth: variant === 'ghost' ? 0 : 1,
            },
          ]}
        >
          {content}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  pressableLarge: {
    minHeight: 52,
  },
  withSubtitle: {
    minHeight: 62,
  },
  fill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    minHeight: 48,
    flex: 1,
  },
  labelGroup: {
    alignItems: 'flex-start',
    maxWidth: '88%',
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.988 }],
  },
  disabled: {
    opacity: 0.5,
  },
});
