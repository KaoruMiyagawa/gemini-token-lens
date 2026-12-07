import type { WidgetSnapshot } from '../contracts/usage';

export interface WidgetStore {
  getSnapshot(): WidgetSnapshot;
  subscribe(listener: () => void): () => void;
  setSubscriptionMonthlyUsd(value: number | null): Promise<void>;
  refreshQuota?: () => Promise<void>;
}

export function createWidgetStore(
  initial: WidgetSnapshot,
  setSubscriptionMonthlyUsd: WidgetStore['setSubscriptionMonthlyUsd'],
  refreshQuota?: WidgetStore['refreshQuota'],
) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  const store: WidgetStore = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setSubscriptionMonthlyUsd,
    ...(refreshQuota && { refreshQuota }),
  };
  return {
    store,
    publish(next: WidgetSnapshot) {
      snapshot = next;
      for (const listener of listeners) listener();
    },
  };
}
