import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RequireRole from '../components/RequireRole';
import AuthProvider from '../context/AuthProvider';
import { clearToken, getToken } from '../services/tokenStorage';
import DashboardPage from './DashboardPage';

vi.mock('../services/tokenStorage', () => ({
  getToken: vi.fn(),
  clearToken: vi.fn(),
}));

const NOTE = 'Design mockups are ready for your feedback.';

function makeRequest(id, title, status, lastStep, projectType = 'web_app') {
  return {
    id,
    title,
    projectType,
    status,
    lastStep,
    createdAt: '2026-11-12T12:00:00Z',
    updatedAt: '2026-11-18T12:00:00Z',
  };
}

const SUMMARY = {
  counts: { active: 2, inReview: 1, completed: 3, total: 7 },
  recentUpdates: [
    {
      id: 'u-1',
      requestId: 'r-1',
      requestTitle: 'Booking app',
      toStatus: 'in_progress',
      note: NOTE,
      createdAt: '2026-11-18T12:00:00Z',
    },
    {
      id: 'u-2',
      requestId: 'r-2',
      requestTitle: 'Bakery website',
      toStatus: 'in_review',
      note: null,
      createdAt: '2026-11-13T12:00:00Z',
    },
  ],
};

const REQUESTS = [
  makeRequest('r-1', 'Booking app', 'in_progress', 4),
  makeRequest('r-2', 'Bakery website', 'in_review', 2, 'not_sure'),
  makeRequest('r-3', 'Inventory sync', 'completed', 5, 'api'),
  makeRequest('r-4', 'Logo refresh', 'cancelled', 2, 'ui_ux'),
  makeRequest('r-5', 'Crypto miner', 'declined', 1, 'other'),
];

const DETAIL = {
  ...REQUESTS[0],
  // The backend never sends this. It is here to prove we would not show it.
  adminNotes: 'SECRET admin note',
  history: [
    ['submitted', '2026-11-12'],
    ['in_review', '2026-11-13'],
    ['quoted', '2026-11-15'],
    ['in_progress', '2026-11-18'],
  ].map(([toStatus, day], index) => ({
    id: `h-${index}`,
    toStatus,
    note: toStatus === 'in_progress' ? NOTE : null,
    createdAt: `${day}T02:00:00Z`,
  })),
};

// What the pretend backend answers: path -> [status, body].
// Each test changes the entries it cares about.
let answers;

function fakeFetch(url) {
  const [status, body] = answers[url.replace('/api/v1', '')];
  return Promise.resolve({
    ok: status < 300,
    status,
    json: async () => body,
  });
}

function openDashboard() {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<p>Login page</p>} />
            <Route element={<RequireRole role="client" />}>
              <Route path="/dashboard" element={<DashboardPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </StrictMode>,
  );
}

// The card (<section>) that has this heading.
async function findSection(name) {
  const heading = await screen.findByRole('heading', { name, level: 2 });
  return heading.closest('section');
}

