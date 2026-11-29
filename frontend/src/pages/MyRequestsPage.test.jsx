import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RequireRole from '../components/RequireRole';
import AuthProvider from '../context/AuthProvider';
import { clearToken, getToken } from '../services/tokenStorage';
import MyRequestsPage from './MyRequestsPage';

vi.mock('../services/tokenStorage', () => ({
  getToken: vi.fn(),
  clearToken: vi.fn(),
}));

const REQUESTS = [
  ['r-1', 'Booking app', 'submitted', 1],
  ['r-2', 'Bakery website', 'in_review', 2],
  ['r-3', 'Price list', 'quoted', 3],
  ['r-4', 'Delivery tracker', 'in_progress', 4],
  ['r-5', 'Inventory sync', 'completed', 5],
  ['r-6', 'Logo refresh', 'cancelled', 2],
  ['r-7', 'Crypto miner', 'declined', 1],
].map(([id, title, status, lastStep]) => ({
  id,
  title,
  status,
  lastStep,
  projectType: 'web_app',
  updatedAt: '2026-11-18T12:00:00Z',
}));

// What the pretend backend answers: path -> [status, body].
let answers;

function fakeFetch(url) {
  const [status, body] = answers[url.replace('/api/v1', '')];
  return Promise.resolve({
    ok: status < 300,
    status,
    json: async () => body,
  });
}

function openList(path = '/requests') {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<p>Login page</p>} />
            <Route element={<RequireRole role="client" />}>
              <Route path="/requests" element={<MyRequestsPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </StrictMode>,
  );
}

const findList = () => screen.findByRole('list', { name: 'Requests' });
const titles = (list) =>
  within(list)
    .getAllByRole('link')
    .map((link) => link.textContent);
const tab = (name) => screen.getByRole('button', { name });

describe('MyRequestsPage', () => {
  beforeEach(() => {
    let token = 'a-token';
    getToken.mockImplementation(() => token);
    clearToken.mockImplementation(() => {
      token = null;
    });
    answers = {
      '/auth/me': [200, { user: { name: 'Maria Santos', role: 'client' } }],
      '/requests?limit=50': [200, { requests: REQUESTS }],
    };
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('shows one row per request, with its status as text and a link', async () => {
    openList();
    const rows = within(await findList()).getAllByRole('listitem');
    const labels = [
      'Submitted',
      'In review',
      'Quoted',
      'In progress',
      'Completed',
      'Cancelled',
      'Declined',
    ];

    expect(rows).toHaveLength(7);
    rows.forEach((row, index) => {
      expect(within(row).getByText(labels[index])).toBeInTheDocument();
      expect(
        within(row).getByRole('link', { name: REQUESTS[index].title }),
      ).toHaveAttribute('href', `/requests/${REQUESTS[index].id}`);
      expect(row).toHaveTextContent('Web app');
      expect(row).toHaveTextContent('updated');
    });
  });

  it('shows the progress text, also for stopped requests', async () => {
    openList();
    const list = await findList();
    const row = (title) =>
      within(list).getByRole('link', { name: title }).closest('li');

    expect(row('Bakery website')).toHaveTextContent('Step 2 of 5');
    expect(row('Inventory sync')).toHaveTextContent('Done');
    expect(row('Logo refresh')).toHaveTextContent('Stopped at step 2');
    expect(row('Crypto miner')).toHaveTextContent('Stopped at step 1');
    expect(row('Logo refresh')).not.toHaveTextContent(/of 5/);
    expect(row('Crypto miner')).not.toHaveTextContent(/of 5/);
  });

  it.each([
    [
      'Active (4)',
      ['Booking app', 'Bakery website', 'Price list', 'Delivery tracker'],
    ],
    ['Completed (1)', ['Inventory sync']],
    ['Stopped (2)', ['Logo refresh', 'Crypto miner']],
  ])('filters the loaded list with %s', async (name, expected) => {
    openList();
    await findList();
    const calls = fetch.mock.calls.length;
    await userEvent.click(tab(name));

    expect(titles(await findList())).toEqual(expected);
    expect(tab(name)).toHaveAttribute('aria-pressed', 'true');
    expect(tab('All (7)')).toHaveAttribute('aria-pressed', 'false');
    // Filtering happens in the browser: nothing new is asked.
    expect(fetch.mock.calls).toHaveLength(calls);
  });

  it('starts on the filter named in the address', async () => {
    openList('/requests?filter=stopped');

    expect(titles(await findList())).toEqual(['Logo refresh', 'Crypto miner']);
    expect(tab('Stopped (2)')).toHaveAttribute('aria-pressed', 'true');
  });

  it('says so when a group is empty, and can show all again', async () => {
    answers['/requests?limit=50'] = [200, { requests: [REQUESTS[0]] }];
    openList('/requests?filter=completed');

    expect(
      await screen.findByText('No requests in this group.'),
    ).toBeInTheDocument();
    await userEvent.click(tab('Show all'));
    expect(titles(await findList())).toEqual(['Booking app']);
  });

  it('shows the empty state with one mascot and no start button', async () => {
    answers['/requests?limit=50'] = [200, { requests: [] }];
    const { container } = openList();

    expect(
      await screen.findByRole('heading', { name: 'Start your first project' }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll('img[src*="pilandok"]')).toHaveLength(1);
    // The /start page does not exist yet.
    expect(
      screen.queryByRole('link', { name: 'Start a project' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^All/ }),
    ).not.toBeInTheDocument();
  });

  it('shows a skeleton while loading', async () => {
    fetch.mockImplementation((url) =>
      url.endsWith('/auth/me') ? fakeFetch(url) : new Promise(() => {}),
    );
    openList();

    expect(
      await screen.findByText('Loading your requests…'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it("shows the API's message and loads again on Try again", async () => {
    answers['/requests?limit=50'] = [500, { error: 'Database is down' }];
    openList();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database is down',
    );

    answers['/requests?limit=50'] = [200, { requests: REQUESTS }];
    await userEvent.click(tab('Try again'));

    expect(await findList()).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('logs out and goes to login on a 401', async () => {
    answers['/requests?limit=50'] = [401, { error: 'Unauthorized' }];
    openList();

    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(clearToken).toHaveBeenCalled();
  });
});
