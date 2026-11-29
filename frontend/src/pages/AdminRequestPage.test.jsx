import { StrictMode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RequireRole from '../components/RequireRole';
import AuthProvider from '../context/AuthProvider';
import { adminNextStatuses } from '../lib/requestTransitions';
import { STATUS_LABELS } from '../lib/requestStatus';
import { clearToken, getToken } from '../services/tokenStorage';
import AdminRequestPage from './AdminRequestPage';

vi.mock('../services/tokenStorage', () => ({
  getToken: vi.fn(),
  clearToken: vi.fn(),
}));

const dan = { id: 'a-1', name: 'Dan Nobleza' };

function makeDetail() {
  return {
    id: 'r-1',
    title: 'Booking app',
    projectType: 'web_app',
    description: 'Let customers book a table online.',
    budgetRange: '50k_100k',
    budgetPhp: 80000,
    targetDeadline: '2026-12-20',
    referenceLinks: ['https://example.com/idea'],
    intakeAnswers: { pages: 'Five' },
    status: 'in_review',
    lastStep: 2,
    // 17:00 UTC on Nov 12 is already Nov 13 in Manila.
    createdAt: '2026-11-12T17:00:00Z',
    updatedAt: '2026-11-14T02:00:00Z',
    adminNotes: 'Call Maria on Friday.',
    client: {
      id: 'c-1',
      name: 'Maria Santos',
      email: 'maria@example.com',
      mobileNumber: '09171234567',
    },
    history: [
      {
        id: 'h-1',
        fromStatus: null,
        toStatus: 'submitted',
        note: null,
        createdAt: '2026-11-12T17:00:00Z',
        createdBy: { id: 'c-1', name: 'Maria Santos' },
      },
      {
        id: 'h-2',
        fromStatus: 'submitted',
        toStatus: 'in_review',
        note: 'We are reading it now.',
        createdAt: '2026-11-14T02:00:00Z',
        createdBy: dan,
      },
    ],
  };
}

// The pretend database row, and what a PATCH should fail with (if anything).
let stored;
let getAnswer;
let patchError;

function reply(status, body) {
  return Promise.resolve({
    ok: status < 300,
    status,
    json: async () => body,
  });
}

function fakeFetch(url, { method = 'GET', body } = {}) {
  if (url.endsWith('/auth/me')) {
    return reply(200, { user: { name: 'Dan Nobleza', role: 'admin' } });
  }
  if (method === 'GET') {
    return getAnswer ? reply(...getAnswer) : reply(200, { request: stored });
  }
  if (patchError) return reply(...patchError);
  const changes = JSON.parse(body);
  if (changes.status) stored = { ...stored, status: changes.status };
  if ('adminNotes' in changes) {
    stored = { ...stored, adminNotes: changes.adminNotes || null };
  }
  return reply(200, { request: stored });
}

const calls = (wanted) =>
  fetch.mock.calls.filter(
    ([url, options]) =>
      url.includes('/admin/requests/') && options.method === wanted,
  );
const patchBody = () => JSON.parse(calls('PATCH').at(-1)[1].body);

async function openRequest() {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/admin/requests/r-1']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<p>Login page</p>} />
            <Route element={<RequireRole role="admin" />}>
              <Route
                path="/admin/requests/:id"
                element={<AdminRequestPage />}
              />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </StrictMode>,
  );
  return userEvent.setup();
}

// The card (<section>) that has this heading.
async function findSection(name) {
  const heading = await screen.findByRole('heading', { name, level: 2 });
  return within(heading.closest('section'));
}

