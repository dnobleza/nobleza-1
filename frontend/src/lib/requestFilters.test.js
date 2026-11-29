import { describe, expect, it } from 'vitest';
import { countByFilter, filterRequests, readFilter } from './requestFilters';

const LIST = [
  'submitted',
  'in_review',
  'quoted',
  'in_progress',
  'completed',
  'cancelled',
  'declined',
].map((status) => ({ id: status, status }));

const ids = (key) => filterRequests(LIST, key).map((request) => request.id);

describe('filterRequests', () => {
  it('keeps everything for "all"', () => {
    expect(filterRequests(LIST, 'all')).toHaveLength(7);
  });

  it('keeps the four unfinished statuses for "active"', () => {
    expect(ids('active')).toEqual([
      'submitted',
      'in_review',
      'quoted',
      'in_progress',
    ]);
  });

  it('keeps completed requests for "completed"', () => {
    expect(ids('completed')).toEqual(['completed']);
  });

  it('keeps cancelled and declined requests for "stopped"', () => {
    expect(ids('stopped')).toEqual(['cancelled', 'declined']);
  });
});

describe('readFilter', () => {
  it('accepts a known filter and falls back to "all"', () => {
    expect(readFilter('stopped')).toBe('stopped');
    expect(readFilter('nonsense')).toBe('all');
    expect(readFilter(null)).toBe('all');
  });
});

describe('countByFilter', () => {
  it('counts each group', () => {
    expect(countByFilter(LIST)).toEqual({
      all: 7,
      active: 4,
      completed: 1,
      stopped: 2,
    });
  });
});
