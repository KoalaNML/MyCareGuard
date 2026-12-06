import { Radio, Server } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LocationSheet } from '../components/LocationSheet';
import { MapCanvas } from '../components/MapCanvas';
import { Chip } from '../components/ui';
import { useApp } from '../context/AppContext';
import { useNow } from '../hooks/useNow';
import { spacing, typography } from '../theme';
import { formatRelativeTime } from '../utils/format';

export function FindMyMapScreen() {
  const { theme, wearer, finder } = useApp();
  const { colors } = theme;
  const now = useNow(10_000);
  const state = finder.state;

  const sourceMeta =
    state.source === 'live'
      ? { label: 'Live Haystack', tone: 'safe' as const, icon: Server }
      : state.source === 'mock'
        ? { label: 'Demo Relay', tone: 'warning' as const, icon: Radio }
        : { label: 'Locating', tone: 'neutral' as const, icon: Radio };

  const lastFix = state.latest
    ? formatRelativeTime(state.latest.timestamp, now)
    : 'waiting for a ping';

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[typography.micro, { color: colors.textSubtle }]}>
            FIND MY MAP
          </Text>
          <Text
            style={[typography.title, { color: colors.text, marginTop: 3 }]}
            numberOfLines={1}
          >
            {wearer.shortName}&apos;s last known spot
          </Text>
          <Text
            style={[
              typography.caption,
              { color: colors.textMuted, marginTop: 3 },
            ]}
          >
            Apple Find My mesh · {lastFix}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <Chip
            label={sourceMeta.label}
            tone={sourceMeta.tone}
            icon={sourceMeta.icon}
            dot
            size="sm"
          />
          <Chip
            label={`Safe zone ${wearer.geofenceRadius} m`}
            tone="neutral"
            size="sm"
          />
        </View>
      </View>

      <View style={styles.mapWrap}>
        <MapCanvas
          latest={state.latest}
          breadcrumb={state.breadcrumb}
          geofenceCenter={wearer.baseLocation}
          geofenceRadius={wearer.geofenceRadius}
          style={styles.map}
        />

        <View pointerEvents="box-none" style={styles.sheetWrap}>
          <LocationSheet />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    alignItems: 'flex-end',
    gap: 5,
  },
  mapWrap: {
    flex: 1,
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  sheetWrap: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
  },
});
