import type { WidgetSnapshot } from '../contracts/usage';
import type { BackupMergeResult } from './storage';

export interface WidgetStore {
  getSnapshot(): WidgetSnapshot;
  subscribe(listener: () => void): () => void;
  setSubscriptionMonthlyUsd(value: number | null): Promise<void>;
  refreshQuota?: () => Promise<void>;
  exportBackup?: () => Promise<string>;
  importBackup?: (rawJson: string) => Promise<BackupMergeResult>;
}

export function createWidgetStore(
  initial: WidgetSnapshot,
  setSubscriptionMonthlyUsd: WidgetStore['setSubscriptionMonthlyUsd'],
  refreshQuota?: WidgetStore['refreshQuota'],
  backup?: Pick<Required<WidgetStore>, 'exportBackup' | 'importBackup'>,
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
    ...backup,
  };
  return {
    store,
    publish(next: WidgetSnapshot) {
      snapshot = next;
      for (const listener of listeners) listener();
    },
  };
}
