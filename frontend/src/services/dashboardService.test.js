import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api';
import { loadDashboard } from './dashboardService';

// Fake the API helper, so we only test which calls are made and how the
// answers are combined.
vi.mock('./api', () => ({ request: vi.fn() }));

const SUMMARY = { counts: { total: 1 }, recentUpdates: [] };
const LIST = [{ id: 'r-1' }, { id: 'r-2' }];

// Makes the fake request() answer by path. "active" is the list of active
// requests the backend would return.
function backend(active) {
  request.mockImplementation(async (path) => {
    if (path === '/dashboard/summary') return SUMMARY;
    if (path === '/requests?limit=5') return { requests: LIST };
    if (path === '/requests?limit=1&active=true') return { requests: active };
    if (path === '/requests/r-2') return { request: { id: 'r-2', history: [] } };
    throw new Error(`Unexpected path ${path}`);
  });
}

describe('loadDashboard', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('combines the summary, the list and the featured request', async () => {
    backend([{ id: 'r-2' }]);

    await expect(loadDashboard()).resolves.toEqual({
      summary: SUMMARY,
      requests: LIST,
      featured: { id: 'r-2', history: [] },
    });
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      '/dashboard/summary',
      '/requests?limit=5',
      '/requests?limit=1&active=true',
      '/requests/r-2',
    ]);
  });

  it('has no featured request when nothing is active', async () => {
    backend([]);

    const data = await loadDashboard();

    expect(data.featured).toBeNull();
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('fails with the message of the call that failed', async () => {
    backend([]);
    request.mockRejectedValueOnce(new Error('Database is down'));

    await expect(loadDashboard()).rejects.toThrow('Database is down');
  });
});
