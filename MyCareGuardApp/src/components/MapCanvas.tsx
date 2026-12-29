import {
  Compass,
  Crosshair,
  MapPin,
  Minus,
  Plus,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, G, Polyline } from 'react-native-svg';

import { HAYSTACK_TRAIL_HOURS } from '../constants';
import { useApp } from '../context/AppContext';
import { radius, spacing, tabularNums, typography } from '../theme';
import type { GeoPoint, LocationReport } from '../types';
import { formatCoordinates } from '../utils/format';
import { clamp, offsetGeoPoint } from '../utils/geo';
import {
  geoBounds,
  latToWorldY,
  lngToWorldX,
  metersPerPixel,
  TILE_SIZE,
  tileUrl,
  worldXToLng,
  worldYToLat,
  worldSize,
} from '../utils/mapTiles';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface MapCanvasProps {
  latest: LocationReport | null;
  breadcrumb: LocationReport[];
  geofenceCenter: GeoPoint;
  geofenceRadius: number;
  style?: StyleProp<ViewStyle>;
}

function chooseScaleMeters(metersPerPx: number): { meters: number; pixels: number } {
  const options = [10, 20, 50, 100, 200, 500, 1000, 2000];
  let meters = options[0];
  for (const option of options) {
    if (option / metersPerPx <= 96) {
      meters = option;
    }
  }
  return { meters, pixels: meters / metersPerPx };
}

