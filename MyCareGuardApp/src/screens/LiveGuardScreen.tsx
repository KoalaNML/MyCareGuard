import {
  BellRing,
  Bluetooth,
  CircleCheck,
  Navigation,
  Radio,
  RefreshCw,
  TriangleExclamationPoint,
  Zap,
} from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BatteryBadge } from '../components/BatteryBadge';
import { MotionVitalsCard } from '../components/MotionVitalsCard';
import { ProximityRadar } from '../components/ProximityRadar';
import { SimulationDrawer } from '../components/SimulationDrawer';
import { StatusPill } from '../components/StatusPill';
import { WearerSwitcher } from '../components/WearerSwitcher';
import { AppButton, Card, Chip, Row, SectionHeader } from '../components/ui';
import { getTetherOption } from '../constants';
import { useApp } from '../context/AppContext';
import { radius, spacing, tabularNums, typography } from '../theme';
import { PROXIMITY_ZONE_LABEL } from '../utils/beacon';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 18) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

export function LiveGuardScreen() {
  const {
    theme,
    wearer,
    settings,
    device,
    tetherThreshold,
    tetherGraceRemaining,
    buzzBand,
    locateWearer,
    reconnectBand,
  } = useApp();
  const { colors } = theme;
  const telemetry = device.telemetry;
  const tether = getTetherOption(settings.tetherSensitivity);
  const isSimulation = settings.mode === 'simulation';

  const modeChip = isSimulation
    ? { label: 'Simulation', tone: 'primary' as const }
    : telemetry.connected
      ? { label: 'Live BLE', tone: 'safe' as const }
      : telemetry.scanning
        ? { label: 'Scanning', tone: 'warning' as const }
        : { label: 'BLE offline', tone: 'critical' as const };

  const zoneTone =
    telemetry.proximityZone === 'immediate' ||
    telemetry.proximityZone === 'near'
      ? ('safe' as const)
      : telemetry.proximityZone === 'far'
        ? ('warning' as const)
        : ('critical' as const);

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Row style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Text style={[typography.micro, { color: colors.textSubtle }]}>
              LIVE GUARD
            </Text>
            <Text
              style={[
                typography.title,
                { color: colors.text, marginTop: 3 },
              ]}
              numberOfLines={1}
            >
              {greeting()}, {wearer.shortName}
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginTop: 3 },
              ]}
            >
              {wearer.relation} · {wearer.years} · {wearer.bandSerial}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <BatteryBadge
              level={telemetry.battery}
              charging={telemetry.charging}
            />
            <StatusPill
              linkState={telemetry.linkState}
              scanning={telemetry.scanning}
            />
          </View>
        </Row>

        <Row style={styles.contextRow}>
          <WearerSwitcher />
          <Chip label={modeChip.label} tone={modeChip.tone} dot size="sm" />
          <Chip
            label={`${tether.label} zone`}
            tone="neutral"
            size="sm"
            icon={Radio}
          />
          <Chip
            label={PROXIMITY_ZONE_LABEL[telemetry.proximityZone]}
            tone={zoneTone}
            size="sm"
            dot
          />
        </Row>

        <Card style={styles.radarCard}>
          <SectionHeader
            title="Proximity radar"
            subtitle="Live RSSI from the band's BLE advertisement"
            right={
              <Chip
                label={`${tether.rangeLabel} safe zone`}
                tone="primary"
                size="sm"
              />
            }
          />

          <ProximityRadar
            rssi={telemetry.rssi}
            distanceMeters={telemetry.distanceMeters}
            threshold={tetherThreshold}
            linkState={telemetry.linkState}
            history={telemetry.signalHistory}
          />

          {tetherGraceRemaining !== null && tetherGraceRemaining > 0 ? (
            <View
              style={[
                styles.graceStrip,
                {
                  backgroundColor: colors.criticalSoft,
                  borderColor: colors.criticalBorder,
                },
              ]}
            >
              <TriangleExclamationPoint
                size={16}
                color={colors.critical}
                strokeWidth={2.3}
              />
              <Text
                style={[
                  typography.caption,
                  { color: colors.critical, flex: 1, lineHeight: 17 },
                ]}
              >
                Outside the safe zone. Emergency tether alarm in{' '}
                {tetherGraceRemaining}s.
              </Text>
            </View>
          ) : null}
        </Card>

        <Row style={styles.actions}>
          <AppButton
            label="Ring & Vibrate"
            icon={BellRing}
            variant="primary"
            onPress={() => {
              void buzzBand();
            }}
            style={styles.actionButton}
            accessibilityHint="Sends BUZZ to the band over BLE"
          />
          <AppButton
            label="Locate on Find My"
            icon={Navigation}
            variant="secondary"
            onPress={locateWearer}
            style={styles.actionButton}
            accessibilityHint="Opens the Find My map and requests a fresh ping"
          />
        </Row>

        <MotionVitalsCard
          activity={telemetry.activity}
          inactivitySeconds={telemetry.inactivitySeconds}
          steps={telemetry.steps}
          motionG={telemetry.motionG}
          isBuzzing={telemetry.isBuzzing}
        />

        {isSimulation ? (
          <SimulationDrawer />
        ) : (
          <Card
            tone={
              telemetry.connected
                ? 'success'
                : telemetry.scanning
                  ? 'warning'
                  : 'critical'
            }
          >
            <SectionHeader
              title="Live BLE link"
              subtitle={`${telemetry.deviceName} · ${telemetry.firmware}`}
              right={
                <StatusPill
                  linkState={telemetry.linkState}
                  scanning={telemetry.scanning}
                />
              }
            />

            <View style={styles.liveStats}>
              <View style={styles.liveStat}>
                <Text style={[typography.micro, { color: colors.textSubtle }]}>
                  SIGNAL
                </Text>
                <Text
                  style={[
                    typography.numericMedium,
                    tabularNums,
                    { color: colors.text },
                  ]}
                >
                  {telemetry.connected ? `${telemetry.rssi} dBm` : '—'}
                </Text>
              </View>
              <View
                style={[
                  styles.liveDivider,
                  { backgroundColor: colors.border },
                ]}
              />
              <View style={styles.liveStat}>
                <Text style={[typography.micro, { color: colors.textSubtle }]}>
                  RECONNECTS
                </Text>
                <Text
                  style={[
                    typography.numericMedium,
                    tabularNums,
                    { color: colors.text },
                  ]}
                >
                  {telemetry.connected ? 'Auto' : '5 s'}
                </Text>
              </View>
              <View
                style={[
                  styles.liveDivider,
                  { backgroundColor: colors.border },
                ]}
              />
              <View style={styles.liveStat}>
                <Text style={[typography.micro, { color: colors.textSubtle }]}>
                  TELEMETRY
                </Text>
                <Text
                  style={[
                    typography.numericMedium,
                    tabularNums,
                    { color: colors.text },
                  ]}
                >
                  FFE1
                </Text>
              </View>
            </View>

            {telemetry.error ? (
              <Row style={styles.errorRow}>
                <TriangleExclamationPoint
                  size={15}
                  color={colors.critical}
                  strokeWidth={2.2}
                />
                <Text
                  style={[
                    typography.caption,
                    { color: colors.critical, flex: 1, lineHeight: 17 },
                  ]}
                >
                  {telemetry.error}
                </Text>
              </Row>
            ) : (
              <Row style={styles.errorRow}>
                <CircleCheck
                  size={15}
                  color={colors.safe}
                  strokeWidth={2.2}
                />
                <Text
                  style={[
                    typography.caption,
                    { color: colors.textMuted, flex: 1, lineHeight: 17 },
                  ]}
                >
                  RSSI sampled every second. Fall, SOS and activity arrive as
                  JSON notifications on FFE1.
                </Text>
              </Row>
            )}

            <Row style={styles.liveActions}>
              <AppButton
                label="Reconnect band"
                icon={RefreshCw}
                variant="secondary"
                onPress={() => {
                  void reconnectBand();
                }}
                style={styles.actionButton}
              />
              <AppButton
                label="Test buzz"
                icon={Zap}
                variant="primary"
                onPress={() => {
                  void buzzBand();
                }}
                style={styles.actionButton}
              />
            </Row>

            {!telemetry.bleAvailable ? (
              <View
                style={[
                  styles.devBuildNote,
                  {
                    backgroundColor: colors.warningSoft,
                    borderColor: colors.warningBorder,
                  },
                ]}
              >
                <Bluetooth size={15} color={colors.warning} strokeWidth={2.2} />
                <Text
                  style={[
                    typography.caption,
                    { color: colors.warning, flex: 1, lineHeight: 17 },
                  ]}
                >
                  Live BLE needs a development build on a physical iPhone. Expo Go
                  cannot load react-native-ble-plx — switch back to Simulation to
                  keep exploring.
                </Text>
              </View>
            ) : null}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  headerRow: {
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  contextRow: {
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'center',
  },
  radarCard: {
    paddingTop: spacing.lg,
  },
  graceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
  },
  liveStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  liveStat: {
    flex: 1,
    gap: 2,
  },
  liveDivider: {
    width: StyleSheet.hairlineWidth,
    height: 34,
    marginHorizontal: spacing.sm,
  },
  errorRow: {
    gap: spacing.sm,
    alignItems: 'flex-start',
    marginTop: spacing.md,
  },
  liveActions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  devBuildNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
});
