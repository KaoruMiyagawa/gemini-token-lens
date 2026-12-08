import { describe, expect, it } from 'vitest';
import {
  computePaybackSummary,
  formatBucketLabel,
  formatBucketShortTick,
  formatResetCountdown,
  formatSyncAge,
  formatTrackingSince,
  getErrorGuidance,
} from '../src/ui/format';

describe('localized widget formatting', () => {
  it('localizes the countdown without changing default Chinese formatting', () => {
    const now = 1_000_000;
    const resetAt = now + 26 * 3_600_000;

    expect(formatResetCountdown(resetAt, now, 'en')).toBe('Resets in 1d 2h');
    expect(formatResetCountdown(resetAt, now)).toBe('1天 2h 后重置');
    expect(formatResetCountdown(now, now, 'en')).toBe('Reset soon');
  });

  it('formats sync ages and tracking dates in English', () => {
    expect(formatSyncAge(0, 0, 'en')).toBe('Synced just now');
    expect(formatSyncAge(0, 7_200_000, 'en')).toBe('Synced 2h ago');
    expect(formatTrackingSince(new Date(2026, 11, 8).getTime(), 'en')).toBe(
      'Since 2026/12/08',
    );
  });

  it('uses compact localized day labels for the weekly chart', () => {
    const start = new Date(2026, 11, 8, 9).getTime();
    const end = new Date(2026, 11, 8, 10).getTime();

    expect(formatBucketLabel(start, end, 168, 'en')).toBe('Dec 8');
    expect(formatBucketShortTick(start, 168, 'en')).toBe('12/8');
    expect(formatBucketLabel(start, end, 168, 'zh')).toBe('12/8');
    expect(formatBucketLabel(start, end, 5, 'en')).toBe('09:00–10:00');
  });

  it('localizes error guidance and payback summaries', () => {
    expect(
      getErrorGuidance(
        { state: 'error', code: 'STORAGE_ERROR', message: 'raw detail' },
        'en',
      ).title,
    ).toBe('Local storage error');
    expect(computePaybackSummary(10, 20, 'en')).toEqual({
      state: 'in_progress',
      headline: '50% recovered · $10.00 to go',
      percent: 50,
    });
  });
});
