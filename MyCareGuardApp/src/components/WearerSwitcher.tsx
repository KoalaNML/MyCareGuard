import { Check, ChevronDown, User, X } from 'lucide-react-native';
import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../context/AppContext';
import { radius, spacing, typography } from '../theme';
import type { Wearer } from '../types';

export function WearerSwitcher() {
  const { theme, wearer, wearers, selectWearer } = useApp();
  const { colors, shadows } = theme;
  const insets = useSafeAreaInsets();
  const [open, setOpen] = React.useState(false);

  const choose = (next: Wearer) => {
    selectWearer(next.id);
    setOpen(false);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Active wearer ${wearer.name}. Tap to switch wearer.`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
          pressed && { opacity: 0.75 },
        ]}
      >
        <View style={[styles.avatar, { backgroundColor: wearer.accent }]}>
          <Text style={styles.avatarText}>{wearer.initials}</Text>
        </View>
        <Text
          style={[typography.label, { color: colors.text }]}
          numberOfLines={1}
        >
          {wearer.name}
        </Text>
        <ChevronDown size={14} color={colors.textMuted} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={[styles.overlay, { backgroundColor: colors.overlay }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close wearer switcher"
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
          />
          <View
            style={[
              styles.sheet,
              shadows.floating,
              {
                backgroundColor: colors.surface,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleGroup}>
                <View
                  style={[
                    styles.headerIcon,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <User size={20} color={colors.primaryText} />
                </View>
                <View>
                  <Text style={[typography.heading, { color: colors.text }]}>
                    Switch wearer
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textMuted, marginTop: 2 },
                    ]}
                  >
                    Each profile keeps its own simulated band.
                  </Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={12}
                onPress={() => setOpen(false)}
                style={[
                  styles.closeButton,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <X size={18} color={colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.options}>
              {wearers.map((item) => {
                const selected = item.id === wearer.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${item.name}, ${item.relation}`}
                    onPress={() => choose(item)}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        backgroundColor: selected
                          ? colors.primarySoft
                          : colors.surfaceMuted,
                        borderColor: selected
                          ? colors.primaryBorder
                          : colors.border,
                      },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <View
                      style={[
                        styles.optionAvatar,
                        { backgroundColor: item.accent },
                      ]}
                    >
                      <Text style={styles.optionInitials}>
                        {item.initials}
                      </Text>
                    </View>
                    <View style={styles.optionText}>
                      <Text
                        style={[
                          typography.subheading,
                          { color: colors.text },
                        ]}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[
                          typography.caption,
                          { color: colors.textMuted, marginTop: 2 },
                        ]}
                      >
                        {item.relation} · {item.years} · {item.bandSerial}
                      </Text>
                    </View>
                    {selected ? (
                      <View
                        style={[
                          styles.check,
                          { backgroundColor: colors.primary },
                        ]}
                      >
                        <Check size={13} color={colors.onPrimary} strokeWidth={3} />
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.radio,
                          { borderColor: colors.borderStrong },
                        ]}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingLeft: 4,
    paddingRight: spacing.sm,
    paddingVertical: 4,
    maxWidth: 190,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing.xl,
    paddingTop: spacing.lg,
    gap: spacing.xl,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sheetTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  options: {
    gap: spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  optionAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionInitials: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  optionText: {
    flex: 1,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
  },
});
