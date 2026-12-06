import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useApp } from '../../context/AppContext';
import {
  radius,
  spacing,
  typography,
} from '../../theme';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  tone?: 'default' | 'critical' | 'warning' | 'success' | 'primary';
}

export function Card({
  children,
  style,
  padded = true,
  tone = 'default',
}: CardProps) {
  const { theme } = useApp();
  const { colors, shadows } = theme;

  const toneStyle: ViewStyle =
    tone === 'critical'
      ? {
          backgroundColor: colors.criticalSoft,
          borderColor: colors.criticalBorder,
        }
      : tone === 'warning'
        ? {
            backgroundColor: colors.warningSoft,
            borderColor: colors.warningBorder,
          }
        : tone === 'success'
          ? {
              backgroundColor: colors.safeSoft,
              borderColor: colors.safeBorder,
            }
          : tone === 'primary'
            ? {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primaryBorder,
              }
            : {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              };

  return (
    <View
      style={[
        styles.card,
        shadows.card,
        toneStyle,
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({
  title,
  subtitle,
  right,
  style,
}: SectionHeaderProps) {
  const { theme } = useApp();
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionText}>
        <Text
          style={[
            typography.heading,
            { color: theme.colors.text },
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[
              typography.caption,
              { color: theme.colors.textMuted, marginTop: 3 },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.sectionRight}>{right}</View> : null}
    </View>
  );
}

interface RowProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Row({ children, style }: RowProps) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Divider() {
  const { theme } = useApp();
  return (
    <View
      style={[styles.divider, { backgroundColor: theme.colors.border }]}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
  },
  padded: {
    padding: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  sectionText: {
    flex: 1,
  },
  sectionRight: {
    alignItems: 'flex-end',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
});
