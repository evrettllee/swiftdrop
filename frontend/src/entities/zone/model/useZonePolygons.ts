import { useCallback, useEffect, useRef, useState } from 'react';
import { runLimited } from '@/shared/lib/async';
import { getManagerZone, type ManagerZone } from '@/shared/staff-api';
import { POLYGON_LOAD_LIMIT } from '../config/zones';
import { type PolygonCache, zoneCacheKey, zonesToLoad } from '../lib/polygon-cache';
import { toRing } from '../lib/zone-ring';

const NO_ZONES: readonly ManagerZone[] = [];

function withoutKey(source: ReadonlySet<string>, key: string): ReadonlySet<string> {
  if (!source.has(key)) {
    return source;
  }

  const next = new Set(source);
  next.delete(key);

  return next;
}

function startPolygonBatch(
  toLoad: readonly ManagerZone[],
  knownKeys: Set<string>,
  onLoaded: (key: string, polygon: Parameters<typeof toRing>[0]) => void,
  onFailed: (key: string) => void,
): () => void {
  const keys = toLoad.map(zoneCacheKey);
  const settled = new Set<string>();
  keys.forEach((key) => knownKeys.add(key));
  const controller = new AbortController();
  const tasks = toLoad.map((zone) => (signal: AbortSignal) => getManagerZone(zone.id, { signal }));

  void runLimited(tasks, POLYGON_LOAD_LIMIT, controller.signal, (index, result) => {
    const key = keys[index];
    settled.add(key);

    if (result.ok) {
      onLoaded(key, result.value.polygon);
    } else {
      onFailed(key);
    }
  });

  return () => {
    controller.abort();
    keys.filter((key) => !settled.has(key)).forEach((key) => knownKeys.delete(key));
  };
}

export function useZonePolygons(zones: readonly ManagerZone[] | null) {
  const list = zones ?? NO_ZONES;
  const [cache, setCache] = useState<PolygonCache>(() => new Map());
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const [attempt, setAttempt] = useState(0);
  const known = useRef(new Set<string>());
  const failedRef = useRef(new Set<string>());

  useEffect(() => {
    const toLoad = zonesToLoad(list, known.current);

    if (toLoad.length === 0) {
      return undefined;
    }

    return startPolygonBatch(
      toLoad,
      known.current,
      (key, polygon) => {
        failedRef.current.delete(key);
        setCache((previous) => new Map(previous).set(key, toRing(polygon)));
        setFailed((previous) => withoutKey(previous, key));
      },
      (key) => {
        failedRef.current.add(key);
        setFailed((previous) => new Set(previous).add(key));
      },
    );
  }, [list, attempt]);

  const retry = useCallback(() => {
    if (failedRef.current.size === 0) {
      return;
    }

    failedRef.current.forEach((key) => known.current.delete(key));
    failedRef.current.clear();
    setFailed(new Set());
    setAttempt((current) => current + 1);
  }, []);

  return {
    cache,
    isSettled: list.every(
      (zone) => cache.has(zoneCacheKey(zone)) || failed.has(zoneCacheKey(zone)),
    ),
    hasFailed: list.some((zone) => failed.has(zoneCacheKey(zone))),
    retry,
  };
}
