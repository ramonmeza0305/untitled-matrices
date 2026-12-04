import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MatrixItem } from '../types/raven';

export type PlateLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

const RETRY_DELAYS_MS = [400, 1200, 2500];
const CONCURRENCY_LIMIT = 4;

// Module-level memory cache (~927 KB total for all 60 plates) so cached Blob
// Object URLs persist across React re-renders and StrictMode mounts.
const cachedObjectUrls = new Map<string, string>();
const plateStatuses = new Map<string, PlateLoadStatus>();
const inFlightLoads = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function loadPlateWithRetry(
  item: MatrixItem,
  forceReload = false
): Promise<void> {
  if (!forceReload && cachedObjectUrls.has(item.id)) {
    if (plateStatuses.get(item.id) !== 'ready') {
      plateStatuses.set(item.id, 'ready');
      notifyListeners();
    }
    return;
  }

  const existingPromise = inFlightLoads.get(item.id);
  if (existingPromise) {
    return existingPromise;
  }

  if (forceReload) {
    const prevUrl = cachedObjectUrls.get(item.id);
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
      cachedObjectUrls.delete(item.id);
    }
  }

  plateStatuses.set(item.id, 'loading');
  notifyListeners();

  const task = (async () => {
    const maxAttempts = RETRY_DELAYS_MS.length + 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await fetch(item.imageUrl, {
          cache: attempt === 0 && !forceReload ? 'default' : 'no-store',
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        if (
          blob.size === 0 ||
          (blob.type && !blob.type.startsWith('image/'))
        ) {
          throw new Error('Respuesta de imagen inválida');
        }
        const objectUrl = URL.createObjectURL(blob);
        cachedObjectUrls.set(item.id, objectUrl);
        plateStatuses.set(item.id, 'ready');
        notifyListeners();
        return;
      } catch {
        if (attempt < RETRY_DELAYS_MS.length) {
          await sleep(RETRY_DELAYS_MS[attempt]);
        }
      }
    }

    plateStatuses.set(item.id, 'error');
    notifyListeners();
  })().finally(() => {
    inFlightLoads.delete(item.id);
  });

  inFlightLoads.set(item.id, task);
  return task;
}

export function usePlatePreloader(items: MatrixItem[], activeItemId: string) {
  const [version, setVersion] = useState(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const onUpdate = () => {
      if (mountedRef.current) {
        setVersion((v) => v + 1);
      }
    };
    listeners.add(onUpdate);
    return () => {
      mountedRef.current = false;
      listeners.delete(onUpdate);
    };
  }, []);

  // Prioritize active plate immediately whenever the user navigates
  useEffect(() => {
    const activeItem = items.find((it) => it.id === activeItemId);
    if (activeItem && !cachedObjectUrls.has(activeItem.id)) {
      void loadPlateWithRetry(activeItem);
    }
  }, [activeItemId, items]);

  // Preload all remaining plates in background using a bounded concurrency pool
  useEffect(() => {
    let cancelled = false;
    const activeIdx = Math.max(
      0,
      items.findIndex((it) => it.id === activeItemId)
    );
    const orderedQueue = [
      ...items.slice(activeIdx),
      ...items.slice(0, activeIdx),
    ].filter((it) => !cachedObjectUrls.has(it.id));

    if (orderedQueue.length === 0) return;

    let cursor = 0;
    const runWorker = async () => {
      while (!cancelled) {
        const nextIdx = cursor++;
        if (nextIdx >= orderedQueue.length) break;
        const item = orderedQueue[nextIdx];
        if (!cachedObjectUrls.has(item.id)) {
          await loadPlateWithRetry(item);
        }
      }
    };

    const workerCount = Math.min(CONCURRENCY_LIMIT, orderedQueue.length);
    for (let i = 0; i < workerCount; i++) {
      void runWorker();
    }

    return () => {
      cancelled = true;
    };
  }, [items, activeItemId]);

  const getPlateSrc = useCallback(
    (item: MatrixItem): string | null => {
      void version;
      return cachedObjectUrls.get(item.id) ?? null;
    },
    [version]
  );

  const getPlateStatus = useCallback(
    (itemId: string): PlateLoadStatus => {
      void version;
      if (cachedObjectUrls.has(itemId)) return 'ready';
      return plateStatuses.get(itemId) ?? 'loading';
    },
    [version]
  );

  const retryPlate = useCallback((item: MatrixItem) => {
    void loadPlateWithRetry(item, true);
  }, []);

  const loadedCount = useMemo(() => {
    void version;
    return items.filter((it) => cachedObjectUrls.has(it.id)).length;
  }, [items, version]);

  return {
    getPlateSrc,
    getPlateStatus,
    retryPlate,
    loadedCount,
    totalCount: items.length,
  };
}
