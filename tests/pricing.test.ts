import { describe, expect, it } from 'vitest';
import { calculateBreakEvenUsd, calculateTurnCostUsd } from '../src/core/pricing';

describe('Gemini API equivalent pricing', () => {
  it.each([
    ['gemini-2.5-flash', 100_000, 0.155],
    ['gemini-2.5-pro', 200_000, 0.75],
    ['gemini-2.5-pro', 200_001, 1.2500025],
    ['models/gemini-3.1-pro-preview', 200_000, 1],
    ['gemini-3.5-flash-lite', 100_000, 0.155],
    ['gemini-4-carbon', 100_000, 1.40],
    ['gemini-4-neon', 100_000, 1.05],
    ['gemini-4-hydrogen', 100_000, 0.525],
  ])('prices %s with a %i-token prompt', (model, inputTokens, expected) => {
    expect(calculateTurnCostUsd({ model, inputTokens, thinkingTokens: 25_000, outputTokens: 25_000, timestamp: Date.UTC(2026, 11, 6) })).toBeCloseTo(expected, 10);
  });

  it('applies the published 3.8 Flash price change to new turns only', () => {
    const counts = { model: 'gemini-3.8-flash', inputTokens: 100_000, thinkingTokens: 25_000, outputTokens: 25_000 };
    expect(calculateTurnCostUsd({ ...counts, timestamp: Date.UTC(2026, 11, 31, 23, 59) })).toBeCloseTo(0.2625, 10);
    expect(calculateTurnCostUsd({ ...counts, timestamp: Date.UTC(2027, 0, 1) })).toBeCloseTo(0.525, 10);
  });

  it('rejects unknown and experimental unpriced models', () => {
    const counts = { inputTokens: 100, thinkingTokens: 0, outputTokens: 10, timestamp: Date.UTC(2026, 11, 6) };
    for (const model of ['gemini-example', 'gemini-2.0-flash-thinking-exp', 'gemini-2.5-pro-preview-unknown']) {
      expect(() => calculateTurnCostUsd({ ...counts, model })).toThrow(/published.*rate/i);
    }
  });

  it('calculates USD still required to break even for a configured monthly fee', () => {
    expect(calculateBreakEvenUsd(8.5, 20)).toBe(11.5);
    expect(calculateBreakEvenUsd(23, 20)).toBe(0);
    expect(calculateBreakEvenUsd(5, null)).toBeNull();
  });
});
