import { request } from './api';

// GET /api/v1/dashboard/summary -> { counts, recentUpdates }
export function getSummary() {
  return request('/dashboard/summary');
}

// GET /api/v1/requests -> { requests }
export function listRequests({ limit, active }) {
  // URLSearchParams builds the "?limit=5&active=true" part for us.
  const query = new URLSearchParams({ limit });
  if (active) query.set('active', 'true');
  return request(`/requests?${query}`);
}

// GET /api/v1/requests/:id -> { request } (includes history)
export function getRequest(id) {
  return request(`/requests/${id}`);
}

// Everything the dashboard needs, in one answer.
export async function loadDashboard() {
  // Promise.all starts the three calls at the same time and waits for all of
  // them. If any one fails, the whole thing fails with that error.
  const [summary, list, activeList] = await Promise.all([
    getSummary(),
    listRequests({ limit: 5 }),
    listRequests({ limit: 1, active: true }),
  ]);

  // The featured project needs its history, and we only know its id now.
  let featured = null;
  const [newest] = activeList.requests; // undefined when the list is empty
  if (newest) {
    const detail = await getRequest(newest.id);
    featured = detail.request;
  }

  return { summary, requests: list.requests, featured };
}
