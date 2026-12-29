import {
  Bluetooth,
  Check,
  CircleCheck,
  Monitor,
  Moon,
  PhoneCall,
  Radio,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Sun,
  TriangleExclamationPoint,
  Watch,
  Zap,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusPill } from '../components/StatusPill';
import {
  AppButton,
  Card,
  Chip,
  Divider,
  Row,
  SectionHeader,
  SegmentedControl,
  SettingRow,
  TextField,
} from '../components/ui';
import {
  APP_VERSION,
  DEFAULT_SETTINGS,
  FALL_SENSITIVITY_OPTIONS,
  TETHER_OPTIONS,
} from '../constants';
import { useApp } from '../context/AppContext';
import { useNow } from '../hooks/useNow';
import { HaystackService } from '../services/HaystackService';
import { radius, spacing, tabularNums, typography } from '../theme';
import type { ThemeMode } from '../theme';
import type {
  AppMode,
  ConnectionTestResult,
  FallSensitivity,
  TetherSensitivity,
} from '../types';
import {
  decodeAdvertisementKey,
  derivedBleAddress,
  hashedAdvertisementKey,
  PROXIMITY_ZONE_LABEL,
} from '../utils/beacon';
import {
  formatRelativeTime,
  isValidPhoneNumber,
} from '../utils/format';

