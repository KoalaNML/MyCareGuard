import { useCallback, useEffect, useRef, useState } from 'react';

import { DEFAULT_SETTINGS } from '../constants';
import {
  clearStoredSettings,
  loadStoredSettings,
  persistSettings,
} from '../services/StorageService';
import type { AppSettings } from '../types';

export interface SettingsController {
  settings: AppSettings;
  hydrated: boolean;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => Promise<void>;
}

export function useSettings(): SettingsController {
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS });
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    loadStoredSettings()
      .then((stored) => {
        if (cancelled) {
          return;
        }
        setSettings(stored);
        hydratedRef.current = true;
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) {
          hydratedRef.current = true;
          setHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !hydratedRef.current) {
      return;
    }

    const timeout = setTimeout(() => {
      void persistSettings(settings);
    }, 200);

    return () => {
      clearTimeout(timeout);
    };
  }, [settings, hydrated]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const resetSettings = useCallback(async () => {
    await clearStoredSettings();
    setSettings({ ...DEFAULT_SETTINGS });
  }, []);

  return { settings, hydrated, updateSettings, resetSettings };
}
