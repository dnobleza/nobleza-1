import { StrictMode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RequireRole from '../components/RequireRole';
import AuthProvider from '../context/AuthProvider';
import { clearToken, getToken } from '../services/tokenStorage';
import AdminRequestsPage from './AdminRequestsPage';

vi.mock('../services/tokenStorage', () => ({
  getToken: vi.fn(),
  clearToken: vi.fn(),
}));

const NO_REQUESTS =
  "No requests yet. They'll appear here when clients submit them.";

const ITEM = {
  id: 'r-1',
  title: 'Booking app',
  projectType: 'web_app',
  budgetRange: '50k_100k',
  budgetPhp: null,
  status: 'in_review',
  createdAt: '2026-11-12T12:00:00Z',
  updatedAt: '2026-11-18T12:00:00Z',
  client: { id: 'c-1', name: 'Maria Santos', email: 'maria@example.com' },
};

const page = (items, extra) => ({
  items,
  page: 1,
  pageSize: 20,
  total: items.length,
  ...extra,
});

// What the pretend backend answers to the list call: [status, body].
let listAnswer;

function fakeFetch(url) {
  const [status, body] = url.endsWith('/auth/me')
    ? [200, { user: { name: 'Dan Nobleza', role: 'admin' } }]
    : listAnswer;
  return Promise.resolve({
    ok: status < 300,
    status,
    json: async () => body,
  });
}

// Every list address asked for, without the /api/v1 part.
const listCalls = () =>
  fetch.mock.calls
    .map(([url]) => url.replace('/api/v1', ''))
    .filter((url) => url.startsWith('/admin/requests'));
const lastCall = () => listCalls().at(-1);

// Shows the current address so tests can check it.
function Address() {
  return <p data-testid="address">{useLocation().search}</p>;
}
const address = () => screen.getByTestId('address').textContent;

function openList(query = '') {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[`/admin/requests${query}`]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<p>Login page</p>} />
            <Route element={<RequireRole role="admin" />}>
              <Route
                path="/admin/requests"
                element={
                  <>
                    <AdminRequestsPage />
                    <Address />
                  </>
                }
              />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </StrictMode>,
  );
  return userEvent.setup();
}

const findTable = () => screen.findByRole('table', { name: 'All requests' });

describe('AdminRequestsPage', () => {
  beforeEach(() => {
    let token = 'a-token';
    getToken.mockImplementation(() => token);
    clearToken.mockImplementation(() => {
      token = null;
    });
    listAnswer = [200, page([ITEM])];
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('shows the requests in a table', async () => {
    openList();
    const table = await findTable();
    const headers = within(table).getAllByRole('columnheader');

    expect(headers.map((header) => header.textContent)).toEqual([
      'Request',
      'Client',
      'Type',
      'Budget',
      'Status',
      'Updated',
      'Manage',
    ]);
    const row = within(table).getAllByRole('row')[1];
    for (const text of [
      'Booking app',
      'MS',
      'Maria Santos',
      'Web app',
      '₱50,000 to ₱100,000',
      'In review',
    ]) {
      expect(row).toHaveTextContent(text);
    }
    expect(
      within(row).getByRole('link', { name: 'Manage Booking app' }),
    ).toHaveAttribute('href', '/admin/requests/r-1');
    // The first call has no parameters at all.
    expect(lastCall()).toBe('/admin/requests');
  });

  it('shows a skeleton while loading', async () => {
    fetch.mockImplementation((url) =>
      url.endsWith('/auth/me') ? fakeFetch(url) : new Promise(() => {}),
    );
    openList();

    expect(await screen.findByText('Loading requests…')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('filters by status and goes back to page 1', async () => {
    listAnswer = [200, page([ITEM], { page: 2, total: 21 })];
    const user = openList('?page=2');
    await findTable();

    await user.click(screen.getByRole('button', { name: 'Quoted' }));

    await waitFor(() =>
      expect(lastCall()).toBe('/admin/requests?status=quoted'),
    );
    expect(address()).toBe('?status=quoted');
    expect(screen.getByRole('button', { name: 'Quoted' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('sends the search once, after typing stops', async () => {
    const user = openList();
    await findTable();

    await user.type(
      screen.getByRole('searchbox', { name: 'Search by title or client' }),
      'bakery',
    );

    await waitFor(() =>
      expect(lastCall()).toBe('/admin/requests?search=bakery'),
    );
    expect(address()).toBe('?search=bakery');
    // Never searched for "b", "ba", "bak"...
    const searches = listCalls().filter((url) => url.includes('search='));
    expect(new Set(searches)).toEqual(
      new Set(['/admin/requests?search=bakery']),
    );
  });

  it('keeps the filters from the address after a refresh', async () => {
    listAnswer = [200, page([ITEM], { page: 2, total: 21 })];
    openList('?status=in_review&search=app&page=2');
    await findTable();

    expect(lastCall()).toBe(
      '/admin/requests?status=in_review&search=app&page=2',
    );
    expect(screen.getByRole('searchbox')).toHaveValue('app');
    expect(screen.getByRole('button', { name: 'In review' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('never sends junk from the address to the backend', async () => {
    openList('?status=draft&foo=1&sort=zzz&page=-4&pageSize=999');
    await findTable();

    expect(new Set(listCalls())).toEqual(new Set(['/admin/requests']));
  });

  it('moves between pages using the numbers from the API', async () => {
    listAnswer = [200, page([ITEM], { page: 2, total: 45 })];
    const user = openList('?page=2');
    await findTable();
    expect(screen.getByText('Showing 21–40 of 45')).toBeInTheDocument();

    listAnswer = [200, page([ITEM], { page: 3, total: 45 })];
    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Showing 41–45 of 45')).toBeInTheDocument();
    expect(lastCall()).toBe('/admin/requests?page=3');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
  });

  it('has no previous page on page 1', async () => {
    listAnswer = [200, page([ITEM], { total: 45 })];
    openList();
    await findTable();

    expect(
      screen.getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled();
  });

  it('says so when there are no requests at all', async () => {
    listAnswer = [200, page([])];
    openList();

    expect(await screen.findByText(NO_REQUESTS)).toBeInTheDocument();
  });

  it('offers to clear filters that match nothing', async () => {
    listAnswer = [200, page([])];
    const user = openList('?status=quoted&search=zzz');
    expect(
      await screen.findByText('No requests match these filters.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(NO_REQUESTS)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByText(NO_REQUESTS)).toBeInTheDocument();
    expect(address()).toBe('');
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('offers page 1 when the page is past the end', async () => {
    listAnswer = [200, page([], { page: 9, total: 21 })];
    const user = openList('?page=9');

    await user.click(
      await screen.findByRole('button', { name: 'Go to page 1' }),
    );

    await waitFor(() => expect(address()).toBe(''));
  });

  it("shows the API's message and loads again on Try again", async () => {
    listAnswer = [500, { error: 'Database is down' }];
    const user = openList();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database is down',
    );

    listAnswer = [200, page([ITEM])];
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await findTable()).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('logs out and goes to login on a 401', async () => {
    listAnswer = [401, { error: 'Unauthorized' }];
    openList();

    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(clearToken).toHaveBeenCalled();
  });
});
