import { describe, expect, it } from 'vitest';
import { isSafeLink } from './links';

describe('isSafeLink', () => {
  it('accepts http and https links', () => {
    expect(isSafeLink('https://example.com/page')).toBe(true);
    expect(isSafeLink('http://example.com')).toBe(true);
  });

  it('refuses every other kind of address and plain text', () => {
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
    expect(isSafeLink('JavaScript:alert(1)')).toBe(false);
    expect(isSafeLink('data:text/html,hello')).toBe(false);
    expect(isSafeLink('ftp://example.com')).toBe(false);
    expect(isSafeLink('not a link')).toBe(false);
    expect(isSafeLink('/dashboard')).toBe(false);
  });
});
