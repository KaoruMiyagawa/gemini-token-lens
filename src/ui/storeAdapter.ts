import { useEffect, useState } from 'react';
import type { WidgetSnapshot } from '../contracts/usage';
import type { WidgetStore } from '../core/widgetStore';

export interface PushWidgetStore extends Pick<WidgetStore, 'refreshQuota' | 'exportBackup' | 'importBackup'> {
  subscribe: (cb: (s: WidgetSnapshot) => void) => () => void;
  setPlan: (limit: number, monthlyUsd: number) => void;
}

export type MountWidgetStore = WidgetStore | PushWidgetStore;

const EMPTY_SNAPSHOT: WidgetSnapshot = {
  platform: 'gemini',
  subscriptionMonthlyUsd: null,
  status: { state: 'idle' },
  conversation: null,
  rolling5h: { windowHours: 5, totalTokens: 0, totalCostUsd: 0, buckets: [] },
  rolling7d: { windowHours: 168, totalTokens: 0, totalCostUsd: 0, buckets: [] },
  monthToDateCostUsd: 0,
  monthToDateTokens: 0,
  allTimeTokens: 0,
  allTimeCostUsd: 0,
  trackingSince: null,
  quota: null,
};

function isPullStore(store: MountWidgetStore): store is WidgetStore {
  return 'getSnapshot' in store && typeof store.getSnapshot === 'function';
}

export function useWidgetSnapshot(store: MountWidgetStore): WidgetSnapshot {
  const [snapshot, setSnapshot] = useState<WidgetSnapshot>(() =>
    isPullStore(store) ? store.getSnapshot() : EMPTY_SNAPSHOT,
  );

  useEffect(() => {
    if (isPullStore(store)) {
      setSnapshot(store.getSnapshot());
      return store.subscribe(() => {
        setSnapshot(store.getSnapshot());
      });
    }

    return store.subscribe((next) => {
      setSnapshot(next);
    });
  }, [store]);

  return snapshot;
}

export function applyPlanUpdate(
  store: MountWidgetStore,
  limit: number,
  monthlyUsd: number,
): void {
  if ('setPlan' in store && typeof store.setPlan === 'function') {
    store.setPlan(limit, monthlyUsd);
    return;
  }
  if (
    'setSubscriptionMonthlyUsd' in store &&
    typeof store.setSubscriptionMonthlyUsd === 'function'
  ) {
    void store.setSubscriptionMonthlyUsd(monthlyUsd).catch(() => {
      // Errors are surfaced through store status snapshots.
    });
  }
}

export function canRefreshQuota(store: MountWidgetStore): boolean {
  return 'refreshQuota' in store && typeof store.refreshQuota === 'function';
}

export async function triggerQuotaRefresh(
  store: MountWidgetStore,
): Promise<boolean> {
  if (!('refreshQuota' in store) || typeof store.refreshQuota !== 'function') {
    return false;
  }
  try {
    await store.refreshQuota();
    return true;
  } catch {
    return false;
  }
}
