import { Compass, Crosshair, MapPin, Minus, Plus } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import { useApp } from '../context/AppContext';
import { radius, spacing, tabularNums, typography } from '../theme';
import type { GeoPoint, LocationReport } from '../types';
import { clamp } from '../utils/geo';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const METERS_PER_DEGREE = 111_320;

interface MapCanvasProps {
  latest: LocationReport | null;
  breadcrumb: LocationReport[];
  geofenceCenter: GeoPoint;
  geofenceRadius: number;
  style?: StyleProp<ViewStyle>;
}

interface RoadSpec {
  offset: number;
  width: number;
}

interface BlockSpec {
  east: number;
  north: number;
  width: number;
  height: number;
  alt: boolean;
}

interface ParkSpec {
  east: number;
  north: number;
  width: number;
  height: number;
}

interface LabelSpec {
  east: number;
  north: number;
  text: string;
  rotation: number;
  size: number;
}

interface Decor {
  vertical: RoadSpec[];
  horizontal: RoadSpec[];
  blocks: BlockSpec[];
  parks: ParkSpec[];
  water: { east: number; north: number }[];
  labels: LabelSpec[];
}

function seededRandom(seed: number): () => number {
  let state = seed % 4294967296;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function buildDecor(): Decor {
  const random = seededRandom(20260418);

  const vertical: RoadSpec[] = [];
  for (let index = -8; index <= 8; index += 1) {
    vertical.push({
      offset: index * 112 + (random() - 0.5) * 14,
      width: index % 3 === 0 ? 12 : 5,
    });
  }

  const horizontal: RoadSpec[] = [];
  for (let index = -7; index <= 7; index += 1) {
    horizontal.push({
      offset: index * 124 + (random() - 0.5) * 12,
      width: index % 4 === 0 ? 13 : 5,
    });
  }

  const blocks: BlockSpec[] = [];
  for (let column = -7; column <= 7; column += 1) {
    for (let row = -6; row <= 6; row += 1) {
      if ((column + row + 24) % 9 === 0) {
        continue;
      }
      blocks.push({
        east: column * 112 + 56 + (random() - 0.5) * 12,
        north: row * 124 + 62 + (random() - 0.5) * 12,
        width: 72 + random() * 24,
        height: 78 + random() * 28,
        alt: random() > 0.5,
      });
    }
  }

  const parks: ParkSpec[] = [
    { east: -228, north: 196, width: 186, height: 132 },
    { east: 246, north: -214, width: 148, height: 166 },
    { east: 138, north: 306, width: 132, height: 96 },
  ];

  const water = Array.from({ length: 20 }, (_, index) => ({
    east: -1080 + index * 116,
    north: 356 + Math.sin(index * 0.68) * 32 + (random() - 0.5) * 14,
  }));

  const labels: LabelSpec[] = [
    {
      east: -148,
      north: 54,
      text: 'JALAN SUNGAI DUA',
      rotation: 0,
      size: 8,
    },
    { east: 210, north: -152, text: 'USM MINDEN', rotation: 0, size: 9 },
    { east: -64, north: 286, text: 'GELUGOR', rotation: 0, size: 10 },
    {
      east: 44,
      north: -74,
      text: 'PERSIARAN BUKIT GAMBIR',
      rotation: -90,
      size: 7.5,
    },
  ];

  return { vertical, horizontal, blocks, parks, water, labels };
}

function mixHex(from: string, to: string, ratio: number): string {
  const parse = (value: string): number[] => {
    const normalized = value.replace('#', '');
    if (normalized.length !== 6) {
      return [13, 148, 136];
    }
    return [
      parseInt(normalized.slice(0, 2), 16),
      parseInt(normalized.slice(2, 4), 16),
      parseInt(normalized.slice(4, 6), 16),
    ];
  };

  const start = parse(from);
  const end = parse(to);
  const t = clamp(ratio, 0, 1);
  const channel = (index: number) =>
    Math.round(start[index] + (end[index] - start[index]) * t)
      .toString(16)
      .padStart(2, '0');

  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

function chooseScaleMeters(scale: number): { meters: number; pixels: number } {
  const options = [10, 20, 50, 100, 200, 500];
  let meters = options[0];
  for (const option of options) {
    if (option * scale <= 118) {
      meters = option;
    }
  }
  return { meters, pixels: meters * scale };
}

export function MapCanvas({
  latest,
  breadcrumb,
  geofenceCenter,
  geofenceRadius,
  style,
}: MapCanvasProps) {
  const { theme } = useApp();
  const { colors, map } = theme;

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const panRef = useRef(pan);
  panRef.current = pan;
  const panStart = useRef({ x: 0, y: 0 });

  const pulse = useRef(new Animated.Value(0)).current;
  const targetPulse = useRef(new Animated.Value(0)).current;

  const decor = useMemo(() => buildDecor(), []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 2_300,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulse]);

  useEffect(() => {
    if (!latest) {
      return;
    }
    targetPulse.setValue(1);
    Animated.timing(targetPulse, {
      toValue: 0,
      duration: 2_400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [latest, targetPulse]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3,
        onPanResponderGrant: () => {
          panStart.current = panRef.current;
        },
        onPanResponderMove: (_, gesture) => {
          const limit = 560;
          const next = {
            x: clamp(panStart.current.x + gesture.dx, -limit, limit),
            y: clamp(panStart.current.y + gesture.dy, -limit, limit),
          };
          panRef.current = next;
          setPan(next);
        },
        onPanResponderTerminationRequest: () => true,
      }),
    [],
  );

  const { width, height } = size;
  const ready = width > 0 && height > 0;

  const baseScale = ready
    ? Math.min(width, height) / Math.max(geofenceRadius * 4.6, 12)
    : 0.7;
  const scale = baseScale * zoom;

  const latitudeRadians = (geofenceCenter.latitude * Math.PI) / 180;
  const metersPerDegreeLng =
    METERS_PER_DEGREE * Math.cos(latitudeRadians);

  const project = useCallback(
    (point: GeoPoint): { x: number; y: number } => {
      const east =
        (point.longitude - geofenceCenter.longitude) * metersPerDegreeLng;
      const north =
        (point.latitude - geofenceCenter.latitude) * METERS_PER_DEGREE;
      return {
        x: width / 2 + east * scale + pan.x,
        y: height / 2 - north * scale + pan.y,
      };
    },
    [
      width,
      height,
      metersPerDegreeLng,
      geofenceCenter.longitude,
      geofenceCenter.latitude,
      scale,
      pan.x,
      pan.y,
    ],
  );

  const toScreen = (east: number, north: number): { x: number; y: number } => ({
    x: width / 2 + east * scale + pan.x,
    y: height / 2 - north * scale + pan.y,
  });

  const fenceCenter = project(geofenceCenter);
  const fenceRadius = geofenceRadius * scale;

  const trail = useMemo(() => {
    if (!ready) {
      return [];
    }
    return breadcrumb
      .filter((report) => Number.isFinite(report.lat) && Number.isFinite(report.lng))
      .slice(-30)
      .map((report, index, list) => {
        const position = project({
          latitude: report.lat,
          longitude: report.lng,
        });
        return {
          ...position,
          timestamp: report.timestamp,
          ratio: list.length > 1 ? index / (list.length - 1) : 1,
        };
      });
  }, [breadcrumb, ready, project]);

  const latestPoint = latest ? project({ latitude: latest.lat, longitude: latest.lng }) : null;
  const accuracyRadius = latest
    ? Math.max(latest.confidence * scale, 9)
    : 0;

  const waterPoints = decor.water
    .map((point) => {
      const screen = toScreen(point.east, point.north);
      return `${screen.x},${screen.y}`;
    })
    .join(' ');

  const scaleMeters = chooseScaleMeters(scale);

  const zoomBy = (delta: number) => {
    setZoom((current) => clamp(current + delta, 0.65, 2.6));
  };

  const recenter = () => {
    setPan({ x: 0, y: 0 });
    panRef.current = { x: 0, y: 0 };
    setZoom(1);
  };

  return (
    <View
      style={[styles.container, { backgroundColor: map.background }, style]}
      onLayout={(event) => {
        const { width: layoutWidth, height: layoutHeight } =
          event.nativeEvent.layout;
        setSize({ width: layoutWidth, height: layoutHeight });
      }}
    >
      {ready ? (
        <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers}>
          <Svg width={width} height={height}>
            <Rect width={width} height={height} fill={map.background} />

            {decor.blocks.map((block, index) => {
              const topLeft = toScreen(
                block.east - block.width / 2,
                block.north + block.height / 2,
              );
              const blockWidth = block.width * scale;
              const blockHeight = block.height * scale;
              if (
                topLeft.x + blockWidth < -40 ||
                topLeft.x > width + 40 ||
                topLeft.y + blockHeight < -40 ||
                topLeft.y > height + 40
              ) {
                return null;
              }
              return (
                <Rect
                  key={`block-${index}`}
                  x={topLeft.x}
                  y={topLeft.y}
                  width={blockWidth}
                  height={blockHeight}
                  rx={2.5}
                  fill={block.alt ? map.block : map.blockAlt}
                />
              );
            })}

            {decor.parks.map((park, index) => {
              const topLeft = toScreen(
                park.east - park.width / 2,
                park.north + park.height / 2,
              );
              return (
                <Rect
                  key={`park-${index}`}
                  x={topLeft.x}
                  y={topLeft.y}
                  width={park.width * scale}
                  height={park.height * scale}
                  rx={8}
                  fill={map.park}
                  stroke={map.parkEdge}
                  strokeWidth={1}
                />
              );
            })}

            <Polyline
              points={waterPoints}
              fill="none"
              stroke={map.water}
              strokeWidth={Math.max(18, 52 * scale)}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.95}
            />
            <Polyline
              points={waterPoints}
              fill="none"
              stroke={map.background}
              strokeWidth={Math.max(10, 30 * scale)}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.16}
            />

            {decor.vertical.map((road, index) => {
              const x = toScreen(road.offset, 0).x;
              const casing = Math.max(3, road.width * (0.7 + zoom * 0.3));
              return (
                <G key={`vroad-${index}`}>
                  <Line
                    x1={x}
                    y1={-60}
                    x2={x}
                    y2={height + 60}
                    stroke={map.roadCasing}
                    strokeWidth={casing + 2.5}
                  />
                  <Line
                    x1={x}
                    y1={-60}
                    x2={x}
                    y2={height + 60}
                    stroke={map.road}
                    strokeWidth={casing}
                  />
                </G>
              );
            })}

            {decor.horizontal.map((road, index) => {
              const y = toScreen(0, road.offset).y;
              const casing = Math.max(3, road.width * (0.7 + zoom * 0.3));
              return (
                <G key={`hroad-${index}`}>
                  <Line
                    x1={-60}
                    y1={y}
                    x2={width + 60}
                    y2={y}
                    stroke={map.roadCasing}
                    strokeWidth={casing + 2.5}
                  />
                  <Line
                    x1={-60}
                    y1={y}
                    x2={width + 60}
                    y2={y}
                    stroke={map.road}
                    strokeWidth={casing}
                  />
                </G>
              );
            })}

            <Line
              x1={toScreen(-620, -360).x}
              y1={toScreen(-620, -360).y}
              x2={toScreen(660, 380).x}
              y2={toScreen(660, 380).y}
              stroke={map.roadCasing}
              strokeWidth={Math.max(6, 22 * scale)}
            />
            <Line
              x1={toScreen(-620, -360).x}
              y1={toScreen(-620, -360).y}
              x2={toScreen(660, 380).x}
              y2={toScreen(660, 380).y}
              stroke={map.road}
              strokeWidth={Math.max(4, 17 * scale)}
            />

            {decor.labels.map((label, index) => {
              const position = toScreen(label.east, label.north);
              if (
                position.x < -60 ||
                position.x > width + 60 ||
                position.y < -30 ||
                position.y > height + 30
              ) {
                return null;
              }
              return (
                <SvgText
                  key={`label-${index}`}
                  x={position.x}
                  y={position.y}
                  fill={map.roadLabel}
                  fontSize={label.size}
                  fontWeight="700"
                  letterSpacing={0.8}
                  textAnchor="middle"
                  transform={`rotate(${label.rotation} ${position.x} ${position.y})`}
                >
                  {label.text}
                </SvgText>
              );
            })}

            <Circle
              cx={fenceCenter.x}
              cy={fenceCenter.y}
              r={fenceRadius}
              fill={colors.safe}
              fillOpacity={0.08}
              stroke={colors.safe}
              strokeOpacity={0.7}
              strokeWidth={1.4}
              strokeDasharray="6 6"
            />
            <Circle
              cx={fenceCenter.x}
              cy={fenceCenter.y}
              r={Math.max(fenceRadius, 1) * 0.62}
              fill="none"
              stroke={colors.safe}
              strokeOpacity={0.28}
              strokeWidth={1}
              strokeDasharray="2 8"
            />

            {trail.slice(1).map((point, index) => {
              const previous = trail[index];
              const color = mixHex(
                colors.textSubtle,
                colors.primary,
                0.25 + point.ratio * 0.75,
              );
              return (
                <Line
                  key={`trail-${index}`}
                  x1={previous.x}
                  y1={previous.y}
                  x2={point.x}
                  y2={point.y}
                  stroke={color}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              );
            })}

            {trail.map((point, index) =>
              index % 4 === 0 || index === trail.length - 1 ? (
                <Circle
                  key={`trail-dot-${index}`}
                  cx={point.x}
                  cy={point.y}
                  r={index === trail.length - 1 ? 3.6 : 2.4}
                  fill={colors.primary}
                  fillOpacity={index === trail.length - 1 ? 1 : 0.55}
                  stroke={map.background}
                  strokeWidth={1.2}
                />
              ) : null,
            )}

            {latestPoint ? (
              <G>
                <Circle
                  cx={latestPoint.x}
                  cy={latestPoint.y}
                  r={accuracyRadius}
                  fill={colors.primary}
                  fillOpacity={0.12}
                  stroke={colors.primary}
                  strokeOpacity={0.4}
                  strokeWidth={1}
                />
                {Platform.OS === 'web' ? (
                  <Circle
                    cx={latestPoint.x}
                    cy={latestPoint.y}
                    r={26}
                    stroke={colors.primary}
                    strokeWidth={1.4}
                    fill="none"
                    opacity={0.18}
                  />
                ) : (
                  <>
                    <AnimatedCircle
                      cx={latestPoint.x}
                      cy={latestPoint.y}
                      r={
                        pulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [14, 46],
                        }) as unknown as number
                      }
                      stroke={colors.primary}
                      strokeWidth={1.6}
                      fill="none"
                      opacity={
                        pulse.interpolate({
                          inputRange: [0, 0.15, 1],
                          outputRange: [0, 0.5, 0],
                        }) as unknown as number
                      }
                    />
                    <AnimatedCircle
                      cx={latestPoint.x}
                      cy={latestPoint.y}
                      r={
                        targetPulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [12, 62],
                        }) as unknown as number
                      }
                      stroke={colors.info}
                      strokeWidth={2}
                      fill="none"
                      opacity={
                        targetPulse.interpolate({
                          inputRange: [0, 0.1, 1],
                          outputRange: [0, 0.75, 0],
                        }) as unknown as number
                      }
                    />
                  </>
                )}
                <Circle
                  cx={latestPoint.x}
                  cy={latestPoint.y}
                  r={17}
                  fill={colors.surface}
                  stroke={colors.primary}
                  strokeWidth={2.4}
                />
                <Circle
                  cx={latestPoint.x}
                  cy={latestPoint.y}
                  r={8}
                  fill={colors.primary}
                />
                <Circle
                  cx={latestPoint.x - 2.6}
                  cy={latestPoint.y - 2.6}
                  r={2.2}
                  fill={colors.onPrimary}
                  fillOpacity={0.85}
                />
              </G>
            ) : null}
          </Svg>
        </View>
      ) : null}

      <View pointerEvents="box-none" style={styles.overlay}>
        <View style={styles.topRow}>
          <View
            style={[
              styles.locationBadge,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[styles.badgeIcon, { backgroundColor: colors.primarySoft }]}
            >
              <MapPin size={13} color={colors.primaryText} strokeWidth={2.3} />
            </View>
            <View>
              <Text
                style={[
                  typography.micro,
                  { color: colors.textSubtle, fontSize: 8.5 },
                ]}
              >
                CURRENT VIEW
              </Text>
              <Text
                style={[typography.caption, { color: colors.text, fontWeight: '700' }]}
              >
                Gelugor · Penang
              </Text>
            </View>
          </View>

          <View style={styles.controlStack}>
            <View
              style={[
                styles.controlGroup,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Zoom in"
                onPress={() => zoomBy(0.32)}
                style={({ pressed }) => [
                  styles.controlButton,
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Plus size={17} color={colors.text} strokeWidth={2.3} />
              </Pressable>
              <View
                style={[styles.controlDivider, { backgroundColor: colors.border }]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Zoom out"
                onPress={() => zoomBy(-0.32)}
                style={({ pressed }) => [
                  styles.controlButton,
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Minus size={17} color={colors.text} strokeWidth={2.3} />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Recentre map on the safe zone"
              onPress={recenter}
              style={({ pressed }) => [
                styles.iconButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
                pressed && { opacity: 0.6 },
              ]}
            >
              <Crosshair size={17} color={colors.primaryText} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        <View style={styles.topRow}>
          <View
            style={[
              styles.scaleBadge,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.scaleRow}>
              <View
                style={[
                  styles.scaleTick,
                  { backgroundColor: colors.textSecondary },
                ]}
              />
              <View
                style={[
                  styles.scaleRule,
                  {
                    width: Math.max(24, scaleMeters.pixels),
                    backgroundColor: colors.textSecondary,
                  },
                ]}
              />
              <View
                style={[
                  styles.scaleTick,
                  { backgroundColor: colors.textSecondary },
                ]}
              />
            </View>
            <Text
              style={[
                typography.caption,
                tabularNums,
                { color: colors.textMuted, fontSize: 10 },
              ]}
            >
              {scaleMeters.meters} m
            </Text>
          </View>

          <View
            style={[
              styles.compass,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Compass size={15} color={colors.critical} strokeWidth={2.2} />
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, fontSize: 9, fontWeight: '800' },
              ]}
            >
              N
            </Text>
          </View>
        </View>
      </View>

      {!latest ? (
        <View pointerEvents="none" style={styles.emptyState}>
          <View
            style={[
              styles.emptyBadge,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <MapPin size={16} color={colors.primaryText} />
            <Text style={[typography.caption, { color: colors.text }]}>
              Waiting for the first Find My beacon…
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  locationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  badgeIcon: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlStack: {
    gap: spacing.sm,
    alignItems: 'center',
  },
  controlGroup: {
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  controlButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleBadge: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    alignItems: 'flex-start',
    gap: 3,
  },
  scaleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 0,
  },
  scaleRule: {
    height: 2,
    minWidth: 24,
  },
  scaleTick: {
    width: 2,
    height: 7,
  },
  compass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  emptyState: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
});
