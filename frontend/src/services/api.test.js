import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api';

// A pretend Response: only the parts request() reads.
function answer(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

// These lock in how the existing helper behaves.
describe('request', () => {
  beforeEach(() => {
    // stubGlobal swaps the real fetch for a fake one we control.
    vi.stubGlobal('fetch', vi.fn());
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('sends the token as a Bearer header', async () => {
    localStorage.setItem('codehaus_token', 'a-token');
    fetch.mockResolvedValue(answer(200, { ok: true }));

    await request('/dashboard/summary');

    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/dashboard/summary',
      expect.objectContaining({
        headers: { Authorization: 'Bearer a-token' },
      }),
    );
  });

  it("throws the backend's error message with the status", async () => {
    fetch.mockResolvedValue(answer(404, { error: 'Request not found' }));

    await expect(request('/requests/x')).rejects.toMatchObject({
      message: 'Request not found',
      status: 404,
    });
  });

  it('explains when the server cannot be reached', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(request('/requests')).rejects.toThrow(
      "Can't reach the server",
    );
  });
});
