import { describe, expect, it, vi } from 'vitest';
import { formatLongDate, formatRelative, formatShortDate } from './dates';

// Pretend this computer is in UTC. Without this, the tests would pass by
// accident on a computer that is already set to Manila time.
// vi.hoisted runs before the imports above.
vi.hoisted(() => {
  vi.stubEnv('TZ', 'UTC');
});

// 17:00 UTC on Nov 12 is already 1:00 AM on Nov 13 in Manila (UTC+8).
const AFTER_MANILA_MIDNIGHT = '2026-11-12T17:00:00Z';

describe('dates (Asia/Manila)', () => {
  it('shows the Manila calendar day', () => {
    expect(formatShortDate(AFTER_MANILA_MIDNIGHT)).toBe('Nov 13');
    expect(formatLongDate(AFTER_MANILA_MIDNIGHT)).toBe('Nov 13, 2026');
  });

  it('counts relative days by the Manila calendar', () => {
    // 11:00 PM Nov 12 in Manila, seen from 1:00 AM Nov 13 in Manila.
    expect(
      formatRelative('2026-11-12T15:00:00Z', new Date(AFTER_MANILA_MIDNIGHT)),
    ).toBe('yesterday');
  });
});
