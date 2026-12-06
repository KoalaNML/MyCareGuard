import {
  CircleCheck,
  Info,
  TriangleExclamationPoint,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../context/AppContext';
import { radius, spacing, typography } from '../theme';
import type { ToastTone } from '../types';

interface ToneStyle {
  bg: string;
  fg: string;
  border: string;
  icon: LucideIcon;
}

export function Toast() {
  const { theme, toast, dismissToast } = useApp();
  const { colors, shadows } = theme;
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-90)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -90,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }

    translateY.setValue(-90);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        damping: 17,
        stiffness: 210,
        mass: 0.9,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 170,
        useNativeDriver: true,
      }),
    ]).start();
  }, [toast, translateY, opacity]);

  const toneStyles: Record<ToastTone, ToneStyle> = {
    info: {
      bg: colors.surface,
      fg: colors.info,
      border: colors.border,
      icon: Info,
    },
    success: {
      bg: colors.surface,
      fg: colors.safe,
      border: colors.safeBorder,
      icon: CircleCheck,
    },
    warning: {
      bg: colors.surface,
      fg: colors.warning,
      border: colors.warningBorder,
      icon: TriangleExclamationPoint,
    },
    critical: {
      bg: colors.surface,
      fg: colors.critical,
      border: colors.criticalBorder,
      icon: TriangleExclamationPoint,
    },
  };

  const tone = toneStyles[toast?.tone ?? 'info'];
  const Icon = tone.icon;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, { top: insets.top + spacing.sm }]}
    >
      <Animated.View
        pointerEvents={toast ? 'auto' : 'none'}
        style={[
          styles.toast,
          shadows.floating,
          {
            backgroundColor: tone.bg,
            borderColor: tone.border,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <View style={[styles.iconBubble, { backgroundColor: `${tone.fg}1A` }]}>
          <Icon size={17} color={tone.fg} strokeWidth={2.3} />
        </View>
        <Text
          style={[typography.caption, styles.message, { color: colors.text }]}
          numberOfLines={3}
        >
          {toast?.message ?? ''}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          hitSlop={10}
          onPress={dismissToast}
          style={styles.close}
        >
          <X size={15} color={colors.textSubtle} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 40,
    alignItems: 'center',
  },
  toast: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  iconBubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    flex: 1,
    lineHeight: 18,
    fontWeight: '600',
  },
  close: {
    padding: spacing.xs,
  },
});
