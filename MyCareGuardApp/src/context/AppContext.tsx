import * as Haptics from 'expo-haptics';
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { Linking } from 'react-native';

import { getWearer, WEARER_LIST } from '../data/wearers';
import { useAppTheme } from '../hooks/useAppTheme';
import {
  useDeviceController,
  type DeviceController,
} from '../hooks/useDeviceController';
import { useEmergency } from '../hooks/useEmergency';
import { useFinder, type FinderController } from '../hooks/useFinder';
import { useSettings, type SettingsController } from '../hooks/useSettings';
import { useToast } from '../hooks/useToast';
import {
  isValidPhoneNumber,
  sanitizePhoneNumber,
} from '../utils/format';
import type {
  AppSettings,
  EmergencyAlert,
  TabId,
  ToastMessage,
  ToastTone,
  Wearer,
} from '../types';
import type { Theme } from '../theme';

interface AppContextValue {
  settings: AppSettings;
  hydrated: boolean;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetAllSettings: () => Promise<void>;
  theme: Theme;
  wearer: Wearer;
  wearers: Wearer[];
  device: DeviceController;
  tetherThreshold: number;
  finder: FinderController;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  activeAlert: EmergencyAlert | null;
  alertHistory: EmergencyAlert[];
  tetherGraceRemaining: number | null;
  toast: ToastMessage | null;
  showToast: (message: string, tone?: ToastTone) => void;
  dismissToast: () => void;
  selectWearer: (id: Wearer['id']) => void;
  buzzBand: () => Promise<void>;
  locateWearer: () => void;
  reconnectBand: () => Promise<void>;
  triggerFall: () => void;
  triggerSos: () => void;
  triggerWander: () => void;
  resetSimulation: () => void;
  acknowledgeAlert: () => Promise<void>;
  silenceBandAlarm: () => Promise<void>;
  callEmergencyContact: () => Promise<{ ok: boolean; message: string }>;
}

const AppContext = createContext<AppContextValue | null>(null);

function hapticSelection(): void {
  void Haptics.selectionAsync().catch(() => undefined);
}

function hapticImpact(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
    () => undefined,
  );
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const settingsController: SettingsController = useSettings();
  const { settings, hydrated, updateSettings, resetSettings } =
    settingsController;
  const theme = useAppTheme(settings.themeMode);
  const wearer = getWearer(settings.wearerId);
  const device = useDeviceController(settings, hydrated);
  const finder = useFinder(settings, hydrated);
  const toast = useToast();
  const [activeTab, setActiveTabState] = useState<TabId>('live');

  const emergency = useEmergency({
    settings,
    telemetry: device.telemetry,
    latestLocation: finder.state.latest,
    wearer,
    hydrated,
    onAcknowledgeDevice: device.acknowledgeDevice,
    onStopBandAlarm: device.stopBandAlarm,
  });

  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    hapticSelection();
  }, []);

  const showToast = toast.showToast;

  const selectWearer = useCallback(
    (id: Wearer['id']) => {
      if (id === settings.wearerId) {
        return;
      }
      hapticSelection();
      finder.reset();
      updateSettings({ wearerId: id });
      const next = getWearer(id);
      showToast(`Now watching over ${next.name}.`, 'info');
    },
    [settings.wearerId, finder, updateSettings, showToast],
  );

  const buzzBand = useCallback(async () => {
    hapticImpact();
    const ok = await device.buzzBand();
    showToast(
      ok
        ? 'BUZZ sent — the band is ringing and vibrating.'
        : 'Could not reach the band. Check the BLE connection.',
      ok ? 'success' : 'critical',
    );
  }, [device, showToast]);

  const locateWearer = useCallback(() => {
    setActiveTabState('map');
    showToast('Requesting a fresh Apple Find My ping…', 'info');
    void finder.refresh();
  }, [finder, showToast]);

  const reconnectBand = useCallback(async () => {
    hapticImpact();
    await device.reconnectBand();
    showToast('Scanning for MyCareGuard-Band…', 'info');
  }, [device, showToast]);

  const triggerFall = useCallback(() => {
    hapticImpact();
    device.triggerFall();
  }, [device]);

  const triggerSos = useCallback(() => {
    hapticImpact();
    device.triggerSos();
  }, [device]);

  const triggerWander = useCallback(() => {
    hapticImpact();
    device.triggerWander();
    showToast(
      'Wander simulation armed — tether alarm in 5 seconds.',
      'warning',
    );
  }, [device, showToast]);

  const resetSimulation = useCallback(() => {
    hapticSelection();
    device.resetSimulation();
    emergency.dismiss();
    showToast('Simulation restored to a normal, safe state.', 'success');
  }, [device, emergency, showToast]);

  const acknowledgeAlert = useCallback(async () => {
    await emergency.acknowledge();
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => undefined);
    showToast('Alert acknowledged. Band alarm silenced.', 'success');
  }, [emergency, showToast]);

  const silenceBandAlarm = useCallback(async () => {
    const ok = await emergency.silenceBand();
    showToast(
      ok
        ? 'Band buzzer silenced. The alert remains active.'
        : 'Could not silence the band. It may be out of range.',
      ok ? 'success' : 'warning',
    );
  }, [emergency, showToast]);

  const callEmergencyContact = useCallback(async () => {
    if (!isValidPhoneNumber(settings.emergencyContactPhone)) {
      const message =
        'Add a valid emergency contact in Devices & Settings first.';
      showToast(message, 'critical');
      return { ok: false, message };
    }

    const number = sanitizePhoneNumber(settings.emergencyContactPhone);
    try {
      await Linking.openURL(`tel:${number}`);
      return {
        ok: true,
        message: `Opening the dialer for ${settings.emergencyContactName}…`,
      };
    } catch {
      const message = 'Could not open the phone dialer on this device.';
      showToast(message, 'critical');
      return { ok: false, message };
    }
  }, [
    settings.emergencyContactName,
    settings.emergencyContactPhone,
    showToast,
  ]);

  const resetAllSettings = useCallback(async () => {
    await resetSettings();
    finder.reset();
    emergency.dismiss();
    setActiveTabState('live');
    showToast('All demo settings and preferences were reset.', 'success');
  }, [resetSettings, finder, emergency, showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      hydrated,
      updateSettings,
      resetAllSettings,
      theme,
      wearer,
      wearers: WEARER_LIST,
      device,
      tetherThreshold: device.tetherThreshold,
      finder,
      activeTab,
      setActiveTab,
      activeAlert: emergency.alert,
      alertHistory: emergency.history,
      tetherGraceRemaining: emergency.tetherGraceRemaining,
      toast: toast.toast,
      showToast,
      dismissToast: toast.dismissToast,
      selectWearer,
      buzzBand,
      locateWearer,
      reconnectBand,
      triggerFall,
      triggerSos,
      triggerWander,
      resetSimulation,
      acknowledgeAlert,
      silenceBandAlarm,
      callEmergencyContact,
    }),
    [
      settings,
      hydrated,
      updateSettings,
      resetAllSettings,
      theme,
      wearer,
      device,
      finder,
      activeTab,
      setActiveTab,
      emergency.alert,
      emergency.history,
      emergency.tetherGraceRemaining,
      toast.toast,
      showToast,
      toast.dismissToast,
      selectWearer,
      buzzBand,
      locateWearer,
      reconnectBand,
      triggerFall,
      triggerSos,
      triggerWander,
      resetSimulation,
      acknowledgeAlert,
      silenceBandAlarm,
      callEmergencyContact,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used inside an AppProvider.');
  }
  return context;
}
