import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArcGauge } from '../src/ui/components/ArcGauge';
import { BurnChart } from '../src/ui/components/BurnChart';
import { PlanPopover } from '../src/ui/components/PlanPopover';
import * as i18n from '../src/ui/i18n';

const rolling5h = {
  windowHours: 5 as const,
  totalTokens: 0,
  totalCostUsd: 0,
  buckets: [],
};

describe('widget language', () => {
  it('honors explicit choices and resolves the browser locale for Auto', () => {
    expect(i18n.resolveWidgetLanguage('auto', 'zh-Hant-TW')).toBe('zh');
    expect(i18n.resolveWidgetLanguage('auto', 'en-US')).toBe('en');
    expect(i18n.resolveWidgetLanguage('auto', 'fr-FR')).toBe('en');
    expect(i18n.resolveWidgetLanguage('zh', 'en-US')).toBe('zh');
    expect(i18n.resolveWidgetLanguage('en', 'zh-CN')).toBe('en');
  });

  it('keeps the arc pace styling independent of its localized label', () => {
    const props = {
      title: '5h quota',
      windowHours: 5 as const,
      quota: { percentUsed: 1, resetAt: Date.now() + 3_600_000 },
      rolling: rolling5h,
    };
    const english = renderToStaticMarkup(createElement(ArcGauge, { ...props, lang: 'en' }));
    const chinese = renderToStaticMarkup(createElement(ArcGauge, { ...props, lang: 'zh' }));

    expect(english).toContain('aria-label="5h quota: 1% used"');
    expect(english).toContain('data-pace="ample">Ample');
    expect(chinese).toContain('data-pace="ample">充裕');
  });

  it('localizes chart labels and plan fields', () => {
    const chart = renderToStaticMarkup(createElement(BurnChart, {
      rolling5h,
      rolling7d: { ...rolling5h, windowHours: 168 },
      lang: 'en',
    }));
    const plan = renderToStaticMarkup(createElement(PlanPopover, {
      currentLimit: null,
      currentMonthlyUsd: null,
      onSelectPlan: () => {},
      onClose: () => {},
      lang: 'en',
    }));

    expect(chart).toContain('aria-label="5h token burn trend"');
    expect(plan).toContain('Monthly (USD)');
  });
});
