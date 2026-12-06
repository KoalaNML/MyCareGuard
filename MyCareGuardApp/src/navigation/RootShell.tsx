import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { EmergencyOverlay } from '../components/EmergencyOverlay';
import { SplashScreen } from '../components/SplashScreen';
import { TabBar } from '../components/TabBar';
import { Toast } from '../components/Toast';
import { useApp } from '../context/AppContext';
import { FindMyMapScreen } from '../screens/FindMyMapScreen';
import { LiveGuardScreen } from '../screens/LiveGuardScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

export function RootShell() {
  const { theme, activeTab, hydrated } = useApp();
  const [splashDone, setSplashDone] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;

  const handleSplashFinish = useCallback(() => {
    setSplashDone(true);
  }, []);

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeTab, fade]);

  if (!splashDone) {
    return <SplashScreen ready={hydrated} onFinish={handleSplashFinish} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <Animated.View style={[styles.content, { opacity: fade }]}>
        {activeTab === 'live' ? <LiveGuardScreen /> : null}
        {activeTab === 'map' ? <FindMyMapScreen /> : null}
        {activeTab === 'settings' ? <SettingsScreen /> : null}
      </Animated.View>

      <TabBar />
      <Toast />
      <EmergencyOverlay />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
