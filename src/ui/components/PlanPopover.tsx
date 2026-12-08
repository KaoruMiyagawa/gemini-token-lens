import { useState, type FormEvent } from 'react';
import { PLAN_PRESETS } from '../format';
import { messages, type WidgetLanguage } from '../i18n';

interface PlanPopoverProps {
  currentLimit: number | null;
  currentMonthlyUsd: number | null;
  onSelectPlan: (limit: number, monthlyUsd: number) => void;
  onClose: () => void;
  lang?: WidgetLanguage;
}

export function PlanPopover({
  currentLimit,
  currentMonthlyUsd,
  onSelectPlan,
  onClose,
  lang = 'zh',
}: PlanPopoverProps) {
  const copy = messages[lang];
  const [limitInput, setLimitInput] = useState(
    currentLimit ? String(Math.round(currentLimit / 1000)) : '1000',
  );
  const [usdInput, setUsdInput] = useState(
    currentMonthlyUsd !== null ? String(currentMonthlyUsd) : '20',
  );

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedLimitK = Number(limitInput);
    const parsedUsd = Number(usdInput);
    if (!Number.isFinite(parsedLimitK) || parsedLimitK <= 0) return;
    if (!Number.isFinite(parsedUsd) || parsedUsd < 0) return;
    onSelectPlan(Math.round(parsedLimitK * 1000), parsedUsd);
    onClose();
  };

  return (
    <div className="gtl-plan-drawer" role="region" aria-label={copy.contextPlan}>
      <div className="gtl-preset-grid">
        {PLAN_PRESETS.map((preset) => {
          const active =
            currentMonthlyUsd !== null &&
            Math.abs(currentMonthlyUsd - preset.monthlyUsd) < 0.01 &&
            (currentLimit === null || currentLimit === preset.contextLimit);
          return (
            <button
              key={preset.id}
              type="button"
              className="gtl-preset-chip"
              data-active={active}
              onClick={() => {
                onSelectPlan(preset.contextLimit, preset.monthlyUsd);
                onClose();
              }}
            >
              <span className="gtl-preset-name">{preset.id === 'free' ? copy.free : preset.label}</span>
              <span className="gtl-preset-meta">{preset.note}</span>
            </button>
          );
        })}
      </div>

      <form className="gtl-custom-plan" onSubmit={handleCustomSubmit}>
        <div className="gtl-field">
          <label htmlFor="gtl-limit-k">{copy.limitField}</label>
          <input
            id="gtl-limit-k"
            className="gtl-input"
            type="number"
            min={1}
            step={1}
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
          />
        </div>
        <div className="gtl-field">
          <label htmlFor="gtl-usd-month">{copy.monthlyFee}</label>
          <input
            id="gtl-usd-month"
            className="gtl-input"
            type="number"
            min={0}
            step={0.01}
            value={usdInput}
            onChange={(e) => setUsdInput(e.target.value)}
          />
        </div>
        <button type="submit" className="gtl-apply-btn">
          {copy.apply}
        </button>
      </form>
    </div>
  );
}
