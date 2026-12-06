import { LinearGradient } from 'expo-linear-gradient';
import { HeartPulse, ShieldCheck } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { APP_TAGLINE, APP_VERSION } from '../constants';

interface SplashScreenProps {
  ready: boolean;
  onFinish: () => void;
}

export function SplashScreen({ ready, onFinish }: SplashScreenProps) {
  const logoScale = useRef(new Animated.Value(0.82)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        damping: 14,
        stiffness: 130,
        mass: 0.8,
        useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
    ]).start();

    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 2_100,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [logoOpacity, logoScale, pulse]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const timeout = setTimeout(() => {
      onFinishRef.current();
    }, 900);
    return () => {
      clearTimeout(timeout);
    };
  }, [ready]);

  return (
    <LinearGradient
      colors={['#0D9488', '#0F766E', '#0F172A']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <Animated.View
        style={[
          styles.logoStage,
          { opacity: logoOpacity, transform: [{ scale: logoScale }] },
        ]}
      >
        <Animated.View
          style={[
            styles.pulse,
            {
              opacity: pulse.interpolate({
                inputRange: [0, 0.4, 1],
                outputRange: [0.5, 0.2, 0],
              }),
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1.7],
                  }),
                },
              ],
            },
          ]}
        />
        <View style={styles.logo}>
          <ShieldCheck size={44} color="#0F766E" strokeWidth={2.1} />
          <View style={styles.heartBadge}>
            <HeartPulse size={14} color="#FFFFFF" strokeWidth={2.4} />
          </View>
        </View>
      </Animated.View>

      <Animated.View style={[styles.textGroup, { opacity: logoOpacity }]}>
        <Text style={styles.brand}>MyCareGuard</Text>
        <Text style={styles.tagline}>{APP_TAGLINE}</Text>
      </Animated.View>

      <View style={styles.footer}>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: ready ? '#34D399' : '#FBBF24' },
            ]}
          />
          <Text style={styles.statusText}>
            {ready ? 'Secure session ready' : 'Preparing secure BLE link…'}
          </Text>
        </View>
        <Text style={styles.version}>v{APP_VERSION} · Penang, Malaysia</Text>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  logoStage: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulse: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 10,
  },
  heartBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#0D9488',
  },
  textGroup: {
    alignItems: 'center',
    marginTop: 20,
    gap: 6,
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  tagline: {
    color: 'rgba(255,255,255,0.74)',
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 54,
    alignItems: 'center',
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  version: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 10.5,
    fontWeight: '500',
    letterSpacing: 0.4,
  },
});
