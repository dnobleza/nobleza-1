import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '../components/app/AppLayout';
import { clientNav } from '../components/app/navConfig';
import RequireRole from '../components/RequireRole';
import AuthProvider from '../context/AuthProvider';
import { clearToken, getToken } from '../services/tokenStorage';
import RequestDetailPage from './RequestDetailPage';

vi.mock('../services/tokenStorage', () => ({
  getToken: vi.fn(),
  clearToken: vi.fn(),
}));

const ID = '3f2a9c1e-7b4d-4a11-9f00-1234567890ab';

const DETAIL = {
  id: ID,
  title: 'Booking app',
  projectType: 'web_app',
  description: 'We need <b>online booking</b>.',
  budgetRange: '50k_100k',
  budgetPhp: 80000,
  targetDeadline: '2026-12-15',
  referenceLinks: ['https://example.com/idea', 'javascript:alert(1)'],
  intakeAnswers: { 'Do you have a logo?': 'Yes', Pages: 5 },
  status: 'quoted',
  lastStep: 3,
  // 20:00 UTC on Nov 11 is already Nov 12 in Manila.
  createdAt: '2026-11-11T20:00:00Z',
  updatedAt: '2026-11-15T02:00:00Z',
  // The backend never sends this. It is here to prove we would not show it.
  adminNotes: 'SECRET admin note',
  history: [
    {
      id: 'h-0',
      fromStatus: null,
      toStatus: 'draft',
      note: null,
      createdAt: '2026-11-10T02:00:00Z',
    },
    {
      id: 'h-1',
      fromStatus: 'draft',
      toStatus: 'submitted',
      note: null,
      createdAt: '2026-11-11T20:00:00Z',
    },
    {
      id: 'h-2',
      fromStatus: 'submitted',
      toStatus: 'in_review',
      note: 'We are reading your request.',
      createdAt: '2026-11-13T02:00:00Z',
    },
    {
      id: 'h-3',
      fromStatus: 'in_review',
      toStatus: 'quoted',
      note: 'Quote sent by email.',
      createdAt: '2026-11-15T02:00:00Z',
    },
  ],
};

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

// inShell also draws the sidebar and top bar around the page.
function openRequest({ inShell = false } = {}) {
  const page = (
    <Route path="/requests/:id" element={<RequestDetailPage />} />
  );
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[`/requests/${ID}`]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<p>Login page</p>} />
            <Route element={<RequireRole role="client" />}>
              {inShell ? (
                <Route element={<AppLayout nav={clientNav} />}>{page}</Route>
              ) : (
                page
              )}
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </StrictMode>,
  );
}

const findTitle = () =>
  screen.findByRole('heading', { level: 1, name: 'Booking app' });

// The value shown next to a label in the header.
const fact = (label) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling;

