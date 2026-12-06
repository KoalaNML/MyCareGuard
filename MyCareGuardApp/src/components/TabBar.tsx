import {
  Activity,
  Map,
  Settings,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../context/AppContext';
import { spacing, typography } from '../theme';
import type { TabId } from '../types';

interface TabDefinition {
  id: TabId;
  label: string;
  icon: LucideIcon;
}

const TABS: TabDefinition[] = [
  { id: 'live', label: 'Live Guard', icon: Activity },
  { id: 'map', label: 'Find My Map', icon: Map },
  { id: 'settings', label: 'Devices & Settings', icon: Settings },
];

export function TabBar() {
  const { theme, activeTab, setActiveTab, device } = useApp();
  const { colors, shadows } = theme;
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        shadows.tabBar,
        {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.tabBarBorder,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
        },
      ]}
    >
      {TABS.map((tab) => {
        const selected = tab.id === activeTab;
        const Icon = tab.icon;
        const showLiveDot =
          tab.id === 'live' && device.telemetry.connected && !selected;

        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            onPress={() => setActiveTab(tab.id)}
            style={({ pressed }) => [
              styles.tab,
              pressed && { opacity: 0.62 },
            ]}
          >
            <View
              style={[
                styles.iconWrap,
                selected && { backgroundColor: colors.primarySoft },
              ]}
            >
              <Icon
                size={21}
                color={selected ? colors.primaryText : colors.textMuted}
                strokeWidth={selected ? 2.5 : 2}
              />
              {showLiveDot ? (
                <View
                  style={[styles.liveDot, { backgroundColor: colors.safe }]}
                />
              ) : null}
            </View>
            <Text
              style={[
                typography.caption,
                styles.label,
                {
                  color: selected ? colors.primaryText : colors.textMuted,
                  fontWeight: selected ? '700' : '600',
                },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
            <View
              style={[
                styles.indicator,
                {
                  backgroundColor: selected ? colors.primary : 'transparent',
                },
              ]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  iconWrap: {
    width: 46,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    top: 5,
    right: 10,
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  label: {
    fontSize: 10.5,
    letterSpacing: 0.05,
  },
  indicator: {
    width: 18,
    height: 2.5,
    borderRadius: 2,
    marginTop: 1,
  },
});
