import { describe, expect, it } from 'vitest';
import { PROJECT_TYPE_LABELS } from './requestStatus';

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
