// The four admin endpoints. request() adds the token and turns errors into
// Error objects with a "status" number.
import { request } from './api';

// query is the text after "?", already cleaned by toApiQuery.
export function listAdminRequests(query) {
  return request(`/admin/requests${query ? `?${query}` : ''}`);
}

// encodeURIComponent keeps characters such as "?" or "/" from changing the path.
const path = (id) => `/admin/requests/${encodeURIComponent(id)}`;

export function getAdminRequest(id) {
  return request(path(id));
}

// A blank note is left out, so the history row has no note.
export function changeRequestStatus(id, status, note) {
  const body = { status };
  if (note.trim()) body.note = note.trim();
  return request(`${path(id)}/status`, { method: 'PATCH', body });
}

// An empty string clears the notes.
export function saveAdminNotes(id, adminNotes) {
  return request(`${path(id)}/notes`, {
    method: 'PATCH',
    body: { adminNotes },
  });
}
