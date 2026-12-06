import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useApp } from '../../context/AppContext';
import { radius, spacing, typography } from '../../theme';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  style,
  size = 'md',
}: SegmentedControlProps<T>) {
  const { theme } = useApp();
  const { colors } = theme;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        style,
      ]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const Icon = option.icon;
        const contentColor = selected ? colors.primaryText : colors.textMuted;

        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled }}
            accessibilityLabel={option.label}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segment,
              size === 'sm' && styles.segmentSmall,
              selected && {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              pressed && !disabled && styles.pressed,
            ]}
          >
            {Icon ? (
              <Icon
                size={size === 'sm' ? 13 : 15}
                color={contentColor}
                strokeWidth={2.2}
              />
            ) : null}
            <Text
              style={[
                typography.label,
                { color: contentColor },
                selected && { fontWeight: '700' },
                size === 'sm' && { fontSize: 12 },
              ]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 2,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: spacing.sm,
  },
  segmentSmall: {
    minHeight: 32,
  },
  pressed: {
    opacity: 0.7,
  },
});
