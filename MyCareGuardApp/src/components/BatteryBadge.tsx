import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useApp } from '../context/AppContext';
import { radius, spacing, tabularNums, typography } from '../theme';

interface BatteryBadgeProps {
  level: number;
  charging?: boolean;
}

export function BatteryBadge({ level, charging = false }: BatteryBadgeProps) {
  const { theme } = useApp();
  const { colors } = theme;

  const rounded = Math.round(level);
  let Icon: LucideIcon = BatteryFull;
  let fg = colors.safe;

  if (charging) {
    Icon = BatteryCharging;
    fg = colors.info;
  } else if (rounded <= 20) {
    Icon = BatteryLow;
    fg = colors.critical;
  } else if (rounded <= 45) {
    Icon = BatteryMedium;
    fg = colors.warning;
  }

  return (
    <View
      accessibilityLabel={`Band battery ${rounded} percent`}
      style={[
        styles.badge,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
        },
      ]}
    >
      <Icon size={16} color={fg} strokeWidth={2.2} />
      <Text
        style={[
          typography.caption,
          tabularNums,
          { color: colors.textSecondary, fontWeight: '700' },
        ]}
      >
        {rounded}%
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
  },
});
