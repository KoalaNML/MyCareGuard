import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { createTheme, type Theme, type ThemeMode } from '../theme';

export function useAppTheme(mode: ThemeMode): Theme {
  const systemScheme = useColorScheme();
  const scheme =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;

  return useMemo(() => createTheme(scheme), [scheme]);
}