const options = (panel) =>
  within(panel.getByRole('combobox', { name: 'New status' }))
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('AdminRequestPage', () => {
  beforeEach(() => {
    let token = 'a-token';
    getToken.mockImplementation(() => token);
    clearToken.mockImplementation(() => {
      token = null;
    });
    stored = makeDetail();
    getAnswer = null;
    patchError = null;
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('shows the header with client, type, budget and dates', async () => {
    await openRequest();
    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Booking app',
    });
    const header = title.closest('section');

    for (const text of [
      'Maria Santos',
      'Web app',
      '₱50,000 to ₱100,000',
      '₱80,000',
      'Dec 20, 2026',
      'Nov 13, 2026',
      '09171234567',
      'In review',
    ]) {
      expect(header).toHaveTextContent(text);
    }
    expect(
      within(header).getByRole('link', { name: 'maria@example.com' }),
    ).toHaveAttribute('href', 'mailto:maria@example.com');
    expect(
      screen.getByRole('link', { name: 'All requests' }),
    ).toHaveAttribute('href', '/admin/requests');
  });

  it('shows the description, links and intake answers', async () => {
    await openRequest();
    const details = await findSection('Project details');

    expect(
      details.getByText('Let customers book a table online.'),
    ).toBeInTheDocument();
    expect(
      details.getByRole('link', { name: 'https://example.com/idea' }),
    ).toHaveAttribute('rel', 'noreferrer');
    expect(details.getByText('pages')).toBeInTheDocument();
    expect(details.getByText('Five')).toBeInTheDocument();
  });

  it('shows the stepper and the history, newest first', async () => {
    await openRequest();
    const progress = await screen.findByRole('list', {
      name: 'Project progress',
    });
    expect(within(progress).getAllByRole('listitem')[1]).toHaveAttribute(
      'aria-current',
      'step',
    );

    const [newest, oldest] = within(
      screen.getByRole('list', { name: 'Request history' }),
    ).getAllByRole('listitem');
    expect(newest).toHaveTextContent('Moved from Submitted to In review');
    expect(newest).toHaveTextContent('We are reading it now.');
    expect(newest).toHaveTextContent('Dan Nobleza');
    expect(newest).toHaveTextContent('Nov 14, 2026');
    expect(oldest).toHaveTextContent('Submitted');
    expect(oldest).toHaveTextContent('Maria Santos');
  });

  it.each(['submitted', 'in_review', 'quoted', 'in_progress'])(
    'offers only the valid next statuses from %s',
    async (status) => {
      stored.status = status;
      await openRequest();
      const panel = await findSection('Change status');

      expect(options(panel)).toEqual(
        adminNextStatuses(status).map((next) => STATUS_LABELS[next]),
      );
    },
  );

  it.each(['completed', 'cancelled', 'declined'])(
    'offers no change once %s',
    async (status) => {
      stored.status = status;
      await openRequest();
      const panel = await findSection('Change status');

      expect(panel.queryByRole('combobox')).not.toBeInTheDocument();
      expect(panel.queryByRole('button')).not.toBeInTheDocument();
      expect(
        panel.getByText(
          `This request is ${STATUS_LABELS[status]}. No more changes.`,
        ),
      ).toBeInTheDocument();
    },
  );

  it('saves the status and note, then loads the request again', async () => {
    const user = await openRequest();
    const panel = await findSection('Change status');
    const note = panel.getByRole('textbox', { name: 'Note to client (optional)' });
    expect(note).toHaveAttribute('maxlength', '1000');
    expect(note).toHaveAccessibleDescription(/The client can read this/);
    const getsBefore = calls('GET').length;

    await user.type(note, '  Quote sent by email.  ');
    await user.click(panel.getByRole('button', { name: 'Save status' }));

    expect(
      await panel.findByText('Status changed to Quoted.'),
    ).toBeInTheDocument();
    expect(calls('PATCH').at(-1)[0]).toBe(
      '/api/v1/admin/requests/r-1/status',
    );
    expect(patchBody()).toEqual({
      status: 'quoted',
      note: 'Quote sent by email.',
    });
    await waitFor(() =>
      expect(options(panel)).toEqual(['In progress', 'Declined']),
    );
    expect(calls('GET').length).toBeGreaterThan(getsBefore);
    expect(note).toHaveValue('');
  });

  it('sends the chosen status and leaves out a blank note', async () => {
    const user = await openRequest();
    const panel = await findSection('Change status');

    await user.selectOptions(panel.getByRole('combobox'), 'declined');
    await user.click(panel.getByRole('button', { name: 'Save status' }));

    expect(
      await panel.findByText('This request is Declined. No more changes.'),
    ).toBeInTheDocument();
    expect(patchBody()).toEqual({ status: 'declined' });
    expect(panel.getByText('Status changed to Declined.')).toBeInTheDocument();
  });

  it('explains a 409 and loads the latest status', async () => {
    const user = await openRequest();
    const panel = await findSection('Change status');
    // Someone else moved it after this page loaded.
    stored.status = 'quoted';
    patchError = [409, { error: "Can't move a request from quoted to quoted" }];

    await user.click(panel.getByRole('button', { name: 'Save status' }));

    expect(await panel.findByRole('alert')).toHaveTextContent(
      "That change isn't allowed from the request's current status. We reloaded it so you see the latest status.",
    );
    await waitFor(() =>
      expect(options(panel)).toEqual(['In progress', 'Declined']),
    );
  });

  it('keeps the typed note when saving fails', async () => {
    const user = await openRequest();
    const panel = await findSection('Change status');
    patchError = [500, { error: 'Database is down' }];

    await user.type(panel.getByRole('textbox'), 'Hello');
    await user.click(panel.getByRole('button', { name: 'Save status' }));

    expect(await panel.findByRole('alert')).toHaveTextContent(
      'Database is down',
    );
    expect(panel.getByRole('textbox')).toHaveValue('Hello');
  });

  it('saves private notes, then loads the request again', async () => {
    const user = await openRequest();
    const panel = await findSection('Private notes');
    const notes = panel.getByRole('textbox', { name: 'Private notes' });
    expect(notes).toHaveValue('Call Maria on Friday.');
    expect(notes).toHaveAttribute('maxlength', '5000');
    expect(notes).toHaveAccessibleDescription(/Only you can see this/);
    const getsBefore = calls('GET').length;

    await user.clear(notes);
    await user.type(notes, 'Wants a discount.');
    await user.click(panel.getByRole('button', { name: 'Save notes' }));

    expect(await panel.findByText('Notes saved.')).toBeInTheDocument();
    expect(calls('PATCH').at(-1)[0]).toBe('/api/v1/admin/requests/r-1/notes');
    expect(patchBody()).toEqual({ adminNotes: 'Wants a discount.' });
    await waitFor(() =>
      expect(calls('GET').length).toBeGreaterThan(getsBefore),
    );
    expect(notes).toHaveValue('Wants a discount.');
  });

  it('clears the notes with an empty save', async () => {
    const user = await openRequest();
    const panel = await findSection('Private notes');

    await user.clear(panel.getByRole('textbox'));
    await user.click(panel.getByRole('button', { name: 'Save notes' }));

    expect(await panel.findByText('Notes saved.')).toBeInTheDocument();
    expect(patchBody()).toEqual({ adminNotes: '' });
    expect(panel.getByRole('textbox')).toHaveValue('');
  });

  it('logs out when a save answers 401', async () => {
    const user = await openRequest();
    const panel = await findSection('Private notes');
    patchError = [401, { error: 'Unauthorized' }];

    await user.click(panel.getByRole('button', { name: 'Save notes' }));

    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(clearToken).toHaveBeenCalled();
  });

  it.each([
    [404, 'Request not found'],
    [400, 'id must be a UUID'],
  ])('says the request was not found on a %i', async (status, error) => {
    getAnswer = [status, { error }];
    await openRequest();

    expect(
      await screen.findByRole('heading', { name: 'Request not found' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'All requests' }),
    ).toHaveAttribute('href', '/admin/requests');
  });

  it("shows the API's message and loads again on Try again", async () => {
    getAnswer = [500, { error: 'Database is down' }];
    const user = await openRequest();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database is down',
    );

    getAnswer = null;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'Booking app' }),
    ).toBeInTheDocument();
  });
});
