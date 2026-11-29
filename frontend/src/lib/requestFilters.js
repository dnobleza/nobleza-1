// The status filter on "My requests". It works on the list we already loaded.

export const FILTERS = [
  { key: 'all', label: 'All' },
  {
    key: 'active',
    label: 'Active',
    statuses: ['submitted', 'in_review', 'quoted', 'in_progress'],
  },
  { key: 'completed', label: 'Completed', statuses: ['completed'] },
  { key: 'stopped', label: 'Stopped', statuses: ['cancelled', 'declined'] },
];

// Turns the "?filter=" text from the address into a filter we know.
export function readFilter(text) {
  return FILTERS.some((filter) => filter.key === text) ? text : 'all';
}

export function filterRequests(requests, key) {
  const filter = FILTERS.find((item) => item.key === key);
  // "all" has no list of statuses, so nothing is removed.
  if (!filter?.statuses) return requests;
  return requests.filter((request) => filter.statuses.includes(request.status));
}

// { all: 7, active: 4, ... }
export function countByFilter(requests) {
  // Object.fromEntries builds an object from a list of [name, value] pairs.
  return Object.fromEntries(
    FILTERS.map(({ key }) => [key, filterRequests(requests, key).length]),
  );
}
