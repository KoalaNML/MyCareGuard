import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, ShieldCheck } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

import { clamp } from '../utils/geo';

interface SlideToConfirmProps {
  onConfirm: () => void;
  label?: string;
  disabled?: boolean;
}

const THUMB_SIZE = 52;
const TRACK_PADDING = 4;

export function SlideToConfirm({
  onConfirm,
  label = 'Slide to Acknowledge & Silence',
  disabled = false,
}: SlideToConfirmProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const completed = useRef(false);
  const maxTravel = Math.max(0, trackWidth - THUMB_SIZE - TRACK_PADDING * 2);
  const maxRef = useRef(maxTravel);
  maxRef.current = maxTravel;

  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const reset = useMemo(() => {
    return () => {
      Animated.spring(translateX, {
        toValue: 0,
        damping: 18,
        stiffness: 220,
        mass: 0.9,
        useNativeDriver: true,
      }).start();
      completed.current = false;
    };
  }, [translateX]);

  const complete = useMemo(() => {
    return () => {
      if (completed.current) {
        return;
      }
      completed.current = true;
      Animated.timing(translateX, {
        toValue: maxRef.current,
        duration: 150,
        useNativeDriver: true,
      }).start(() => {
        onConfirmRef.current();
      });
    };
  }, [translateX]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current,
      onMoveShouldSetPanResponder: () => !disabledRef.current,
      onPanResponderGrant: () => {
        if (disabledRef.current) {
          return;
        }
        translateX.stopAnimation((value) => {
          translateX.setOffset(value);
          translateX.setValue(0);
        });
      },
      onPanResponderMove: (_, gesture) => {
        if (disabledRef.current) {
          return;
        }
        const next = clamp(gesture.dx, 0, maxRef.current);
        translateX.setValue(next);
      },
      onPanResponderRelease: (_, gesture) => {
        if (disabledRef.current) {
          return;
        }
        translateX.flattenOffset();
        if (gesture.dx >= maxRef.current * 0.8 && maxRef.current > 0) {
          complete();
        } else {
          reset();
        }
      },
      onPanResponderTerminate: () => {
        translateX.flattenOffset();
        reset();
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  const labelOpacity = translateX.interpolate({
    inputRange: [0, Math.max(1, maxTravel * 0.55), Math.max(2, maxTravel)],
    outputRange: [1, 0.35, 0],
    extrapolate: 'clamp',
  });

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Drag the control all the way to the right to acknowledge the emergency"
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'activate', label: 'Acknowledge and silence' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate' && !disabled) {
          complete();
        }
      }}
      onLayout={(event) => {
        setTrackWidth(event.nativeEvent.layout.width);
      }}
      style={[styles.track, disabled && { opacity: 0.5 }]}
      {...panResponder.panHandlers}
    >
      <Animated.Text
        numberOfLines={1}
        style={[styles.label, { opacity: labelOpacity }]}
      >
        {label}
      </Animated.Text>

      <View style={styles.arrows} pointerEvents="none">
        <ChevronRight size={16} color="rgba(255,255,255,0.55)" strokeWidth={2.4} />
        <ChevronRight
          size={16}
          color="rgba(255,255,255,0.25)"
          strokeWidth={2.4}
          style={styles.arrowOffset}
        />
      </View>

      <Animated.View
        style={[styles.thumb, { transform: [{ translateX }] }]}
        pointerEvents="none"
      >
        <LinearGradient
          colors={['#F87171', '#DC2626']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.thumbFill}
        >
          <ShieldCheck size={23} color="#FFFFFF" strokeWidth={2.4} />
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: THUMB_SIZE + TRACK_PADDING * 2,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    justifyContent: 'center',
    padding: TRACK_PADDING,
    overflow: 'hidden',
  },
  label: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.92)',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
    paddingLeft: THUMB_SIZE,
    paddingRight: 18,
  },
  arrows: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrowOffset: {
    marginLeft: -8,
  },
  thumb: {
    position: 'absolute',
    left: TRACK_PADDING,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  thumbFill: {
    flex: 1,
    borderRadius: THUMB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
