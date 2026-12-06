import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';

import { useApp } from '../../context/AppContext';
import { radius, spacing, typography } from '../../theme';

export type ChipTone =
  | 'neutral'
  | 'primary'
  | 'safe'
  | 'warning'
  | 'critical'
  | 'info';

interface ChipProps {
  label: string;
  icon?: LucideIcon;
  tone?: ChipTone;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
  dot?: boolean;
}

export function Chip({
  label,
  icon: Icon,
  tone = 'neutral',
  size = 'md',
  style,
  dot = false,
}: ChipProps) {
  const { theme } = useApp();
  const { colors } = theme;

  const toneMap = {
    neutral: {
      bg: colors.surfaceMuted,
      fg: colors.textSecondary,
      border: colors.border,
    },
    primary: {
      bg: colors.primarySoft,
      fg: colors.primaryText,
      border: colors.primaryBorder,
    },
    safe: {
      bg: colors.safeSoft,
      fg: colors.safe,
      border: colors.safeBorder,
    },
    warning: {
      bg: colors.warningSoft,
      fg: colors.warning,
      border: colors.warningBorder,
    },
    critical: {
      bg: colors.criticalSoft,
      fg: colors.critical,
      border: colors.criticalBorder,
    },
    info: {
      bg: colors.infoSoft,
      fg: colors.info,
      border: colors.infoBorder,
    },
  }[tone];

  return (
    <View
      style={[
        styles.chip,
        size === 'sm' && styles.chipSmall,
        {
          backgroundColor: toneMap.bg,
          borderColor: toneMap.border,
        },
        style,
      ]}
    >
      {dot ? (
        <View style={[styles.dot, { backgroundColor: toneMap.fg }]} />
      ) : null}
      {Icon ? (
        <Icon size={size === 'sm' ? 12 : 14} color={toneMap.fg} strokeWidth={2.2} />
      ) : null}
      <Text
        style={[
          typography.caption,
          styles.label,
          size === 'sm' && styles.labelSmall,
          { color: toneMap.fg },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 1,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  chipSmall: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontWeight: '600',
  },
  labelSmall: {
    fontSize: 11,
  },
});
