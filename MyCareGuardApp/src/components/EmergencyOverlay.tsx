import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  BellRing,
  MapPin,
  PhoneCall,
  Timer,
  TriangleExclamationPoint,
  Volume2,
} from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../context/AppContext';
import { emergencyGradient } from '../theme';
import type { AlertKind } from '../types';
import {
  formatConfidence,
  formatCoordinates,
  formatExactTimestamp,
} from '../utils/format';
import { SlideToConfirm } from './SlideToConfirm';

const KIND_LABEL: Record<AlertKind, string> = {
  fall: 'GY-521 IMPACT',
  sos: 'MANUAL SOS',
  tether: 'BLE TETHER',
};

export function EmergencyOverlay() {
  const {
    activeAlert,
    settings,
    acknowledgeAlert,
    silenceBandAlarm,
    callEmergencyContact,
    showToast,
  } = useApp();
  const insets = useSafeAreaInsets();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!activeAlert) {
      return;
    }
    pulse.setValue(0);
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1_900,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [activeAlert, pulse]);

  if (!activeAlert) {
    return null;
  }

  const handleCall = async () => {
    const result = await callEmergencyContact();
    if (result.ok) {
      showToast(result.message, 'info');
    }
  };

  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => undefined}
    >
      <LinearGradient colors={emergencyGradient} style={styles.gradient}>
        <StatusBar style="light" />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: insets.top + 14,
              paddingBottom: Math.max(insets.bottom, 16) + 10,
            },
          ]}
        >
          <View style={styles.topBar}>
            <View style={styles.brand}>
              <View style={styles.brandDot} />
              <Text style={styles.brandText}>MYCAREGUARD · EMERGENCY</Text>
            </View>
            <View style={styles.kindChip}>
              <TriangleExclamationPoint size={12} color="#FCA5A5" strokeWidth={2.4} />
              <Text style={styles.kindText}>{KIND_LABEL[activeAlert.kind]}</Text>
            </View>
          </View>

          <View style={styles.hero}>
            <View style={styles.iconStage}>
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    opacity: pulse.interpolate({
                      inputRange: [0, 0.2, 1],
                      outputRange: [0.55, 0.3, 0],
                    }),
                    transform: [
                      {
                        scale: pulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.8, 1.55],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.pulseRing,
                  styles.pulseRingDelayed,
                  {
                    opacity: pulse.interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange: [0, 0.35, 0],
                    }),
                    transform: [
                      {
                        scale: pulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.9, 1.8],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <View style={styles.iconCircle}>
                <LinearGradient
                  colors={['#EF4444', '#B91C1C']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.iconFill}
                >
                  <BellRing size={34} color="#FFFFFF" strokeWidth={2.2} />
                </LinearGradient>
              </View>
            </View>

            <Text style={styles.title}>{activeAlert.title}</Text>
            <Text style={styles.summary}>{activeAlert.summary}</Text>

            <View style={styles.metaRow}>
              <Timer size={13} color="rgba(255,255,255,0.6)" strokeWidth={2.2} />
              <Text style={styles.metaText}>
                {formatExactTimestamp(activeAlert.detectedAt)}
              </Text>
            </View>
          </View>

          <View style={styles.locationCard}>
            <View style={styles.locationHeader}>
              <View style={styles.locationIcon}>
                <MapPin size={17} color="#FCA5A5" strokeWidth={2.3} />
              </View>
              <View style={styles.locationTitleGroup}>
                <Text style={styles.locationLabel}>LAST KNOWN LOCATION</Text>
                <Text style={styles.locationWearer}>
                  {activeAlert.wearerName}
                </Text>
              </View>
              <View style={styles.accuracyChip}>
                <Text style={styles.accuracyText}>
                  {formatConfidence(activeAlert.confidence)}
                </Text>
              </View>
            </View>
            <Text style={styles.address} numberOfLines={3}>
              {activeAlert.address}
            </Text>
            <Text style={styles.coordinates}>
              {formatCoordinates(activeAlert.latitude, activeAlert.longitude)}
            </Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Call ${settings.emergencyContactName} at ${settings.emergencyContactPhone}`}
              onPress={handleCall}
              style={({ pressed }) => [
                styles.callButton,
                pressed && styles.pressed,
              ]}
            >
              <LinearGradient
                colors={['#EF4444', '#DC2626']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.callFill}
              >
                <View style={styles.callIcon}>
                  <PhoneCall size={21} color="#DC2626" strokeWidth={2.4} />
                </View>
                <View style={styles.callTextGroup}>
                  <Text style={styles.callTitle}>
                    Call {settings.emergencyContactName}
                  </Text>
                  <Text style={styles.callSubtitle}>
                    {settings.emergencyContactPhone}
                  </Text>
                </View>
              </LinearGradient>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Silence the band buzzer without acknowledging"
              onPress={() => {
                void silenceBandAlarm();
              }}
              style={({ pressed }) => [
                styles.silenceButton,
                pressed && styles.pressed,
              ]}
            >
              <Volume2 size={17} color="rgba(255,255,255,0.86)" strokeWidth={2.2} />
              <Text style={styles.silenceText}>Silence band buzzer</Text>
            </Pressable>
          </View>

          <View style={styles.slideWrap}>
            <SlideToConfirm
              onConfirm={() => {
                void acknowledgeAlert();
              }}
            />
            <Text style={styles.footerNote}>
              Acknowledging stops the phone alarm, closes this screen and sends
              STOP to the band. If you cannot reach {activeAlert.wearerName},
              call their emergency contact immediately.
            </Text>
          </View>
        </ScrollView>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 22,
    gap: 22,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#EF4444',
  },
  brandText: {
    color: 'rgba(255,255,255,0.66)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  kindChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.42)',
    backgroundColor: 'rgba(239,68,68,0.16)',
  },
  kindText: {
    color: '#FCA5A5',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  hero: {
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  iconStage: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  pulseRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
    borderColor: 'rgba(248,113,113,0.65)',
  },
  pulseRingDelayed: {
    borderColor: 'rgba(248,113,113,0.4)',
  },
  iconCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    padding: 5,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.35)',
  },
  iconFill: {
    flex: 1,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  summary: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 340,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  metaText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    fontWeight: '600',
  },
  locationCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 18,
    padding: 14,
    gap: 8,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  locationIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(248,113,113,0.16)',
  },
  locationTitleGroup: {
    flex: 1,
  },
  locationLabel: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  locationWearer: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 1,
  },
  accuracyChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  accuracyText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  address: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  coordinates: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  actions: {
    gap: 10,
  },
  callButton: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  callFill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
  },
  callIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callTextGroup: {
    flex: 1,
  },
  callTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  callSubtitle: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  silenceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  silenceText: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 13.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
  slideWrap: {
    gap: 12,
  },
  footerNote: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 11.5,
    lineHeight: 17,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
});
