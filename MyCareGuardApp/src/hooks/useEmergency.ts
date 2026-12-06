import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';

import {
  ALERT_COOLDOWN_MS,
  TETHER_ALERT_DELAY_MS,
  getFallSensitivityOption,
  getTetherOption,
} from '../constants';
import type {
  AlertKind,
  AppSettings,
  EmergencyAlert,
  LocationReport,
  Telemetry,
  Wearer,
} from '../types';

export interface EmergencyController {
  alert: EmergencyAlert | null;
  history: EmergencyAlert[];
  tetherGraceRemaining: number | null;
  acknowledge: () => Promise<void>;
  dismiss: () => void;
  silenceBand: () => Promise<boolean>;
}

interface UseEmergencyArgs {
  settings: AppSettings;
  telemetry: Telemetry;
  latestLocation: LocationReport | null;
  wearer: Wearer;
  hydrated: boolean;
  onAcknowledgeDevice: () => Promise<void>;
  onStopBandAlarm: () => Promise<boolean>;
}

function buildAlertContent(
  kind: AlertKind,
  settings: AppSettings,
  wearer: Wearer,
): { title: string; summary: string } {
  switch (kind) {
    case 'fall': {
      const sensitivity = getFallSensitivityOption(settings.fallSensitivity);
      return {
        title: 'FALL DETECTED',
        summary: `${wearer.name} may have fallen. The GY-521 registered an impact above the ${sensitivity.label.toLowerCase()} threshold.`,
      };
    }
    case 'sos':
      return {
        title: 'MANUAL SOS PRESSED',
        summary: `${wearer.name} pressed the SOS button on the MyCareGuard band.`,
      };
    case 'tether': {
      const tether = getTetherOption(settings.tetherSensitivity);
      return {
        title: 'PROXIMITY TETHER BROKEN',
        summary: `${wearer.name} has been outside the ${tether.label.toLowerCase()} BLE safe zone (${tether.rangeLabel}) for more than 5 seconds.`,
      };
    }
    default:
      return {
        title: 'EMERGENCY ALERT',
        summary: `${wearer.name} needs attention.`,
      };
  }
}

