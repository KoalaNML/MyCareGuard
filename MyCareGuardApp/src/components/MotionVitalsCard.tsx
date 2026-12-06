import {
  Activity,
  Footprints,
  Gauge,
  Timer,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getFallSensitivityOption } from '../constants';
import { useApp } from '../context/AppContext';
import { radius, spacing, tabularNums, typography } from '../theme';
import type { ActivityState } from '../types';
import {
  activityDescription,
  activityLabel,
  formatDuration,
  formatSteps,
} from '../utils/format';
import { clamp } from '../utils/geo';
import { Card, Chip } from './ui';

interface MotionVitalsCardProps {
  activity: ActivityState;
  inactivitySeconds: number;
  steps: number;
  motionG: number;
  isBuzzing: boolean;
}

function activityTone(activity: ActivityState): 'safe' | 'primary' | 'warning' {
  if (activity === 'walking') {
    return 'safe';
  }
  if (activity === 'inactive') {
    return 'warning';
  }
  return 'primary';
}

export function MotionVitalsCard({
  activity,
  inactivitySeconds,
  steps,
  motionG,
  isBuzzing,
}: MotionVitalsCardProps) {
  const { theme, settings } = useApp();
  const { colors } = theme;
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTick((current) => current + 1);
    }, 900);
    return () => {
      clearInterval(interval);
    };
  }, []);

  const bars = useMemo(() => {
    const length = 32;
    return Array.from({ length }, (_, index) => {
      const phase = tick - (length - 1 - index);
      const wobble =
        Math.sin(phase * 1.65) * 0.24 + Math.sin(phase * 0.61 + 1.2) * 0.14;
      return clamp(motionG + wobble, 0.12, 4);
    });
  }, [motionG, tick]);

  const tone = activityTone(activity);
  const accent =
    tone === 'safe'
      ? colors.safe
      : tone === 'warning'
        ? colors.warning
        : colors.primary;

  const threshold = getFallSensitivityOption(settings.fallSensitivity)
    .impactThreshold;

  const stats: {
    label: string;
    value: string;
    unit?: string;
    icon: LucideIcon;
  }[] = [
    {
      label: 'Steps today',
      value: formatSteps(steps),
      icon: Footprints,
    },
    {
      label: activity === 'walking' ? 'Still time' : 'No motion for',
      value: activity === 'walking' ? '—' : formatDuration(inactivitySeconds),
      icon: Timer,
    },
    {
      label: 'Impact',
      value: motionG.toFixed(2),
      unit: 'g',
      icon: Gauge,
    },
  ];

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[typography.micro, { color: colors.textSubtle }]}>
            GY-521 MOTION & VITALS
          </Text>
          <Text
            style={[
              typography.heading,
              { color: colors.text, marginTop: 3 },
            ]}
          >
            {activityLabel(activity)}
          </Text>
        </View>
        <Chip
          label={isBuzzing ? 'Ringing' : activityLabel(activity)}
          tone={isBuzzing ? 'warning' : tone}
          dot
          size="sm"
        />
      </View>

      <Text
        style={[
          typography.caption,
          { color: colors.textMuted, marginTop: spacing.xs, lineHeight: 17 },
        ]}
      >
        {activityDescription(activity)}
      </Text>

      <View
        style={[
          styles.motionCanvas,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.bars}>
          {bars.map((value, index) => {
            const height = 6 + (value / 4) * 46;
            const isLatest = index === bars.length - 1;
            return (
              <View
                key={index}
                style={[
                  styles.bar,
                  {
                    height,
                    backgroundColor: isLatest ? accent : colors.borderStrong,
                    opacity: isLatest ? 1 : 0.58,
                  },
                ]}
              />
            );
          })}
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thresholdLine,
            {
              bottom: `${(threshold / 4) * 100}%`,
              borderColor: colors.criticalBorder,
            },
          ]}
        >
          <Text
            style={[
              typography.caption,
              tabularNums,
              styles.thresholdLabel,
              { color: colors.critical },
            ]}
          >
            {threshold.toFixed(1)} g
          </Text>
        </View>
        <View
          pointerEvents="none"
          style={[styles.scanLine, { backgroundColor: accent }]}
        />
      </View>

      <View style={styles.statsRow}>
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <View
              key={stat.label}
              style={[
                styles.stat,
                index > 0 && {
                  borderLeftWidth: StyleSheet.hairlineWidth,
                  borderLeftColor: colors.border,
                  paddingLeft: spacing.md,
                },
              ]}
            >
              <View style={styles.statLabelRow}>
                <Icon size={12} color={colors.textSubtle} strokeWidth={2.2} />
                <Text
                  style={[typography.caption, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {stat.label}
                </Text>
              </View>
              <View style={styles.statValueRow}>
                <Text
                  style={[
                    typography.numericMedium,
                    tabularNums,
                    { color: colors.text },
                  ]}
                  numberOfLines={1}
                >
                  {stat.value}
                </Text>
                {stat.unit ? (
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textMuted, marginBottom: 2 },
                    ]}
                  >
                    {stat.unit}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        ]}
      >
        <Activity size={14} color={colors.primaryText} strokeWidth={2.2} />
        <Text
          style={[typography.caption, { color: colors.textMuted, flex: 1 }]}
        >
          6-axis IMU sampled at 50 Hz by the ESP32-C3 · fall sensitivity{' '}
          {settings.fallSensitivity}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  motionCanvas: {
    marginTop: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    height: 88,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 58,
  },
  bar: {
    flex: 1,
    borderRadius: 1.5,
    minWidth: 2,
  },
  thresholdLine: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'flex-end',
  },
  thresholdLabel: {
    fontSize: 9,
    fontWeight: '700',
    marginTop: -12,
    backgroundColor: 'transparent',
  },
  scanLine: {
    position: 'absolute',
    top: spacing.md,
    bottom: spacing.sm,
    right: spacing.md,
    width: 1.5,
    borderRadius: 1,
    opacity: 0.5,
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: spacing.lg,
  },
  stat: {
    flex: 1,
    gap: 4,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  footer: {
    marginTop: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
