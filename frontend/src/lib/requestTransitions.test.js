import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { ADMIN_TRANSITIONS, adminNextStatuses } from './requestTransitions';

// The backend file is CommonJS. createRequire gives this file a require().
const require = createRequire(import.meta.url);
const backend = require('../../../backend/src/utils/requestTransitions.js');

describe('requestTransitions', () => {
  it('is the same table the backend enforces', () => {
    expect(ADMIN_TRANSITIONS).toEqual(backend.ADMIN_TRANSITIONS);
  });

  it.each([
    ['submitted', ['in_review', 'declined']],
    ['in_review', ['quoted', 'declined']],
    ['quoted', ['in_progress', 'declined']],
    ['in_progress', ['completed']],
    ['completed', []],
    ['cancelled', []],
    ['declined', []],
    ['draft', []],
  ])('from %s allows %j', (from, next) => {
    expect(adminNextStatuses(from)).toEqual(next);
  });
});
