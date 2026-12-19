import { useCallback, useEffect, useState } from 'react';

import { getTetherOption } from '../constants';
import { DeviceService } from '../services/DeviceService';
import type { AppSettings, Telemetry } from '../types';

export interface DeviceController {
  telemetry: Telemetry;
  tetherThreshold: number;
  buzzBand: () => Promise<boolean>;
  stopBandAlarm: () => Promise<boolean>;
  acknowledgeDevice: () => Promise<void>;
  triggerFall: () => void;
  triggerSos: () => void;
  triggerWander: () => void;
  resetSimulation: () => void;
  reconnectBand: () => Promise<void>;
}

export function useDeviceController(
  settings: AppSettings,
  hydrated: boolean,
): DeviceController {
  const [service] = useState(() => new DeviceService(settings.wearerId));

  const [telemetry, setTelemetry] = useState<Telemetry>(() =>
    service.getSnapshot(),
  );

  useEffect(() => {
    const unsubscribe = service.subscribe(setTelemetry);
    return unsubscribe;
  }, [service]);

  const tetherThreshold = getTetherOption(settings.tetherSensitivity).rssi;

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    service.configure({
      mode: settings.mode,
      tetherThreshold,
      wearerId: settings.wearerId,
      advertisementKey: settings.haystackAdvertisementKey,
    });
    service.start();
  }, [
    service,
    hydrated,
    settings.mode,
    settings.wearerId,
    tetherThreshold,
    settings.haystackAdvertisementKey,
  ]);

  useEffect(
    () => () => {
      service.dispose();
    },
    [service],
  );

  const buzzBand = useCallback(() => service.buzz(), [service]);
  const stopBandAlarm = useCallback(() => service.stopBandAlarm(), [service]);
  const acknowledgeDevice = useCallback(
    () => service.acknowledgeAlerts(),
    [service],
  );
  const reconnectBand = useCallback(() => service.reconnect(), [service]);

  const triggerFall = useCallback(() => {
    service.triggerSimulatedFall();
  }, [service]);

  const triggerSos = useCallback(() => {
    service.triggerSimulatedSos();
  }, [service]);

  const triggerWander = useCallback(() => {
    service.triggerSimulatedWander();
  }, [service]);

  const resetSimulation = useCallback(() => {
    service.resetSimulation();
  }, [service]);

  return {
    telemetry,
    tetherThreshold,
    buzzBand,
    stopBandAlarm,
    acknowledgeDevice,
    triggerFall,
    triggerSos,
    triggerWander,
    resetSimulation,
    reconnectBand,
  };
}
