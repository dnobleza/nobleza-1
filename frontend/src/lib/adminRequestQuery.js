// The admin list keeps its filters in the address bar. Anyone can type anything
// there, so it is cleaned before it reaches the page or the backend, which
// answers 400 to values and parameters it does not know.
import { STATUS_LABELS } from './requestStatus';

export const MAX_SEARCH = 100;
const MAX_PAGE = 10000;

// searchParams is the "?status=quoted&page=2" part of the address.
export function readListQuery(searchParams) {
  const status = searchParams.get('status') ?? '';
  const search = (searchParams.get('search') ?? '')
    .replaceAll('\0', '')
    .trim()
    .slice(0, MAX_SEARCH)
    // Cutting can split an emoji in half; this repairs the broken half.
    .toWellFormed();
  const pageText = searchParams.get('page') ?? '';
  // /^\d+$/ means "only digits".
  const page = /^\d+$/.test(pageText) ? Number(pageText) : 1;

  return {
    // Object.hasOwn: is this one of the status names in the table?
    status: Object.hasOwn(STATUS_LABELS, status) ? status : '',
    search,
    page: page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

// Builds the query text from the cleaned values. Used for both the address bar
// and the API call, so only these three names can ever be sent.
export function toApiQuery({ status, search, page }) {
  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (search) query.set('search', search);
  if (page > 1) query.set('page', page);
  return query.toString();
}
