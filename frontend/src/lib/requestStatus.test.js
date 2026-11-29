import { describe, expect, it } from 'vitest';
import {
  PROJECT_TYPE_LABELS,
  formatBudget,
  shortReference,
} from './requestStatus';

describe('formatBudget', () => {
  it('shows the range label', () => {
    expect(formatBudget('50k_100k', null)).toBe('₱50k–100k');
  });

  it('adds the exact amount when the client typed one', () => {
    expect(formatBudget('50k_100k', 80000)).toBe('₱50k–100k (₱80,000)');
  });
});

describe('shortReference', () => {
  it('is the first 8 characters of the id, in capitals', () => {
    expect(shortReference('3f2a9c1e-7b4d-4a11-9f00-1234567890ab')).toBe(
      '3F2A9C1E',
    );
  });
});

describe('PROJECT_TYPE_LABELS', () => {
  it('has a label for every project type the backend can send', () => {
    // Same list as the backend (backend-dashboard-design.md section 1).
    const types = [
      'website',
      'web_app',
      'mobile_app',
      'automation',
      'ui_ux',
      'maintenance',
      'api',
      'other',
      'not_sure',
    ];
    types.forEach((type) => expect(PROJECT_TYPE_LABELS[type]).toBeTruthy());
  });
});
