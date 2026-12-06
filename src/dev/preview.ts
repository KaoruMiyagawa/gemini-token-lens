import { aggregateRollingWindow, validateSubscriptionFee } from '../core/storage';
import { createWidgetStore } from '../core/widgetStore';
import { mountWidget } from '../ui/mount';

const host = document.querySelector('#gemini-token-lens');
if (!host) throw new Error('Shadow DOM preview host is missing');

const now = Date.now();
const { store, publish } = createWidgetStore({
  platform: 'gemini',
  subscriptionMonthlyUsd: null,
  status: { state: 'idle' },
  conversation: null,
  rolling5h: aggregateRollingWindow([], 5, now),
  rolling7d: aggregateRollingWindow([], 168, now),
  monthToDateCostUsd: 0,
  quota: null,
}, async value => {
  publish({ ...store.getSnapshot(), subscriptionMonthlyUsd: validateSubscriptionFee(value) });
});

mountWidget(host.attachShadow({ mode: 'open' }), store);
