import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppProvider } from './src/context/AppContext';
import { RootShell } from './src/navigation/RootShell';

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}
