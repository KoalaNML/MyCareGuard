import { LinearGradient } from 'expo-linear-gradient';
import { Bluetooth } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { useApp } from '../context/AppContext';
import {
  radius as radii,
  spacing,
  tabularNums,
  typography,
} from '../theme';
import type { LinkState } from '../types';
import { distanceParts } from '../utils/format';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ProximityRadarProps {
  rssi: number;
  distanceMeters: number;
  threshold: number;
  linkState: LinkState;
  history: number[];
  size?: number;
}

export function ProximityRadar({
  rssi,
  distanceMeters,
  threshold,
  linkState,
  history,
  size = 272,
}: ProximityRadarProps) {
  const { theme } = useApp();
  const { colors } = theme;

  const accent =
    linkState === 'tethered'
      ? colors.primary
      : linkState === 'weak'
        ? colors.warning
        : linkState === 'out'
          ? colors.critical
          : colors.warning;

  const center = size / 2;
  const outer = size / 2 - 8;
  const pulseValues = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loops = pulseValues.map((value, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 680),
          Animated.timing(value, {
            toValue: 1,
            duration: 2_500,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration: 0,
            useNativeDriver: false,
          }),
        ]),
      ),
    );

    loops.forEach((loop) => loop.start());
    return () => {
      loops.forEach((loop) => loop.stop());
    };
  }, [pulseValues]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: 4_800,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const rotate = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const distance = distanceParts(distanceMeters);
  const statusTone =
    linkState === 'tethered'
      ? colors.safe
      : linkState === 'weak'
        ? colors.warning
        : linkState === 'out'
          ? colors.critical
          : colors.warning;

  const statusLabel =
    linkState === 'tethered'
      ? 'Inside safe zone'
      : linkState === 'weak'
        ? 'Signal weakening'
        : linkState === 'out'
          ? 'Outside safe zone'
          : 'Scanning for band';

  const historySlice = history.slice(-24);

  return (
    <View style={styles.wrapper}>
      <View
        style={[styles.radar, { width: size, height: size }]}
        accessibilityRole="image"
        accessibilityLabel={`Proximity radar. Signal ${rssi} dBm, estimated ${distance.value} ${distance.unit}, ${statusLabel}.`}
      >
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={accent} stopOpacity={0.2} />
              <Stop offset="58%" stopColor={accent} stopOpacity={0.06} />
              <Stop offset="100%" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>

          <Circle cx={center} cy={center} r={outer} fill="url(#radarGlow)" />
          <Circle
            cx={center}
            cy={center}
            r={outer}
            stroke={colors.border}
            strokeWidth={1}
            fill="none"
          />
          {[0.32, 0.55, 0.78].map((fraction) => (
            <Circle
              key={fraction}
              cx={center}
              cy={center}
              r={outer * fraction}
              stroke={colors.border}
              strokeWidth={1}
              strokeOpacity={0.8}
              fill="none"
            />
          ))}

          <Line
            x1={center - outer}
            y1={center}
            x2={center + outer}
            y2={center}
            stroke={colors.border}
            strokeWidth={1}
            strokeOpacity={0.55}
          />
          <Line
            x1={center}
            y1={center - outer}
            x2={center}
            y2={center + outer}
            stroke={colors.border}
            strokeWidth={1}
            strokeOpacity={0.55}
          />

          <Circle
            cx={center}
            cy={center}
            r={outer * 0.72}
            stroke={accent}
            strokeWidth={1.4}
            strokeDasharray="3 7"
            strokeOpacity={0.6}
            fill="none"
          />

          {pulseValues.map((value, index) =>
            Platform.OS === 'web' ? (
              <Circle
                key={index}
                cx={center}
                cy={center}
                r={outer * 0.62}
                stroke={accent}
                strokeWidth={1.4}
                fill="none"
                opacity={0.16}
              />
            ) : (
              <AnimatedCircle
                key={index}
                cx={center}
                cy={center}
                r={value.interpolate({
                  inputRange: [0, 1],
                  outputRange: [outer * 0.26, outer * 0.98],
                })}
                stroke={accent}
                strokeWidth={1.4}
                fill="none"
                opacity={value.interpolate({
                  inputRange: [0, 0.12, 1],
                  outputRange: [0, 0.42, 0],
                })}
              />
            ),
          )}

          <SvgText
            x={center}
            y={16}
            fill={colors.textSubtle}
            fontSize={9}
            fontWeight="700"
            textAnchor="middle"
          >
            N
          </SvgText>
          <SvgText
            x={center}
            y={size - 6}
            fill={colors.textSubtle}
            fontSize={9}
            fontWeight="700"
            textAnchor="middle"
          >
            S
          </SvgText>
          <SvgText
            x={10}
            y={center + 3}
            fill={colors.textSubtle}
            fontSize={9}
            fontWeight="700"
            textAnchor="middle"
          >
            W
          </SvgText>
          <SvgText
            x={size - 10}
            y={center + 3}
            fill={colors.textSubtle}
            fontSize={9}
            fontWeight="700"
            textAnchor="middle"
          >
            E
          </SvgText>
        </Svg>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.sweep,
            {
              width: size,
              height: size,
              transform: [{ rotate }],
            },
          ]}
        >
          <LinearGradient
            colors={[`${accent}00`, `${accent}80`]}
            style={{
              position: 'absolute',
              left: center - 1,
              top: center - outer + 6,
              width: 2,
              height: outer - 6,
              borderRadius: 1,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: center - 3,
              top: center - outer + 4,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: accent,
            }}
          />
        </Animated.View>

        <View pointerEvents="none" style={styles.centerWrap}>
          <View
            style={[
              styles.centerGlow,
              {
                backgroundColor: `${accent}1F`,
                borderColor: `${accent}66`,
              },
            ]}
          >
            <View style={[styles.centerCore, { backgroundColor: accent }]}>
              <Bluetooth size={24} color="#FFFFFF" strokeWidth={2.2} />
            </View>
          </View>
          <Text
            style={[
              typography.caption,
              tabularNums,
              { color: colors.textSecondary, marginTop: spacing.sm },
            ]}
          >
            {distance.value} {distance.unit} away
          </Text>
        </View>
      </View>

      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text
            style={[typography.micro, { color: colors.textSubtle }]}
          >
            Signal
          </Text>
          <View style={styles.metricValueRow}>
            <Text
              style={[
                typography.numericHero,
                tabularNums,
                { color: colors.text },
              ]}
            >
              {rssi}
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginBottom: 7 },
              ]}
            >
              dBm
            </Text>
          </View>
        </View>

        <View
          style={[styles.metricDivider, { backgroundColor: colors.border }]}
        />

        <View style={styles.metric}>
          <Text
            style={[typography.micro, { color: colors.textSubtle }]}
          >
            Estimated
          </Text>
          <View style={styles.metricValueRow}>
            <Text
              style={[
                typography.numericHero,
                tabularNums,
                { color: colors.text },
              ]}
            >
              {distance.value}
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginBottom: 7 },
              ]}
            >
              {distance.unit}
            </Text>
          </View>
        </View>
      </View>

      {historySlice.length > 2 ? (
        <View style={styles.trendRow}>
          <Text style={[typography.caption, { color: colors.textSubtle }]}>
            Last {historySlice.length}s
          </Text>
          <View style={styles.trendBars}>
            {historySlice.map((value, index) => {
              const normalized = Math.max(
                0.08,
                Math.min(1, (value + 100) / 60),
              );
              const isLatest = index === historySlice.length - 1;
              return (
                <View
                  key={`${index}-${value}`}
                  style={[
                    styles.trendBar,
                    {
                      height: 3 + normalized * 19,
                      backgroundColor: isLatest ? accent : colors.borderStrong,
                      opacity: isLatest ? 1 : 0.55,
                    },
                  ]}
                />
              );
            })}
          </View>
          <Text
            style={[
              typography.caption,
              tabularNums,
              { color: colors.textMuted, fontWeight: '600' },
            ]}
          >
            {threshold} dBm limit
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.statusStrip,
          {
            backgroundColor:
              linkState === 'tethered'
                ? colors.safeSoft
                : linkState === 'weak'
                  ? colors.warningSoft
                  : colors.criticalSoft,
            borderColor:
              linkState === 'tethered'
                ? colors.safeBorder
                : linkState === 'weak'
                  ? colors.warningBorder
                  : colors.criticalBorder,
          },
        ]}
      >
        <View style={[styles.statusDot, { backgroundColor: statusTone }]} />
        <Text
          style={[
            typography.caption,
            { color: statusTone, fontWeight: '700', flex: 1 },
          ]}
        >
          {statusLabel}
        </Text>
        <Text
          style={[
            typography.caption,
            tabularNums,
            { color: colors.textMuted },
          ]}
        >
          {threshold} dBm
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  radar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sweep: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  centerWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  centerGlow: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCore: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: spacing.sm,
    marginTop: spacing.xs,
  },
  metric: {
    flex: 1,
    gap: 2,
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 46,
    marginHorizontal: spacing.lg,
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    width: '100%',
    paddingHorizontal: spacing.xs,
    marginTop: spacing.xs,
  },
  trendBars: {
    flex: 1,
    height: 24,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  trendBar: {
    flex: 1,
    borderRadius: 1,
    minWidth: 2,
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    width: '100%',
    marginTop: spacing.xs,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