export function useEmergency({
  settings,
  telemetry,
  latestLocation,
  wearer,
  hydrated,
  onAcknowledgeDevice,
  onStopBandAlarm,
}: UseEmergencyArgs): EmergencyController {
  const [alert, setAlert] = useState<EmergencyAlert | null>(null);
  const [history, setHistory] = useState<EmergencyAlert[]>([]);
  const [tetherGraceRemaining, setTetherGraceRemaining] = useState<
    number | null
  >(null);

  const alertRef = useRef<EmergencyAlert | null>(null);
  const telemetryRef = useRef(telemetry);
  const settingsRef = useRef(settings);
  const wearerRef = useRef(wearer);
  const locationRef = useRef(latestLocation);
  const lastRaisedRef = useRef<Record<AlertKind, number>>({
    fall: 0,
    sos: 0,
    tether: 0,
  });
  const belowSinceRef = useRef<number | null>(null);
  const acknowledgeDeviceRef = useRef(onAcknowledgeDevice);
  const stopBandAlarmRef = useRef(onStopBandAlarm);

  useEffect(() => {
    telemetryRef.current = telemetry;
    settingsRef.current = settings;
    wearerRef.current = wearer;
    locationRef.current = latestLocation;
    acknowledgeDeviceRef.current = onAcknowledgeDevice;
    stopBandAlarmRef.current = onStopBandAlarm;
  }, [
    telemetry,
    settings,
    wearer,
    latestLocation,
    onAcknowledgeDevice,
    onStopBandAlarm,
  ]);

  const raise = useCallback((kind: AlertKind) => {
    if (alertRef.current) {
      return;
    }

    const now = Date.now();
    if (now - lastRaisedRef.current[kind] < ALERT_COOLDOWN_MS) {
      return;
    }

    const currentWearer = wearerRef.current;
    const currentSettings = settingsRef.current;
    const currentLocation = locationRef.current;
    const content = buildAlertContent(kind, currentSettings, currentWearer);

    const nextAlert: EmergencyAlert = {
      id: `${kind}-${now}`,
      kind,
      title: content.title,
      summary: content.summary,
      detectedAt: now,
      wearerId: currentWearer.id,
      wearerName: currentWearer.name,
      latitude:
        currentLocation?.lat ?? currentWearer.baseLocation.latitude,
      longitude:
        currentLocation?.lng ?? currentWearer.baseLocation.longitude,
      address: currentLocation?.address ?? currentWearer.baseLocation.address,
      confidence: currentLocation?.confidence ?? 18,
    };

    lastRaisedRef.current[kind] = now;
    alertRef.current = nextAlert;
    setAlert(nextAlert);
    setHistory((current) => [nextAlert, ...current].slice(0, 20));
    setTetherGraceRemaining(null);
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    const evaluate = () => {
      const current = telemetryRef.current;
      const currentSettings = settingsRef.current;
      const tether = getTetherOption(currentSettings.tetherSensitivity);

      if (current.fall === 1) {
        raise('fall');
      }
      if (current.sos === 1) {
        raise('sos');
      }

      const belowThreshold =
        current.linkReady && current.rssi < tether.rssi;

      if (!belowThreshold) {
        belowSinceRef.current = null;
        setTetherGraceRemaining((currentValue) =>
          currentValue === null ? currentValue : null,
        );
        return;
      }

      if (belowSinceRef.current === null) {
        belowSinceRef.current = Date.now();
      }

      const elapsed = Date.now() - (belowSinceRef.current ?? Date.now());
      const remaining = Math.max(
        0,
        Math.ceil((TETHER_ALERT_DELAY_MS - elapsed) / 1000),
      );

      setTetherGraceRemaining((currentValue) =>
        currentValue === remaining ? currentValue : remaining,
      );

      if (elapsed >= TETHER_ALERT_DELAY_MS) {
        raise('tether');
      }
    };

    evaluate();
    const interval = setInterval(evaluate, 500);

    return () => {
      clearInterval(interval);
    };
  }, [hydrated, raise]);

  useEffect(() => {
    if (!alert) {
      return;
    }

    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Error,
    ).catch(() => undefined);

    Vibration.vibrate([0, 700, 350, 700], true);

    let iosPulse: ReturnType<typeof setInterval> | null = null;
    if (Platform.OS === 'ios') {
      iosPulse = setInterval(() => {
        Vibration.vibrate();
      }, 2_400);
    }

    return () => {
      if (iosPulse) {
        clearInterval(iosPulse);
      }
      Vibration.cancel();
    };
  }, [alert]);

  const acknowledge = useCallback(async () => {
    const current = alertRef.current;
    if (!current) {
      return;
    }

    const acknowledgedAt = Date.now();
    lastRaisedRef.current[current.kind] = acknowledgedAt;
    alertRef.current = null;
    setAlert(null);
    setHistory((items) =>
      items.map((item) =>
        item.id === current.id ? { ...item, acknowledgedAt } : item,
      ),
    );
    belowSinceRef.current = null;
    setTetherGraceRemaining(null);

    try {
      await acknowledgeDeviceRef.current();
    } catch {
      // The overlay still closes; the band can be silenced manually later.
    }
  }, []);

  const dismiss = useCallback(() => {
    const current = alertRef.current;
    if (!current) {
      return;
    }

    alertRef.current = null;
    setAlert(null);
    setHistory((items) =>
      items.map((item) =>
        item.id === current.id
          ? { ...item, acknowledgedAt: Date.now() }
          : item,
      ),
    );
    belowSinceRef.current = null;
    setTetherGraceRemaining(null);
  }, []);

  const silenceBand = useCallback(async () => {
    try {
      return await stopBandAlarmRef.current();
    } catch {
      return false;
    }
  }, []);

  return {
    alert,
    history,
    tetherGraceRemaining,
    acknowledge,
    dismiss,
    silenceBand,
  };
}
