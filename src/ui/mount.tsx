import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import type { WidgetStore } from '../core/widgetStore';

export function mountWidget(shadowRoot: ShadowRoot, store: WidgetStore) {
  const root = createRoot(shadowRoot);
  function Placeholder() {
    const { status } = useSyncExternalStore(store.subscribe, store.getSnapshot);
    return <output hidden data-capture-status={status.state} data-capture-code={status.state === 'error' ? status.code : undefined} />;
  }
  root.render(<Placeholder />);
  return () => root.unmount();
}
