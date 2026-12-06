import { ChevronRight, type LucideIcon } from 'lucide-react-native';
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

interface SettingRowProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  iconTone?: 'primary' | 'safe' | 'warning' | 'critical' | 'neutral';
  value?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  showChevron?: boolean;
}

export function SettingRow({
  title,
  description,
  icon: Icon,
  iconTone = 'primary',
  value,
  right,
  onPress,
  style,
  showChevron = false,
}: SettingRowProps) {
  const { theme } = useApp();
  const { colors } = theme;

  const tone = {
    primary: { bg: colors.primarySoft, fg: colors.primaryText },
    safe: { bg: colors.safeSoft, fg: colors.safe },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    critical: { bg: colors.criticalSoft, fg: colors.critical },
    neutral: { bg: colors.surfaceMuted, fg: colors.textMuted },
  }[iconTone];

  const content = (
    <>
      {Icon ? (
        <View style={[styles.iconBubble, { backgroundColor: tone.bg }]}>
          <Icon size={18} color={tone.fg} strokeWidth={2.2} />
        </View>
      ) : null}
      <View style={styles.textGroup}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>
          {title}
        </Text>
        {description ? (
          <Text
            style={[
              typography.caption,
              { color: colors.textMuted, marginTop: 4, lineHeight: 17 },
            ]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {right ? (
        <View style={styles.right}>{right}</View>
      ) : value ? (
        <Text style={[typography.label, { color: colors.textMuted }]}>
          {value}
        </Text>
      ) : null}
      {onPress && showChevron ? (
        <ChevronRight size={17} color={colors.textSubtle} />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          { borderColor: colors.border },
          pressed && { opacity: 0.72 },
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View style={[styles.row, { borderColor: colors.border }, style]}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  iconBubble: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textGroup: {
    flex: 1,
  },
  right: {
    alignItems: 'flex-end',
  },
});
