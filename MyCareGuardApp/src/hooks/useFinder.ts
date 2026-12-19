import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { HaystackService } from '../services/HaystackService';
import type {
  AppSettings,
  ConnectionTestResult,
  FinderState,
  HaystackFetchResult,
  LocationReport,
  LocationSource,
} from '../types';

export interface FinderController {
  state: FinderState;
  refresh: () => Promise<HaystackFetchResult | null>;
  testConnection: () => Promise<ConnectionTestResult>;
  reset: () => void;
}

export function useFinder(
  settings: AppSettings,
  hydrated: boolean,
): FinderController {
  const [service] = useState(() => new HaystackService());

  const [latest, setLatest] = useState<LocationReport | null>(null);
  const [reports, setReports] = useState<LocationReport[]>([]);
  const [source, setSource] = useState<LocationSource>('idle');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const latestRef = useRef<LocationReport | null>(null);
  const requestSequence = useRef(0);

  useEffect(() => {
    service.configure({
      endpoint: settings.haystackEndpoint,
      accessoryId: settings.haystackAccessoryId,
      apiKey: settings.haystackApiKey,
      advertisementKey: settings.haystackAdvertisementKey,
      privateKey: settings.haystackPrivateKey,
      wearerId: settings.wearerId,
    });
  }, [
    service,
    settings.haystackEndpoint,
    settings.haystackAccessoryId,
    settings.haystackApiKey,
    settings.haystackAdvertisementKey,
    settings.haystackPrivateKey,
    settings.wearerId,
  ]);

  const reset = useCallback(() => {
    latestRef.current = null;
    requestSequence.current += 1;
    setLatest(null);
    setReports([]);
    setSource('idle');
    setLastFetchedAt(null);
    setLatencyMs(null);
    setError(null);
    setLoading(false);
    setRefreshing(false);
  }, []);

  const fetchOnce = useCallback(
    async (kind: 'auto' | 'refresh'): Promise<HaystackFetchResult | null> => {
      if (!hydrated) {
        return null;
      }

      const requestId = requestSequence.current + 1;
      requestSequence.current = requestId;

      if (kind === 'refresh') {
        setRefreshing(true);
      } else if (!latestRef.current) {
        setLoading(true);
      }

      try {
        const result = await service.fetchReports();
        if (requestId !== requestSequence.current) {
          return result;
        }

        const sorted = [...result.reports].sort(
          (a, b) => b.timestamp - a.timestamp,
        );
        const nextLatest = sorted[0] ?? null;

        latestRef.current = nextLatest;
        setReports(sorted);
        setLatest(nextLatest);
        setSource(result.source);
        setLastFetchedAt(result.fetchedAt);
        setLatencyMs(result.latencyMs);
        setError(result.error ?? null);
        return result;
      } catch (fetchError) {
        if (requestId === requestSequence.current) {
          const fallback = service.getMockReports();
          const sorted = [...fallback].sort(
            (a, b) => b.timestamp - a.timestamp,
          );
          latestRef.current = sorted[0] ?? null;
          setReports(sorted);
          setLatest(sorted[0] ?? null);
          setSource('mock');
          setLastFetchedAt(Date.now());
          setLatencyMs(null);
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : 'Unable to refresh location reports.',
          );
        }
        return null;
      } finally {
        if (requestId === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [hydrated, service],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    const timeout = setTimeout(() => {
      void fetchOnce('auto');
    }, 350);

    return () => {
      clearTimeout(timeout);
    };
  }, [
    hydrated,
    fetchOnce,
    settings.haystackEndpoint,
    settings.haystackAccessoryId,
    settings.haystackApiKey,
    settings.haystackAdvertisementKey,
    settings.haystackPrivateKey,
    settings.wearerId,
  ]);

  const refresh = useCallback(() => fetchOnce('refresh'), [fetchOnce]);

  const testConnection = useCallback(async () => {
    service.configure({
      endpoint: settings.haystackEndpoint,
      accessoryId: settings.haystackAccessoryId,
      apiKey: settings.haystackApiKey,
      advertisementKey: settings.haystackAdvertisementKey,
      privateKey: settings.haystackPrivateKey,
      wearerId: settings.wearerId,
    });
    return service.testConnection();
  }, [
    service,
    settings.haystackEndpoint,
    settings.haystackAccessoryId,
    settings.haystackApiKey,
    settings.haystackAdvertisementKey,
    settings.haystackPrivateKey,
    settings.wearerId,
  ]);

  const breadcrumb = useMemo(
    () => [...reports].sort((a, b) => a.timestamp - b.timestamp),
    [reports],
  );

  const state = useMemo<FinderState>(
    () => ({
      latest,
      reports,
      breadcrumb,
      source,
      loading,
      refreshing,
      lastFetchedAt,
      latencyMs,
      error,
    }),
    [
      latest,
      reports,
      breadcrumb,
      source,
      loading,
      refreshing,
      lastFetchedAt,
      latencyMs,
      error,
    ],
  );

  return { state, refresh, testConnection, reset };
}