describe('RequestDetailPage', () => {
  beforeEach(() => {
    let token = 'a-token';
    getToken.mockImplementation(() => token);
    clearToken.mockImplementation(() => {
      token = null;
    });
    answers = {
      '/auth/me': [200, { user: { name: 'Maria Santos', role: 'client' } }],
      [`/requests/${ID}`]: [200, { request: DETAIL }],
      '/dashboard/summary': [200, { counts: { active: 1 } }],
    };
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
    // jsdom has no matchMedia, and AppLayout uses it.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('shows the header facts', async () => {
    openRequest();
    // The stepper says "Quoted" too, so look only inside the header card.
    const header = (await findTitle()).closest('section');

    expect(within(header).getByText('Quoted')).toBeInTheDocument();
    expect(fact('Type')).toHaveTextContent('Web app');
    expect(fact('Budget')).toHaveTextContent('₱50,000 to ₱100,000 (₱80,000)');
    expect(fact('Target date')).toHaveTextContent('Dec 15, 2026');
    expect(fact('Submitted')).toHaveTextContent('Nov 12, 2026');
    expect(fact('Reference')).toHaveTextContent('3F2A9C1E');
  });

  it('says "Not set" without a target date', async () => {
    answers[`/requests/${ID}`] = [
      200,
      { request: { ...DETAIL, targetDeadline: null, budgetPhp: null } },
    ];
    openRequest();
    await findTitle();

    expect(fact('Target date')).toHaveTextContent('Not set');
    expect(fact('Budget')).toHaveTextContent(/^₱50,000 to ₱100,000$/);
  });

  it('shows the stepper with dates from the history', async () => {
    openRequest();
    await findTitle();
    const steps = within(
      screen.getByRole('list', { name: 'Project progress' }),
    ).getAllByRole('listitem');

    expect(steps[0]).toHaveTextContent('Nov 12');
    expect(steps[2]).toHaveAttribute('aria-current', 'step');
    expect(steps[2]).toHaveTextContent('Since Nov 15');
  });

  it('lists the history newest first, with notes and without drafts', async () => {
    openRequest();
    await findTitle();
    const rows = within(
      screen.getByRole('list', { name: 'Request history' }),
    ).getAllByRole('listitem');

    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Moved from In review to Quoted');
    expect(rows[0]).toHaveTextContent('Note from Codehaus');
    expect(rows[0]).toHaveTextContent('Quote sent by email.');
    expect(rows[1]).toHaveTextContent('Moved from Submitted to In review');
    expect(rows[2]).toHaveTextContent('Submitted');
    expect(rows[2]).not.toHaveTextContent('Note from Codehaus');
  });

  it('shows the description as plain text', async () => {
    const { container } = openRequest();
    await findTitle();

    expect(
      screen.getByText('We need <b>online booking</b>.'),
    ).toBeInTheDocument();
    expect(container.querySelector('b')).toBeNull();
  });

  it('makes only web addresses clickable, and safely', async () => {
    openRequest();
    await findTitle();
    const link = screen.getByRole('link', { name: 'https://example.com/idea' });

    expect(link).toHaveAttribute('href', 'https://example.com/idea');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('javascript:alert(1)').closest('a')).toBeNull();
  });

  it('lists the intake answers when there are any', async () => {
    openRequest();
    await findTitle();

    expect(fact('Do you have a logo?')).toHaveTextContent('Yes');
    expect(fact('Pages')).toHaveTextContent('5');
  });

  it('leaves out empty links and answers', async () => {
    answers[`/requests/${ID}`] = [
      200,
      { request: { ...DETAIL, referenceLinks: [], intakeAnswers: {} } },
    ];
    openRequest();
    await findTitle();

    expect(screen.queryByText('Reference links')).not.toBeInTheDocument();
    expect(screen.queryByText('Intake answers')).not.toBeInTheDocument();
  });

  it('never shows admin notes', async () => {
    openRequest();
    await findTitle();

    expect(screen.queryByText(/SECRET/)).not.toBeInTheDocument();
  });

  it('links back to the list', async () => {
    openRequest();
    await findTitle();

    expect(
      screen.getByRole('link', { name: 'My requests' }),
    ).toHaveAttribute('href', '/requests');
  });

  it.each([
    [404, 'Request not found'],
    [400, 'Invalid id'],
  ])('shows the not-found page on a %i', async (status, message) => {
    answers[`/requests/${ID}`] = [status, { error: message }];
    openRequest();

    expect(
      await screen.findByRole('heading', { name: 'Request not found' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to My requests' }),
    ).toHaveAttribute('href', '/requests');
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument();
  });

  it('shows a skeleton while loading', async () => {
    fetch.mockImplementation((url) =>
      url.endsWith('/auth/me') ? fakeFetch(url) : new Promise(() => {}),
    );
    openRequest();

    expect(await screen.findByText('Loading request…')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it("shows the API's message and loads again on Try again", async () => {
    answers[`/requests/${ID}`] = [500, { error: 'Database is down' }];
    openRequest();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database is down',
    );

    answers[`/requests/${ID}`] = [200, { request: DETAIL }];
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await findTitle()).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('logs out and goes to login on a 401', async () => {
    answers[`/requests/${ID}`] = [401, { error: 'Unauthorized' }];
    openRequest();

    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(clearToken).toHaveBeenCalled();
  });

  it('puts the request title in the breadcrumb', async () => {
    openRequest({ inShell: true });
    await findTitle();
    const crumbs = within(
      screen.getByRole('navigation', { name: 'Breadcrumb' }),
    );

    // The title reaches the top bar just after the page shows, so wait for it.
    expect(
      await crumbs.findByRole('link', { name: 'My requests' }),
    ).toHaveAttribute('href', '/requests');
    expect(crumbs.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(crumbs.getByText('Booking app')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