describe('DashboardPage', () => {
  beforeEach(() => {
    let token = 'a-token';
    getToken.mockImplementation(() => token);
    clearToken.mockImplementation(() => {
      token = null;
    });
    answers = {
      '/auth/me': [200, { user: { name: 'Maria Santos', role: 'client' } }],
      '/dashboard/summary': [200, SUMMARY],
      '/requests?limit=5': [200, { requests: REQUESTS }],
      '/requests?limit=1&active=true': [200, { requests: [REQUESTS[0]] }],
      '/requests/r-1': [200, { request: DETAIL }],
    };
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('shows a skeleton while the data is loading', async () => {
    // Everything except /auth/me never answers.
    fetch.mockImplementation((url) =>
      url.endsWith('/auth/me') ? fakeFetch(url) : new Promise(() => {}),
    );
    openDashboard();

    expect(
      await screen.findByText('Loading your dashboard…'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Welcome back, Maria',
    );
    expect(screen.queryByText('My requests')).not.toBeInTheDocument();
  });

  it('shows the four summary counts', async () => {
    openDashboard();
    const list = await screen.findByRole('list', { name: 'Project summary' });
    const cards = within(list).getAllByRole('listitem');

    expect(cards.map((card) => card.textContent)).toEqual([
      '2Active projects',
      '1In review',
      '3Completed',
      '7Total requests',
    ]);
  });

  it('shows the featured project with stepper dates and latest note', async () => {
    openDashboard();
    const card = await findSection('Booking app');
    const steps = within(
      within(card).getByRole('list', { name: 'Project progress' }),
    ).getAllByRole('listitem');

    expect(steps[0]).toHaveTextContent('Nov 12');
    expect(steps[3]).toHaveAttribute('aria-current', 'step');
    expect(steps[3]).toHaveTextContent('Since Nov 18');
    expect(card).toHaveTextContent(NOTE);
  });

  it('shows the request rows with progress taken from status and lastStep', async () => {
    openDashboard();
    const card = await findSection('My requests');
    const row = (title) =>
      within(card).getByRole('heading', { name: title }).closest('li');

    expect(row('Booking app')).toHaveTextContent('Step 4 of 5');
    expect(row('Bakery website')).toHaveTextContent('Not sure yet');
    expect(row('Inventory sync')).toHaveTextContent('API');
    expect(row('Inventory sync')).toHaveTextContent('Done');
    expect(row('Logo refresh')).toHaveTextContent('Stopped at step 2');
    expect(row('Crypto miner')).toHaveTextContent('Stopped at step 1');
    expect(row('Logo refresh')).not.toHaveTextContent(/of 5/);
    expect(row('Crypto miner')).not.toHaveTextContent(/of 5/);
  });

  it('links to the request list and to the featured request', async () => {
    openDashboard();
    const list = await findSection('My requests');
    const featured = await findSection('Booking app');

    expect(
      within(list).getByRole('link', { name: 'View all' }),
    ).toHaveAttribute('href', '/requests');
    expect(
      within(featured).getByRole('link', { name: 'View details' }),
    ).toHaveAttribute('href', '/requests/r-1');
  });

  it('shows the recent updates', async () => {
    openDashboard();
    const card = await findSection('Recent updates');

    expect(card).toHaveTextContent(NOTE);
    expect(card).toHaveTextContent('Booking app');
    expect(card).toHaveTextContent('Bakery website is now in review');
  });

  it('never shows admin notes', async () => {
    openDashboard();
    await findSection('Booking app');

    expect(screen.queryByText(/SECRET/)).not.toBeInTheDocument();
  });

  it('leaves out the featured project when nothing is active', async () => {
    answers['/requests?limit=1&active=true'] = [200, { requests: [] }];
    openDashboard();
    await findSection('My requests');

    expect(
      screen.queryByRole('list', { name: 'Project progress' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('list', { name: 'Project summary' }),
    ).toBeInTheDocument();
  });

  it("shows the API's message and loads again on Try again", async () => {
    answers['/dashboard/summary'] = [500, { error: 'Database is down' }];
    openDashboard();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database is down',
    );

    answers['/dashboard/summary'] = [200, SUMMARY];
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await findSection('My requests')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the empty state with one mascot for a new client', async () => {
    answers['/dashboard/summary'] = [
      200,
      {
        counts: { active: 0, inReview: 0, completed: 0, total: 0 },
        recentUpdates: [],
      },
    ];
    answers['/requests?limit=5'] = [200, { requests: [] }];
    answers['/requests?limit=1&active=true'] = [200, { requests: [] }];
    const { container } = openDashboard();

    expect(await findSection('Start your first project')).toHaveTextContent(
      "Tell us what you need and we'll take it from there.",
    );
    expect(container.querySelectorAll('img[src*="pilandok"]')).toHaveLength(1);
    expect(screen.queryByText('My requests')).not.toBeInTheDocument();
    // The /start page does not exist yet.
    expect(
      screen.queryByRole('link', { name: 'Start a project' }),
    ).not.toBeInTheDocument();
  });

  it('logs out and goes to login on a 401', async () => {
    answers['/dashboard/summary'] = [401, { error: 'Unauthorized' }];
    openDashboard();

    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(clearToken).toHaveBeenCalled();
  });
});