export function SettingsScreen() {
  const {
    theme,
    settings,
    updateSettings,
    resetAllSettings,
    wearer,
    wearers,
    selectWearer,
    device,
    finder,
    toast,
    showToast,
    reconnectBand,
  } = useApp();
  const { colors } = theme;
  const now = useNow(20_000);
  const telemetry = device.telemetry;

  const [endpoint, setEndpoint] = useState(settings.haystackEndpoint);
  const [accessoryId, setAccessoryId] = useState(settings.haystackAccessoryId);
  const [apiKey, setApiKey] = useState(settings.haystackApiKey);
  const [advertisementKey, setAdvertisementKey] = useState(
    settings.haystackAdvertisementKey,
  );
  const [privateKey, setPrivateKey] = useState(settings.haystackPrivateKey);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  const [contactName, setContactName] = useState(settings.emergencyContactName);
  const [contactPhone, setContactPhone] = useState(
    settings.emergencyContactPhone,
  );
  const [contactTouched, setContactTouched] = useState(false);

  const endpointError = useMemo(() => {
    const value = endpoint.trim();
    if (!value) {
      return 'Endpoint is required.';
    }
    if (!/^https?:\/\/[^\s]+$/i.test(value)) {
      return 'Use a full http:// or https:// URL.';
    }
    return null;
  }, [endpoint]);

  const phoneError = useMemo(() => {
    if (contactPhone.trim().length === 0) {
      return 'Phone number is required.';
    }
    if (!isValidPhoneNumber(contactPhone)) {
      return 'Enter at least 7 digits, including the country code.';
    }
    return null;
  }, [contactPhone]);

  const nameError =
    contactName.trim().length === 0 ? 'Contact name is required.' : null;

  const advertisementKeyError = useMemo(() => {
    const value = advertisementKey.trim();
    if (!value) {
      return 'Advertisement key is required for live beacon tracking.';
    }
    return decodeAdvertisementKey(value)
      ? null
      : 'Enter the 28-byte Base64 key printed by generate_keys.py.';
  }, [advertisementKey]);

  const privateKeyError = useMemo(() => {
    const value = privateKey.trim();
    if (!value) {
      return 'Private key is required to decrypt Find My reports.';
    }
    return decodeAdvertisementKey(value)
      ? null
      : 'Enter the 28-byte Base64 private key.';
  }, [privateKey]);

  const beaconInfo = useMemo(() => {
    const bytes = decodeAdvertisementKey(advertisementKey);
    if (!bytes) {
      return null;
    }
    return {
      address: derivedBleAddress(bytes).toUpperCase(),
      ids: hashedAdvertisementKey(bytes),
    };
  }, [advertisementKey]);

  const connectionDirty =
    endpoint !== settings.haystackEndpoint ||
    accessoryId !== settings.haystackAccessoryId ||
    apiKey !== settings.haystackApiKey ||
    advertisementKey !== settings.haystackAdvertisementKey ||
    privateKey !== settings.haystackPrivateKey;

  const contactDirty =
    contactName !== settings.emergencyContactName ||
    contactPhone !== settings.emergencyContactPhone;

  const handleModeChange = (mode: AppMode) => {
    if (mode === settings.mode) {
      return;
    }
    updateSettings({ mode });
    showToast(
      mode === 'simulation'
        ? 'Simulation mode enabled — the demo band is live again.'
        : 'Live BLE enabled — scanning for the configured beacon.',
      mode === 'simulation' ? 'info' : 'warning',
    );
  };

  const handleTestConnection = async () => {
    if (endpointError) {
      showToast(endpointError, 'critical');
      return;
    }

    setTesting(true);
    setTestResult(null);

    const tester = new HaystackService();
    tester.configure({
      endpoint: endpoint.trim(),
      accessoryId: accessoryId.trim(),
      apiKey,
      advertisementKey: advertisementKey.trim(),
      privateKey: privateKey.trim(),
      wearerId: settings.wearerId,
    });

    try {
      const result = await tester.testConnection();
      setTestResult(result);
      showToast(
        result.ok
          ? `Haystack connected · ${result.reportCount} reports · ${result.latencyMs} ms.`
          : `Haystack unreachable: ${result.message}`,
        result.ok ? 'success' : 'critical',
      );
    } catch {
      setTestResult({
        ok: false,
        latencyMs: 0,
        reportCount: 0,
        source: 'mock',
        message: 'The connection test crashed unexpectedly.',
      });
      showToast('Could not run the connection test.', 'critical');
    } finally {
      setTesting(false);
    }
  };

  const handleSaveConnection = () => {
    if (endpointError || advertisementKeyError || privateKeyError) {
      showToast(
        endpointError ?? advertisementKeyError ?? privateKeyError ?? 'Check the bridge details.',
        'critical',
      );
      return;
    }
    updateSettings({
      haystackEndpoint: endpoint.trim(),
      haystackAccessoryId: accessoryId.trim(),
      haystackApiKey: apiKey,
      haystackAdvertisementKey: advertisementKey.trim(),
      haystackPrivateKey: privateKey.trim(),
    });
    setTestResult(null);
    showToast('Find My bridge saved. Refreshing the trail…', 'success');
  };

  const handleSaveContact = () => {
    setContactTouched(true);
    if (nameError || phoneError) {
      showToast(nameError ?? phoneError ?? 'Check the contact details.', 'critical');
      return;
    }
    updateSettings({
      emergencyContactName: contactName.trim(),
      emergencyContactPhone: contactPhone.trim(),
    });
    showToast('Emergency contact updated.', 'success');
  };

  const handleReset = () => {
    Alert.alert(
      'Reset demo settings?',
      'This restores the default wearer, simulation mode, sensitivity thresholds, Haystack endpoint and emergency contact.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset everything',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await resetAllSettings();
              setEndpoint(DEFAULT_SETTINGS.haystackEndpoint);
              setAccessoryId(DEFAULT_SETTINGS.haystackAccessoryId);
              setApiKey(DEFAULT_SETTINGS.haystackApiKey);
              setAdvertisementKey(DEFAULT_SETTINGS.haystackAdvertisementKey);
              setPrivateKey(DEFAULT_SETTINGS.haystackPrivateKey);
              setTestResult(null);
              setContactName(DEFAULT_SETTINGS.emergencyContactName);
              setContactPhone(DEFAULT_SETTINGS.emergencyContactPhone);
              setContactTouched(false);
            })();
          },
        },
      ],
    );
  };

  const haystackSource =
    finder.state.source === 'live'
      ? { label: 'Online', tone: 'safe' as const, icon: Server }
      : finder.state.source === 'mock'
        ? { label: 'Fallback', tone: 'warning' as const, icon: Radio }
        : { label: 'Idle', tone: 'neutral' as const, icon: Radio };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
      >
        <Row style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Text style={[typography.micro, { color: colors.textSubtle }]}>
              DEVICES & SETTINGS
            </Text>
            <Text
              style={[typography.title, { color: colors.text, marginTop: 3 }]}
            >
              Care setup
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginTop: 3 },
              ]}
            >
              {wearer.name} ·{' '}
              {settings.mode === 'simulation' ? 'Simulation band' : 'Live BLE band'}
            </Text>
          </View>
          <Chip
            label={settings.mode === 'simulation' ? 'Demo' : 'Live'}
            tone={settings.mode === 'simulation' ? 'primary' : 'safe'}
            dot
            size="sm"
          />
        </Row>

        <Card>
          <SectionHeader
            title="Connection mode"
            subtitle="Start with the temporary demo band, then switch to real hardware."
            right={
              <Chip
                label={settings.mode === 'simulation' ? 'Simulation' : 'Live'}
                tone={settings.mode === 'simulation' ? 'primary' : 'safe'}
                size="sm"
              />
            }
          />

          <SegmentedControl<AppMode>
            options={[
              { value: 'simulation', label: 'Simulation', icon: Watch },
              { value: 'live', label: 'Live BLE', icon: Bluetooth },
            ]}
            value={settings.mode}
            onChange={handleModeChange}
          />

          {settings.mode === 'simulation' ? (
            <View
              style={[
                styles.notePanel,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <Zap size={15} color={colors.primaryText} strokeWidth={2.2} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.textMuted, flex: 1, lineHeight: 17 },
                ]}
              >
                A realistic GY-521 and RSSI model runs entirely on this iPhone.
                Fall, SOS and wander triggers stay in the Live Guard drawer.
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.notePanel,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.liveStatusRow}>
                <StatusPill
                  linkState={telemetry.linkState}
                  scanning={telemetry.scanning}
                />
                <Chip
                  label={telemetry.connected ? 'Connected' : 'Not connected'}
                  tone={telemetry.connected ? 'safe' : 'warning'}
                  size="sm"
                />
              </View>
              <Text
                style={[
                  typography.caption,
                  { color: colors.textMuted, lineHeight: 17 },
                ]}
              >
                {telemetry.error ??
                  `${telemetry.deviceName} · ${telemetry.firmware} · ${telemetry.rssi} dBm`}
              </Text>
              <AppButton
                label="Reconnect band"
                icon={RefreshCw}
                variant="secondary"
                size="md"
                onPress={() => {
                  void reconnectBand();
                }}
              />
            </View>
          )}

          {!telemetry.bleAvailable && settings.mode === 'live' ? (
            <View
              style={[
                styles.warningPanel,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}
            >
              <TriangleExclamationPoint
                size={15}
                color={colors.warning}
                strokeWidth={2.2}
              />
              <Text
                style={[
                  typography.caption,
                  { color: colors.warning, flex: 1, lineHeight: 17 },
                ]}
              >
                BLE native module unavailable in Expo Go. Use a development build
                on a physical iPhone for Live mode, or switch back to Simulation.
              </Text>
            </View>
          ) : null}
        </Card>

        <Card>
          <SectionHeader
            title="Wearer profiles"
            subtitle="Switch the active profile, safe zone and simulated band."
          />
          <View style={styles.stack}>
            {wearers.map((item) => {
              const selected = item.id === settings.wearerId;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.name}, ${item.relation}`}
                  onPress={() => selectWearer(item.id)}
                  style={({ pressed }) => [
                    styles.wearerRow,
                    {
                      backgroundColor: selected
                        ? colors.primarySoft
                        : colors.surfaceMuted,
                      borderColor: selected
                        ? colors.primaryBorder
                        : colors.border,
                    },
                    pressed && { opacity: 0.78 },
                  ]}
                >
                  <View
                    style={[styles.avatar, { backgroundColor: item.accent }]}
                  >
                    <Text style={styles.avatarText}>{item.initials}</Text>
                  </View>
                  <View style={styles.wearerText}>
                    <Text style={[typography.bodyStrong, { color: colors.text }]}>
                      {item.name}
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.textMuted, marginTop: 2 },
                      ]}
                    >
                      {item.relation} · {item.years} · {item.bandSerial}
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.textSubtle, marginTop: 2 },
                      ]}
                    >
                      Safe zone {item.geofenceRadius} m · {item.firmware}
                    </Text>
                  </View>
                  {selected ? (
                    <View
                      style={[
                        styles.check,
                        { backgroundColor: colors.primary },
                      ]}
                    >
                      <Check size={13} color={colors.onPrimary} strokeWidth={3} />
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.radio,
                        { borderColor: colors.borderStrong },
                      ]}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card>
          <SectionHeader
            title="Tether sensitivity"
            subtitle="RSSI threshold that defines the BLE safe zone."
            right={
              <Chip
                label={`${TETHER_OPTIONS.find((option) => option.id === settings.tetherSensitivity)?.rssi ?? -78} dBm`}
                tone="primary"
                size="sm"
              />
            }
          />
          <View style={styles.stack}>
            {TETHER_OPTIONS.map((option) => (
              <SensitivityRow
                key={option.id}
                selected={settings.tetherSensitivity === option.id}
                title={option.label}
                badge={`${option.rssi} dBm`}
                trailing={option.rangeLabel}
                description={option.description}
                onPress={() => {
                  updateSettings({
                    tetherSensitivity: option.id as TetherSensitivity,
                  });
                }}
              />
            ))}
          </View>
          <Text
            style={[
              typography.caption,
              { color: colors.textSubtle, marginTop: spacing.md, lineHeight: 16 },
            ]}
          >
            Staying outside the zone for more than 5 seconds raises
            PROXIMITY TETHER BROKEN and starts the emergency takeover.
          </Text>
        </Card>

        <Card>
          <SectionHeader
            title="Fall sensitivity"
            subtitle="GY-521 impact threshold used by the fall detector."
            right={
              <Chip
                label={
                  FALL_SENSITIVITY_OPTIONS.find(
                    (option) => option.id === settings.fallSensitivity,
                  )?.label ?? 'Balanced'
                }
                tone="warning"
                size="sm"
              />
            }
          />
          <View style={styles.stack}>
            {FALL_SENSITIVITY_OPTIONS.map((option) => (
              <SensitivityRow
                key={option.id}
                selected={settings.fallSensitivity === option.id}
                title={option.label}
                badge={`≥ ${option.impactThreshold.toFixed(1)} g`}
                description={option.description}
                onPress={() => {
                  updateSettings({
                    fallSensitivity: option.id as FallSensitivity,
                  });
                }}
              />
            ))}
          </View>
        </Card>

        <Card>
          <SectionHeader
            title="Find My bridge"
            subtitle="Macless Haystack endpoint that decrypts Apple location reports."
            right={
              <Chip
                label={haystackSource.label}
                tone={haystackSource.tone}
                icon={haystackSource.icon}
                size="sm"
              />
            }
          />

          <View style={styles.form}>
            <TextField
              label="Endpoint URL"
              value={endpoint}
              onChangeText={setEndpoint}
              placeholder="http://localhost:6176/getLocationReports"
              error={endpoint.length > 0 ? endpointError : null}
              helper="Runs on your Mac or Docker host. Unreachable endpoints fall back to a realistic Penang demo trail."
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="next"
            />

            <TextField
              label="Accessory ID"
              value={accessoryId}
              onChangeText={setAccessoryId}
              placeholder="MCG-ESP32C3-01"
              helper="Sent as x-accessory-id and ?accessoryId= with every request."
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="next"
            />

            <TextField
              label="API key"
              value={apiKey}
              onChangeText={setApiKey}
              placeholder="Optional bearer token or user:password"
              helper="Stored on-device only. user:password is sent as HTTP Basic (Macless), otherwise as a Bearer token."
              secure
              autoCapitalize="none"
              autoCorrect={false}
            />

            <TextField
              label="Advertisement key"
              value={advertisementKey}
              onChangeText={setAdvertisementKey}
              placeholder="QFOROFOlVAgEoQ355b6bcjGMSASWKtRDGx8QKA=="
              error={advertisementKey.length > 0 ? advertisementKeyError : null}
              helper="28-byte Apple Offline Finding key flashed into the ESP32-C3. Live mode matches it against nearby advertisements."
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />

            <TextField
              label="Private key"
              value={privateKey}
              onChangeText={setPrivateKey}
              placeholder="PXmTCERIz2Wotz87le8g/uPOhchGMB6dt3vf1Q=="
              error={privateKey.length > 0 ? privateKeyError : null}
              helper="SECP224R1 private key from generate_keys.py. Used locally to decrypt Find My reports; never sent to the server."
              secure
              autoCapitalize="none"
              autoCorrect={false}
            />

            {beaconInfo ? (
              <View
                style={[
                  styles.resultPanel,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Bluetooth
                  size={15}
                  color={colors.primary}
                  strokeWidth={2.2}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[typography.caption, { color: colors.textMuted }]}
                  >
                    BLE address {beaconInfo.address}
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textSubtle, marginTop: 2 },
                    ]}
                  >
                    ids {beaconInfo.ids.slice(0, 16)}…
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textSubtle, marginTop: 2 },
                    ]}
                  >
                    {settings.mode === 'live'
                      ? telemetry.connected
                        ? `Beacon live · ${PROXIMITY_ZONE_LABEL[telemetry.proximityZone]} · ${Math.round(telemetry.rssi)} dBm`
                        : 'Live mode · searching for the beacon…'
                      : 'Switch to Live mode to track this beacon.'}
                  </Text>
                </View>
              </View>
            ) : null}

            {finder.state.lastFetchedAt ? (
              <Text
                style={[typography.caption, { color: colors.textSubtle }]}
              >
                Last checked {formatRelativeTime(finder.state.lastFetchedAt, now)}
                {finder.state.latencyMs !== null
                  ? ` · ${finder.state.latencyMs} ms`
                  : ''}
              </Text>
            ) : null}

            <Row style={styles.actions}>
              <AppButton
                label="Test Connection"
                icon={Server}
                variant="secondary"
                onPress={() => {
                  void handleTestConnection();
                }}
                loading={testing}
                style={styles.actionButton}
                accessibilityHint="Requests location reports from the configured Haystack endpoint"
              />
              <AppButton
                label="Save Bridge"
                icon={CircleCheck}
                variant="primary"
                onPress={handleSaveConnection}
                disabled={!connectionDirty || Boolean(endpointError) || testing}
                style={styles.actionButton}
              />
            </Row>

            {testResult ? (
              <View
                style={[
                  styles.resultPanel,
                  {
                    backgroundColor: testResult.ok
                      ? colors.safeSoft
                      : colors.criticalSoft,
                    borderColor: testResult.ok
                      ? colors.safeBorder
                      : colors.criticalBorder,
                  },
                ]}
              >
                {testResult.ok ? (
                  <CircleCheck
                    size={15}
                    color={colors.safe}
                    strokeWidth={2.2}
                  />
                ) : (
                  <TriangleExclamationPoint
                    size={15}
                    color={colors.critical}
                    strokeWidth={2.2}
                  />
                )}
                <Text
                  style={[
                    typography.caption,
                    {
                      color: testResult.ok ? colors.safe : colors.critical,
                      flex: 1,
                      lineHeight: 17,
                    },
                  ]}
                >
                  {testResult.ok
                    ? `Connected · ${testResult.reportCount} reports · ${testResult.latencyMs} ms`
                    : `${testResult.message} The app will keep using the demo trail until the endpoint responds.`}
                </Text>
              </View>
            ) : null}
          </View>
        </Card>

        <Card>
          <SectionHeader
            title="Emergency contact"
            subtitle="The call button in the emergency overlay dials this person."
          />
          <View style={styles.form}>
            <TextField
              label="Full name"
              value={contactName}
              onChangeText={(value) => {
                setContactName(value);
                setContactTouched(true);
              }}
              placeholder="Nurul Hassan"
              error={contactTouched ? nameError : null}
              autoCapitalize="words"
              returnKeyType="next"
            />

            <TextField
              label="Phone number"
              value={contactPhone}
              onChangeText={(value) => {
                setContactPhone(value);
                setContactTouched(true);
              }}
              placeholder="+60 12-458 7719"
              error={contactTouched ? phoneError : null}
              helper="Include the country code so tel: links work while travelling."
              keyboardType="phone-pad"
              returnKeyType="done"
            />

            <AppButton
              label="Save emergency contact"
              icon={PhoneCall}
              variant="primary"
              onPress={handleSaveContact}
              disabled={!contactDirty || Boolean(nameError) || Boolean(phoneError)}
            />
          </View>
        </Card>

        <Card>
          <SectionHeader
            title="Appearance"
            subtitle="Match the system or lock the interface to a scheme."
          />
          <SegmentedControl<ThemeMode>
            options={[
              { value: 'system', label: 'System', icon: Monitor },
              { value: 'light', label: 'Light', icon: Sun },
              { value: 'dark', label: 'Dark', icon: Moon },
            ]}
            value={settings.themeMode}
            onChange={(value) => {
              updateSettings({ themeMode: value });
            }}
          />
        </Card>

        <Card>
          <SectionHeader title="About this build" subtitle="Hardware, firmware and demo data." />
          <SettingRow
            title="Band"
            description={wearer.bandName}
            value={wearer.bandSerial}
            icon={Bluetooth}
            iconTone="primary"
          />
          <Divider />
          <SettingRow
            title="Firmware"
            description="Bluedroid GATT server (ESP-IDF v6.1.1) on the ESP32-C3"
            value={wearer.firmware}
            icon={Zap}
            iconTone="safe"
          />
          <Divider />
          <SettingRow
            title="App version"
            description="Expo SDK 58 · iOS companion"
            value={`v${APP_VERSION}`}
            icon={ShieldCheck}
            iconTone="neutral"
          />
          <Divider />
          <SettingRow
            title="Notifications"
            description={
              toast
                ? `Last message · ${toast.message}`
                : 'In-app alerts, haptics and repeating vibration'
            }
            value={settings.mode === 'simulation' ? 'Demo' : 'Live'}
            icon={Radio}
            iconTone="warning"
          />

          <AppButton
            label="Reset demo settings"
            icon={RotateCcw}
            variant="dangerSoft"
            onPress={handleReset}
            style={styles.resetButton}
            accessibilityHint="Restores all default preferences and the simulation profile"
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

interface SensitivityRowProps {
  selected: boolean;
  title: string;
  badge: string;
  trailing?: string;
  description: string;
  onPress: () => void;
}

function SensitivityRow({
  selected,
  title,
  badge,
  trailing,
  description,
  onPress,
}: SensitivityRowProps) {
  const { theme } = useApp();
  const { colors } = theme;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}. ${description}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionRow,
        {
          backgroundColor: selected ? colors.primarySoft : colors.surfaceMuted,
          borderColor: selected ? colors.primaryBorder : colors.border,
        },
        pressed && { opacity: 0.78 },
      ]}
    >
      <View style={styles.optionText}>
        <Row style={styles.optionTitleRow}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {title}
          </Text>
          <Chip
            label={badge}
            tone={selected ? 'primary' : 'neutral'}
            size="sm"
          />
        </Row>
        <Text
          style={[
            typography.caption,
            { color: colors.textMuted, marginTop: 3, lineHeight: 16 },
          ]}
        >
          {description}
        </Text>
      </View>

      <View style={styles.optionRight}>
        {trailing ? (
          <Text
            style={[
              typography.caption,
              tabularNums,
              { color: colors.textSubtle },
            ]}
          >
            {trailing}
          </Text>
        ) : null}
        {selected ? (
          <View style={[styles.check, { backgroundColor: colors.primary }]}>
            <Check size={13} color={colors.onPrimary} strokeWidth={3} />
          </View>
        ) : (
          <View style={[styles.radio, { borderColor: colors.borderStrong }]} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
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
  stack: {
    gap: spacing.sm,
  },
  notePanel: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  liveStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  warningPanel: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  wearerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  wearerText: {
    flex: 1,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  optionText: {
    flex: 1,
  },
  optionTitleRow: {
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  optionRight: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  form: {
    gap: spacing.md,
  },
  actions: {
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
  },
  resultPanel: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  resetButton: {
    marginTop: spacing.lg,
  },
});
