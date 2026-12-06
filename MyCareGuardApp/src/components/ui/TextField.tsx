import { Eye, EyeOff } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useApp } from '../../context/AppContext';
import { radius, spacing, typography } from '../../theme';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  helper?: string;
  error?: string | null;
  secure?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function TextField({
  label,
  value,
  onChangeText,
  helper,
  error,
  secure = false,
  containerStyle,
  ...inputProps
}: TextFieldProps) {
  const { theme } = useApp();
  const { colors } = theme;
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const borderColor = error
    ? colors.critical
    : focused
      ? colors.primary
      : colors.border;

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[typography.label, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <View
        style={[
          styles.inputShell,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor,
          },
          focused && { borderWidth: 1.5 },
        ]}
      >
        <TextInput
          {...inputProps}
          value={value}
          onChangeText={onChangeText}
          onFocus={(event) => {
            setFocused(true);
            inputProps.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            inputProps.onBlur?.(event);
          }}
          secureTextEntry={secure && !revealed}
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primary}
          accessibilityLabel={label}
          style={[styles.input, { color: colors.text }]}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide API key' : 'Show API key'}
            hitSlop={10}
            onPress={() => setRevealed((current) => !current)}
            style={styles.eye}
          >
            {revealed ? (
              <EyeOff size={18} color={colors.textMuted} />
            ) : (
              <Eye size={18} color={colors.textMuted} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text
          style={[
            typography.caption,
            { color: colors.critical, marginTop: 6 },
          ]}
        >
          {error}
        </Text>
      ) : helper ? (
        <Text
          style={[
            typography.caption,
            { color: colors.textSubtle, marginTop: 6, lineHeight: 16 },
          ]}
        >
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: spacing.sm,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    ...typography.body,
    paddingVertical: spacing.sm + 2,
    minHeight: 46,
  },
  eye: {
    paddingLeft: spacing.sm,
    paddingVertical: spacing.xs,
  },
});
