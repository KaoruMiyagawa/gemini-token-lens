import { describe, expect, it } from 'vitest';
import { estimateVisibleTokens } from '../src/core/localEstimator';

describe('estimateVisibleTokens', () => {
  it('returns zero for blank text', () => {
    expect(estimateVisibleTokens('\n \t\u00a0')).toBe(0);
  });

  it('counts short Chinese text at roughly one token per character', () => {
    expect(estimateVisibleTokens('你好，世界！')).toBe(6);
  });

  it('counts both kana and Hangul syllables', () => {
    expect(estimateVisibleTokens('かなカナ한글')).toBe(6);
  });

  it('counts English words and splits longer numbers', () => {
    expect(estimateVisibleTokens('Hello world')).toBe(2);
    expect(estimateVisibleTokens('123456')).toBe(2);
    expect(estimateVisibleTokens('Internationalization')).toBeGreaterThan(3);
  });

  it('counts both scripts when words are adjacent to CJK text', () => {
    expect(estimateVisibleTokens('Gemini你好2026')).toBeGreaterThanOrEqual(5);
  });

  it('accounts for symbol density in code', () => {
    const code = 'if (x[0] !== 5) { x++; }';
    const prose = 'This is a short message';
    expect(estimateVisibleTokens(code)).toBeGreaterThan(estimateVisibleTokens(prose) * 2);
  });
});