export function MapCanvas({
  latest,
  breadcrumb,
  geofenceCenter,
  geofenceRadius,
  style,
}: MapCanvasProps) {
  const { theme, wearer } = useApp();
  const { colors, map, scheme } = theme;

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [center, setCenter] = useState<GeoPoint>(geofenceCenter);
  const [zoom, setZoom] = useState(16.5);

  const centerRef = useRef(center);
  centerRef.current = center;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panStart = useRef<{ x: number; y: number; zoom: number } | null>(null);
  const fittedKey = useRef('');

  const pulse = useRef(new Animated.Value(0)).current;
  const targetPulse = useRef(new Animated.Value(0)).current;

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

  const { width, height } = size;
  const ready = width > 0 && height > 0;
  // The location sheet floats over the lower part of the map.
  const sheetHeight = clamp(height * 0.44, 140, 320);
  const anchorX = width / 2;
  const anchorY = Math.max(60, (height - sheetHeight) / 2);

  const trailReports = useMemo(() => {
    const valid = breadcrumb.filter(
      (report) => Number.isFinite(report.lat) && Number.isFinite(report.lng),
    );
    const newest = valid.reduce(
      (max, report) => Math.max(max, report.timestamp),
      0,
    );
    const cutoff = newest - HAYSTACK_TRAIL_HOURS * 60 * 60 * 1000;
    const last24h = valid.filter((report) => report.timestamp >= cutoff);
    return last24h.length > 0 ? last24h : valid;
  }, [breadcrumb]);

  const fitToData = useCallback(() => {
    if (!ready) {
      return;
    }
    const points: GeoPoint[] = [
      geofenceCenter,
      offsetGeoPoint(geofenceCenter, -geofenceRadius, -geofenceRadius),
      offsetGeoPoint(geofenceCenter, geofenceRadius, geofenceRadius),
      ...trailReports.map((report) => ({
        latitude: report.lat,
        longitude: report.lng,
      })),
    ];
    if (latest) {
      points.push({ latitude: latest.lat, longitude: latest.lng });
    }

    const bounds = geoBounds(points);
    const referenceZoom = 16;
    const minX = lngToWorldX(bounds.minLng, referenceZoom);
    const maxX = lngToWorldX(bounds.maxLng, referenceZoom);
    const minY = latToWorldY(bounds.maxLat, referenceZoom);
    const maxY = latToWorldY(bounds.minLat, referenceZoom);

    const availableWidth = Math.max(80, width - 72);
    const availableHeight = Math.max(80, height - sheetHeight - 72);
    const spanX = Math.max(maxX - minX, 1);
    const spanY = Math.max(maxY - minY, 1);
    const rawZoom =
      referenceZoom +
      Math.log2(Math.min(availableWidth / spanX, availableHeight / spanY));
    const nextZoom = clamp(Math.round(rawZoom * 4) / 4, 12, 18.5);
    const factor = 2 ** (nextZoom - referenceZoom);

    setZoom(nextZoom);
    setCenter({
      latitude: worldYToLat(((minY + maxY) / 2) * factor, nextZoom),
      longitude: worldXToLng(((minX + maxX) / 2) * factor, nextZoom),
    });
  }, [
    ready,
    width,
    height,
    sheetHeight,
    geofenceCenter,
    geofenceRadius,
    trailReports,
    latest,
  ]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const key = `${wearer.id}:${trailReports.length > 0 || latest ? 'data' : 'empty'}`;
    if (fittedKey.current === key) {
      return;
    }
    fittedKey.current = key;
    fitToData();
  }, [ready, wearer.id, trailReports.length, latest, fitToData]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3,
        onPanResponderGrant: () => {
          panStart.current = {
            x: lngToWorldX(centerRef.current.longitude, zoomRef.current),
            y: latToWorldY(centerRef.current.latitude, zoomRef.current),
            zoom: zoomRef.current,
          };
        },
        onPanResponderMove: (_, gesture) => {
          const start = panStart.current;
          if (!start) {
            return;
          }
          const nextX = start.x - gesture.dx;
          const nextY = clamp(start.y - gesture.dy, 0, worldSize(start.zoom));
          setCenter({
            latitude: worldYToLat(nextY, start.zoom),
            longitude: worldXToLng(nextX, start.zoom),
          });
        },
        onPanResponderRelease: () => {
          panStart.current = null;
        },
        onPanResponderTerminate: () => {
          panStart.current = null;
        },
        onPanResponderTerminationRequest: () => true,
      }),
    [],
  );

  const project = useCallback(
    (point: GeoPoint): { x: number; y: number } => ({
      x: anchorX + lngToWorldX(point.longitude, zoom) - lngToWorldX(center.longitude, zoom),
      y: anchorY + latToWorldY(point.latitude, zoom) - latToWorldY(center.latitude, zoom),
    }),
    [anchorX, anchorY, zoom, center.longitude, center.latitude],
  );

  const tiles = useMemo(() => {
    if (!ready) {
      return [];
    }
    const tileZoom = clamp(Math.round(zoom), 10, 19);
    const factor = 2 ** (zoom - tileZoom);
    const tileSpan = TILE_SIZE * factor;
    const centerX = lngToWorldX(center.longitude, tileZoom);
    const centerY = latToWorldY(center.latitude, tileZoom);
    const tileCount = 2 ** tileZoom;

    const minTileX = Math.floor((centerX - anchorX / factor) / TILE_SIZE);
    const maxTileX = Math.floor((centerX + (width - anchorX) / factor) / TILE_SIZE);
    const minTileY = Math.max(
      0,
      Math.floor((centerY - anchorY / factor) / TILE_SIZE),
    );
    const maxTileY = Math.min(
      tileCount - 1,
      Math.floor((centerY + (height - anchorY) / factor) / TILE_SIZE),
    );

    const list: {
      key: string;
      uri: string;
      left: number;
      top: number;
      span: number;
    }[] = [];
    for (let tx = minTileX; tx <= maxTileX; tx += 1) {
      for (let ty = minTileY; ty <= maxTileY; ty += 1) {
        const wrappedX = ((tx % tileCount) + tileCount) % tileCount;
        list.push({
          key: `${tileZoom}/${wrappedX}/${ty}`,
          uri: tileUrl(tileZoom, wrappedX, ty),
          left: (tx * TILE_SIZE - centerX) * factor + anchorX,
          top: (ty * TILE_SIZE - centerY) * factor + anchorY,
          span: tileSpan + 0.6,
        });
      }
    }
    return list;
  }, [ready, zoom, center.longitude, center.latitude, width, height, anchorX, anchorY]);

  const trail = useMemo(
    () =>
      trailReports.map((report) => ({
        ...project({ latitude: report.lat, longitude: report.lng }),
        timestamp: report.timestamp,
      })),
    [trailReports, project],
  );
  const trailPoints = trail.map((point) => `${point.x},${point.y}`).join(' ');

  const latestPoint = latest
    ? project({ latitude: latest.lat, longitude: latest.lng })
    : null;
  const metersPerPx = metersPerPixel(center.latitude, zoom);
  const fenceCenter = project(geofenceCenter);
  const fenceRadius = geofenceRadius / metersPerPx;
  const accuracyRadius = latest
    ? clamp(latest.confidence / metersPerPx, 9, 220)
    : 0;
  const scale = chooseScaleMeters(metersPerPx);

  const zoomBy = (delta: number) => {
    setZoom((current) =>
      clamp(Math.round((current + delta) * 4) / 4, 12, 18.5),
    );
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
      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers}>
        {tiles.map((tile) => (
          <Image
            key={tile.key}
            source={{ uri: tile.uri }}
            resizeMode="stretch"
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: tile.left,
              top: tile.top,
              width: tile.span,
              height: tile.span,
            }}
          />
        ))}

        {/* OSM tiles are light-only; dim them in dark mode so overlays stay legible. */}
        {scheme === 'dark' ? (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(2, 6, 23, 0.62)' },
            ]}
          />
        ) : null}

        {ready ? (
          <Svg
            width={width}
            height={height}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          >
            <Circle
              cx={fenceCenter.x}
              cy={fenceCenter.y}
              r={fenceRadius}
              fill={colors.safe}
              fillOpacity={0.08}
              stroke={colors.safe}
              strokeOpacity={0.75}
              strokeWidth={1.6}
              strokeDasharray="6 6"
            />

            {trail.length > 1 ? (
              <G>
                <Polyline
                  points={trailPoints}
                  fill="none"
                  stroke={colors.surface}
                  strokeWidth={6}
                  strokeOpacity={0.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Polyline
                  points={trailPoints}
                  fill="none"
                  stroke={colors.primary}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </G>
            ) : null}

            {trail.map((point, index) =>
              index % 4 === 0 || index === trail.length - 1 ? (
                <Circle
                  key={`trail-dot-${index}`}
                  cx={point.x}
                  cy={point.y}
                  r={index === 0 ? 4 : index === trail.length - 1 ? 3.6 : 2.4}
                  fill={index === 0 ? colors.surface : colors.primary}
                  stroke={colors.primary}
                  strokeWidth={1.4}
                  fillOpacity={index === trail.length - 1 ? 1 : 0.85}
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
        ) : null}
      </View>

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
            <View style={[styles.badgeIcon, { backgroundColor: colors.primarySoft }]}>
              <MapPin size={13} color={colors.primaryText} strokeWidth={2.3} />
            </View>
            <View>
              <Text
                style={[
                  typography.micro,
                  { color: colors.textSubtle, fontSize: 8.5 },
                ]}
              >
                MAP CENTER
              </Text>
              <Text
                style={[
                  typography.caption,
                  tabularNums,
                  { color: colors.text, fontWeight: '700', fontSize: 11.5 },
                ]}
              >
                {formatCoordinates(center.latitude, center.longitude)}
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
                onPress={() => zoomBy(0.75)}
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
                onPress={() => zoomBy(-0.75)}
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
              accessibilityLabel="Fit the 24-hour trail and latest beacon"
              onPress={fitToData}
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

        <View style={styles.bottomRow}>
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
                    width: Math.max(24, scale.pixels),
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
              {scale.meters} m
            </Text>
          </View>

          <View
            style={[
              styles.attribution,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Text
              style={[
                typography.caption,
                { color: colors.textSubtle, fontSize: 8.5 },
              ]}
            >
              © OpenStreetMap contributors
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
    gap: spacing.sm,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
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
  attribution: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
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
