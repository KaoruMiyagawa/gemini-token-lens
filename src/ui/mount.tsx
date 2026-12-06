import { createRoot } from 'react-dom/client';
import { WidgetApp } from './WidgetApp';
import type { MountWidgetStore, PushWidgetStore } from './storeAdapter';
import { WIDGET_STYLES } from './styles';

export type { MountWidgetStore, PushWidgetStore };

export function mountWidget(shadowRoot: ShadowRoot, store: MountWidgetStore) {
  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-gtl-styles', '');
  styleEl.textContent = WIDGET_STYLES;

  const container = document.createElement('div');
  container.setAttribute('data-gtl-mount', '');

  shadowRoot.append(styleEl, container);

  const root = createRoot(container);
  root.render(<WidgetApp store={store} shadowRoot={shadowRoot} />);

  return () => {
    root.unmount();
    container.remove();
    styleEl.remove();
  };
}
