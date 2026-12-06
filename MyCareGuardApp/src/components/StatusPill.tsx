import {
  Bluetooth,
  Radio,
  WifiOff,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useApp } from '../context/AppContext';
import { linkLabel } from '../utils/format';
import type { LinkState } from '../types';
import { radius, spacing, typography } from '../theme';

interface StatusPillProps {
  linkState: LinkState;
  scanning?: boolean;
}

export function StatusPill({ linkState, scanning = false }: StatusPillProps) {
  const { theme } = useApp();
  const { colors } = theme;

  let tone = { bg: colors.safeSoft, fg: colors.safe, border: colors.safeBorder };
  let Icon: LucideIcon = Bluetooth;

  if (scanning || linkState === 'connecting') {
    tone = {
      bg: colors.warningSoft,
      fg: colors.warning,
      border: colors.warningBorder,
    };
    Icon = Radio;
  } else if (linkState === 'weak') {
    tone = {
      bg: colors.warningSoft,
      fg: colors.warning,
      border: colors.warningBorder,
    };
    Icon = Radio;
  } else if (linkState === 'out') {
    tone = {
      bg: colors.criticalSoft,
      fg: colors.critical,
      border: colors.criticalBorder,
    };
    Icon = WifiOff;
  }

  return (
    <View
      accessibilityLabel={`Bluetooth status: ${linkLabel(linkState)}`}
      style={[
        styles.pill,
        { backgroundColor: tone.bg, borderColor: tone.border },
      ]}
    >
      <View style={styles.dotWrap}>
        <View style={[styles.dot, { backgroundColor: tone.fg }]} />
        {linkState === 'tethered' && !scanning ? (
          <View
            style={[
              styles.dotHalo,
              { borderColor: tone.fg, opacity: 0.35 },
            ]}
          />
        ) : null}
      </View>
      <Icon size={13} color={tone.fg} strokeWidth={2.3} />
      <Text style={[typography.caption, styles.text, { color: tone.fg }]}>
        {scanning ? 'Searching…' : linkLabel(linkState)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
  },
  dotWrap: {
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotHalo: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  text: {
    fontWeight: '700',
  },
});
