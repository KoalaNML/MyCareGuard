import {
  Clock,
  Navigation,
  Radio,
  RefreshCw,
  Route,
  Server,
  SignalHigh,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { useApp } from '../context/AppContext';
import { useNow } from '../hooks/useNow';
import { radius, spacing, tabularNums, typography } from '../theme';
import type { LocationReport } from '../types';
import {
  formatConfidence,
  formatCoordinatePair,
  formatRelativeTime,
} from '../utils/format';
import { trailDistanceMeters } from '../utils/geo';
import { Card, Chip, Row, SegmentedControl, AppButton } from './ui';

type LocationMode = 'latest' | 'trail';

export function LocationSheet() {
  const { theme, wearer, finder, showToast } = useApp();
  const { colors } = theme;
  const now = useNow(10_000);
  const { height: windowHeight } = useWindowDimensions();
  const [mode, setMode] = useState<LocationMode>('latest');

  const state = finder.state;
  const latest: LocationReport | null = state.latest;

  const sourceMeta: {
    label: string;
    tone: 'safe' | 'warning' | 'neutral';
    icon: LucideIcon;
  } =
    state.source === 'live'
      ? { label: 'Live Haystack', tone: 'safe', icon: Server }
      : state.source === 'mock'
        ? { label: 'Demo Relay', tone: 'warning', icon: Radio }
        : { label: 'Idle', tone: 'neutral', icon: Radio };

  const trailStats = useMemo(() => {
    const distance = trailDistanceMeters(state.breadcrumb);
    const oldest = state.breadcrumb[0] ?? null;
    return {
      distanceKm: distance / 1000,
      count: state.breadcrumb.length,
      oldest,
    };
  }, [state.breadcrumb]);

  const relative = latest
    ? formatRelativeTime(latest.timestamp, now)
    : 'waiting for a beacon';

  const confidenceLabel = latest ? formatConfidence(latest.confidence) : '—';

  const handleRefresh = async () => {
    const result = await finder.refresh();
    if (!result) {
      showToast('Could not refresh location reports.', 'warning');
      return;
    }
    if (result.source === 'live') {
      showToast(
        `Live beacon refreshed · ${result.reports.length} reports.`,
        'success',
      );
    } else {
      showToast(
        'Haystack unreachable. Showing the Penang demo trail instead.',
        'warning',
      );
    }
  };

  const handleNavigate = async () => {
    if (!latest) {
      return;
    }
    const label = encodeURIComponent(`${wearer.name} · MyCareGuard`);
    const url =
      Platform.OS === 'ios'
        ? `maps://?daddr=${latest.lat},${latest.lng}&q=${label}`
        : Platform.OS === 'android'
          ? `geo:${latest.lat},${latest.lng}?q=${latest.lat},${latest.lng}(${label})`
          : `https://www.google.com/maps/search/?api=1&query=${latest.lat},${latest.lng}`;

    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
        return;
      }
      await Linking.openURL(
        `https://www.google.com/maps/search/?api=1&query=${latest.lat},${latest.lng}`,
      );
    } catch {
      showToast('Could not open a maps app on this device.', 'critical');
    }
  };

  const metrics: { label: string; value: string; icon: LucideIcon }[] = [
    { label: 'Accuracy', value: confidenceLabel, icon: SignalHigh },
    {
      label: 'Source',
      value: state.source === 'live' ? 'Haystack' : state.source === 'mock' ? 'Demo' : 'Idle',
      icon: sourceMeta.icon,
    },
    {
      label: 'Latency',
      value: state.latencyMs === null ? '—' : `${state.latencyMs} ms`,
      icon: Clock,
    },
    {
      label: 'Reports',
      value: String(state.reports.length),
      icon: Route,
    },
  ];

  return (
    <Card style={styles.card} padded={false}>
      <View style={styles.handleWrap}>
        <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
      </View>

      <ScrollView
        style={{ maxHeight: Math.min(windowHeight * 0.58, 470) }}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Row style={styles.headerRow}>
          <View style={styles.titleGroup}>
            <Text style={[typography.micro, { color: colors.textSubtle }]}>
              {mode === 'latest' ? 'LATEST BEACON' : '24-HOUR TRAIL'}
            </Text>
            <Text
              style={[typography.caption, { color: colors.textMuted, marginTop: 2 }]}
            >
              {relative} · {wearer.shortName}
            </Text>
          </View>
          <Chip label={sourceMeta.label} tone={sourceMeta.tone} dot size="sm" />
        </Row>

        <Text
          style={[typography.heading, { color: colors.text, lineHeight: 24 }]}
          numberOfLines={2}
        >
          {latest?.address ?? 'Waiting for the first encrypted Find My report…'}
        </Text>

        <Text
          style={[
            typography.caption,
            tabularNums,
            { color: colors.textMuted, marginTop: 4 },
          ]}
        >
          {latest
            ? formatCoordinatePair(latest.lat, latest.lng)
            : '—'}
        </Text>

        <View style={styles.metricsRow}>
          {metrics.map((metric, index) => {
            const Icon = metric.icon;
            return (
              <View
                key={metric.label}
                style={[
                  styles.metric,
                  index > 0 && {
                    borderLeftWidth: StyleSheet.hairlineWidth,
                    borderLeftColor: colors.border,
                    paddingLeft: spacing.sm,
                  },
                ]}
              >
                <Row style={styles.metricLabelRow}>
                  <Icon size={11} color={colors.textSubtle} strokeWidth={2.3} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textSubtle, fontSize: 10.5 },
                    ]}
                    numberOfLines={1}
                  >
                    {metric.label}
                  </Text>
                </Row>
                <Text
                  style={[
                    typography.label,
                    tabularNums,
                    { color: colors.text, marginTop: 3 },
                  ]}
                  numberOfLines={1}
                >
                  {metric.value}
                </Text>
              </View>
            );
          })}
        </View>

        <SegmentedControl<LocationMode>
          options={[
            { value: 'latest', label: 'Latest Beacon' },
            { value: 'trail', label: '24h Trail' },
          ]}
          value={mode}
          onChange={(next) => setMode(next)}
          size="sm"
          style={styles.segment}
        />

        {mode === 'trail' ? (
          <View
            style={[
              styles.trailSummary,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Route size={15} color={colors.primaryText} strokeWidth={2.2} />
            <Text
              style={[typography.caption, { color: colors.textSecondary, flex: 1 }]}
            >
              {trailStats.count > 1
                ? `${trailStats.distanceKm.toFixed(2)} km across ${trailStats.count} checkpoints`
                : 'Collecting trail points from the Find My mesh.'}
            </Text>
            {trailStats.oldest ? (
              <Text style={[typography.caption, { color: colors.textSubtle }]}>
                since {formatRelativeTime(trailStats.oldest.timestamp, now)}
              </Text>
            ) : null}
          </View>
        ) : null}

        {state.source === 'mock' && state.error ? (
          <View
            style={[
              styles.notice,
              { backgroundColor: colors.warningSoft, borderColor: colors.warningBorder },
            ]}
          >
            <Radio size={13} color={colors.warning} strokeWidth={2.2} />
            <Text
              style={[
                typography.caption,
                { color: colors.warning, flex: 1, lineHeight: 16 },
              ]}
              numberOfLines={2}
            >
              Haystack offline ({state.error}) — showing the Gelugor demo trail.
            </Text>
          </View>
        ) : null}

        <Row style={styles.actions}>
          <AppButton
            label="Refresh Ping"
            icon={RefreshCw}
            variant="secondary"
            onPress={handleRefresh}
            loading={state.refreshing}
            style={styles.actionButton}
            accessibilityHint="Fetches the newest Find My location reports"
          />
          <AppButton
            label="Navigate"
            icon={Navigation}
            variant="primary"
            onPress={handleNavigate}
            disabled={!latest}
            style={styles.actionButton}
            accessibilityHint="Opens turn-by-turn directions to the latest beacon"
          />
        </Row>
      </ScrollView>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xxl,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: spacing.sm,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  body: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  headerRow: {
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titleGroup: {
    flex: 1,
  },
  metricsRow: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  metric: {
    flex: 1,
    paddingHorizontal: spacing.xs,
  },
  metricLabelRow: {
    gap: 3,
  },
  segment: {
    marginTop: spacing.xs,
  },
  trailSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  actionButton: {
    flex: 1,
  },
});
