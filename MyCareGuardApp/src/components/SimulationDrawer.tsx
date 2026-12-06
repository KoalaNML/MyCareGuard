import {
  BellRing,
  ChevronDown,
  ChevronUp,
  Route,
  RotateCcw,
  Sparkles,
  TriangleExclamationPoint,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useApp } from '../context/AppContext';
import { radius, spacing, typography } from '../theme';
import { Card } from './ui';

interface ActionTile {
  key: 'fall' | 'sos' | 'wander' | 'reset';
  label: string;
  description: string;
  icon: LucideIcon;
  tone: 'critical' | 'warning' | 'info' | 'neutral';
}

const ACTIONS: ActionTile[] = [
  {
    key: 'fall',
    label: 'Simulate Fall',
    description: 'Trigger a hard GY-521 impact.',
    icon: TriangleExclamationPoint,
    tone: 'critical',
  },
  {
    key: 'sos',
    label: 'Simulate SOS',
    description: 'Send a manual panic signal.',
    icon: BellRing,
    tone: 'warning',
  },
  {
    key: 'wander',
    label: 'Simulate Wander',
    description: 'Drift outside the safe zone.',
    icon: Route,
    tone: 'info',
  },
  {
    key: 'reset',
    label: 'Reset Scenario',
    description: 'Return to a calm, safe state.',
    icon: RotateCcw,
    tone: 'neutral',
  },
];

export function SimulationDrawer() {
  const { theme, settings, device, triggerFall, triggerSos, triggerWander, resetSimulation } =
    useApp();
  const { colors } = theme;
  const [open, setOpen] = useState(false);

  if (settings.mode !== 'simulation') {
    return null;
  }

  const toneMap = {
    critical: { bg: colors.criticalSoft, fg: colors.critical },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    info: { bg: colors.infoSoft, fg: colors.info },
    neutral: { bg: colors.surfaceMuted, fg: colors.textMuted },
  } as const;

  const handleAction = (key: ActionTile['key']) => {
    switch (key) {
      case 'fall':
        triggerFall();
        break;
      case 'sos':
        triggerSos();
        break;
      case 'wander':
        triggerWander();
        break;
      case 'reset':
        resetSimulation();
        break;
      default:
        break;
    }
  };

  return (
    <Card padded={false} style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Simulation controls"
        onPress={() => setOpen((current) => !current)}
        style={({ pressed }) => [
          styles.header,
          pressed && { opacity: 0.75 },
        ]}
      >
        <View
          style={[styles.headerIcon, { backgroundColor: colors.primarySoft }]}
        >
          <Sparkles size={18} color={colors.primaryText} strokeWidth={2.2} />
        </View>
        <View style={styles.headerText}>
          <Text style={[typography.subheading, { color: colors.text }]}>
            Simulation controls
          </Text>
          <Text
            style={[
              typography.caption,
              { color: colors.textMuted, marginTop: 2 },
            ]}
          >
            Temporary demo mode · band online · {device.telemetry.rssi} dBm
          </Text>
        </View>
        {open ? (
          <ChevronUp size={18} color={colors.textMuted} />
        ) : (
          <ChevronDown size={18} color={colors.textMuted} />
        )}
      </Pressable>

      {open ? (
        <View style={[styles.body, { borderTopColor: colors.border }]}>
          <View style={styles.grid}>
            {ACTIONS.map((action) => {
              const Icon = action.icon;
              const tone = toneMap[action.tone];
              return (
                <Pressable
                  key={action.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${action.label}. ${action.description}`}
                  onPress={() => handleAction(action.key)}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                    pressed && { opacity: 0.72, transform: [{ scale: 0.985 }] },
                  ]}
                >
                  <View
                    style={[styles.tileIcon, { backgroundColor: tone.bg }]}
                  >
                    <Icon size={17} color={tone.fg} strokeWidth={2.2} />
                  </View>
                  <Text style={[typography.label, { color: colors.text }]}>
                    {action.label}
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textMuted, lineHeight: 15 },
                    ]}
                    numberOfLines={2}
                  >
                    {action.description}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            style={[
              typography.caption,
              { color: colors.textSubtle, lineHeight: 16 },
            ]}
          >
            Fall and SOS open the full-screen emergency overlay. Wander keeps the
            band out of range so the 5-second tether alarm fires. No real calls or
            messages are sent in simulation mode.
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  body: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    width: '48.6%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs + 1,
    minHeight: 118,
  },
  tileIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
});
