import { describe, expect, it } from 'vitest';
import {
  BUDGET_LABELS,
  PROJECT_TYPE_LABELS,
  formatBudget,
  shortReference,
} from './requestStatus';

describe('formatBudget', () => {
  it('shows the range label', () => {
    expect(formatBudget('50k_100k', null)).toBe('₱50,000 to ₱100,000');
  });

  it('shows a dash for a draft with no budget yet', () => {
    expect(formatBudget(null, null)).toBe('—');
  });

  it('adds the exact amount when the client typed one', () => {
    expect(formatBudget('50k_100k', 80000)).toBe('₱50,000 to ₱100,000 (₱80,000)');
  });
});

describe('BUDGET_LABELS', () => {
  it('has exactly one label for every budget range the backend can send', () => {
    // Same list as the backend (backend-dashboard-design.md section 1).
    expect(BUDGET_LABELS).toEqual({
      under_10k: 'Under ₱10,000',
      '10k_25k': '₱10,000 to ₱25,000',
      '25k_50k': '₱25,000 to ₱50,000',
      '50k_100k': '₱50,000 to ₱100,000',
      above_100k: 'Above ₱100,000',
      custom: 'Custom amount',
      not_sure: 'Not sure yet',
    });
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
