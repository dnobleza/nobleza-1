const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');

const REGISTER_URL = '/api/v1/auth/register';
const LOGIN_URL = '/api/v1/auth/login';
const REQUESTS_URL = '/api/v1/requests';
const SUMMARY_URL = '/api/v1/dashboard/summary';

const PASSWORD = 'secret123';
const NO_COUNTS = { active: 0, inReview: 0, completed: 0, total: 0 };

// Each test starts with two clients and one admin, all logged in.
let clientA;
let clientB;
let admin;

// Registers a user, optionally makes them admin, then logs in.
// The role is changed BEFORE login, because the token carries the role.
async function createUser(name, email, mobileNumber, role = 'client') {
  const registered = await request(app).post(REGISTER_URL).send({
    name,
    email,
    mobileNumber,
    password: PASSWORD,
    confirmPassword: PASSWORD,
  });
  const { id } = registered.body.user;
  await pool.query('UPDATE users SET role = $1 WHERE id = $2', [role, id]);
  const loggedIn = await request(app).post(LOGIN_URL).send({ identifier: email, password: PASSWORD });
  return { id, token: loggedIn.body.token };
}

// Deleting users also deletes their requests and history (ON DELETE CASCADE).
beforeEach(async () => {
  await pool.query('DELETE FROM users');
  clientA = await createUser('Client A', 'a@example.com', '09171234567');
  clientB = await createUser('Client B', 'b@example.com', '09181234567');
  admin = await createUser('Admin', 'admin@example.com', '09191234567', 'admin');
});

afterAll(async () => {
  await pool.end();
});

function getSummary(user, query = '') {
  return request(app).get(`${SUMMARY_URL}${query}`).set('Authorization', `Bearer ${user.token}`);
}

// Creates a request through the API and returns it. Fails loudly if creating did not work.
async function createRequest(user, overrides = {}) {
  const response = await request(app)
    .post(REQUESTS_URL)
    .set('Authorization', `Bearer ${user.token}`)
    .send({
      title: 'Company website',
      projectType: 'website',
      description: 'A five page website for our company.',
      budgetRange: '50k_100k',
      ...overrides,
    });
  expect(response.status).toBe(201);
  return response.body.request;
}

// Changes only the status, without writing history.
async function setStatus(requestId, status) {
  await pool.query('UPDATE requests SET status = $1 WHERE id = $2', [status, requestId]);
}

// Removes the row that creating wrote, so a test controls the whole history.
async function clearHistory() {
  await pool.query('DELETE FROM request_status_history');
}

// Writes one history row with a chosen time (and, if given, a chosen id). Returns the row id.
async function addHistory(requestId, toStatus, createdAt, { note = null, id = null } = {}) {
  const result = await pool.query(
    `INSERT INTO request_status_history (id, request_id, to_status, note, created_by, created_at)
     VALUES (COALESCE($1, gen_random_uuid()), $2, $3, $4, $5, $6)
     RETURNING id`,
    [id, requestId, toStatus, note, admin.id, createdAt]
  );
  return result.rows[0].id;
}

describe('GET /api/v1/dashboard/summary - access', () => {
  it('returns 401 without a token', async () => {
    const response = await request(app).get(SUMMARY_URL);

    expect(response.status).toBe(401);
  });

  it('returns 403 for an admin', async () => {
    const response = await getSummary(admin);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Forbidden' });
  });

  it('returns 400 for any query parameter', async () => {
    const response = await getSummary(clientA, '?limit=5');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Unknown query parameter: limit' });
  });
});

describe('GET /api/v1/dashboard/summary - counts', () => {
  it('returns zeros and an empty list for a client with no requests', async () => {
    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ counts: NO_COUNTS, recentUpdates: [] });
  });

  it('counts a mix of statuses', async () => {
    const statuses = [
      'submitted',
      'submitted',
      'in_review',
      'quoted',
      'in_progress',
      'completed',
      'cancelled',
      'declined',
    ];
    for (const status of statuses) {
      const created = await createRequest(clientA);
      await setStatus(created.id, status);
    }
    await createRequest(clientA, { draft: true });

    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    // active = 2 submitted + in_review + quoted + in_progress. total = everything but the draft.
    expect(response.body.counts).toEqual({ active: 5, inReview: 1, completed: 1, total: 8 });
  });
});

describe('GET /api/v1/dashboard/summary - drafts', () => {
  it('returns zeros and an empty list when the client has only drafts', async () => {
    await createRequest(clientA, { draft: true });
    await createRequest(clientA, { draft: true });

    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ counts: NO_COUNTS, recentUpdates: [] });
  });

  it('leaves draft requests and draft history rows out of the updates', async () => {
    const draft = await createRequest(clientA, { draft: true });
    const submitted = await createRequest(clientA);
    await clearHistory();
    // Even a non-draft step on a request that is still a draft stays hidden.
    await addHistory(draft.id, 'submitted', '2026-01-03T00:00:00Z');
    // A "draft" step on a request that is no longer a draft stays hidden too.
    await addHistory(submitted.id, 'draft', '2026-01-02T00:00:00Z');
    const visible = await addHistory(submitted.id, 'submitted', '2026-01-01T00:00:00Z');

    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    expect(response.body.counts).toEqual({ active: 1, inReview: 0, completed: 0, total: 1 });
    expect(response.body.recentUpdates.map((update) => update.id)).toEqual([visible]);
  });
});

describe('GET /api/v1/dashboard/summary - ownership', () => {
  it("never includes another client's data", async () => {
    const mine = await createRequest(clientA, { title: 'Project of A' });
    const theirs = await createRequest(clientB, { title: 'Project of B' });
    await setStatus(theirs.id, 'completed');
    await addHistory(theirs.id, 'completed', '2099-01-01T00:00:00Z', { note: 'Note for B' });

    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    expect(response.body.counts).toEqual({ active: 1, inReview: 0, completed: 0, total: 1 });
    expect(response.body.recentUpdates.map((update) => update.requestId)).toEqual([mine.id]);
    const text = JSON.stringify(response.body);
    expect(text).not.toContain(theirs.id);
    expect(text).not.toContain('Project of B');
    expect(text).not.toContain('Note for B');
  });
});

describe('GET /api/v1/dashboard/summary - recent updates', () => {
  it('returns the latest 5 across requests, newest first, in the right shape', async () => {
    const website = await createRequest(clientA, { title: 'Website' });
    const mobile = await createRequest(clientA, { title: 'Mobile app' });
    await clearHistory();
    const ids = [];
    // Seven rows, one per day, alternating between the two requests.
    for (let day = 1; day <= 7; day += 1) {
      const target = day % 2 === 0 ? mobile : website;
      ids.push(
        await addHistory(target.id, 'in_review', `2026-01-0${day}T00:00:00Z`, {
          note: `Day ${day}`,
        })
      );
    }

    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    const { recentUpdates } = response.body;
    expect(recentUpdates.map((update) => update.id)).toEqual(ids.slice(2).reverse());
    // toEqual also fails on any extra key.
    expect(recentUpdates[0]).toEqual({
      id: ids[6],
      requestId: website.id,
      requestTitle: 'Website',
      toStatus: 'in_review',
      note: 'Day 7',
      createdAt: '2026-01-07T00:00:00.000Z',
    });
    expect(recentUpdates[1].requestTitle).toBe('Mobile app');
  });

  it('breaks a tie on the same time by id, highest first', async () => {
    const created = await createRequest(clientA);
    await clearHistory();
    const low = '00000000-0000-4000-8000-000000000001';
    const high = '00000000-0000-4000-8000-000000000002';
    await addHistory(created.id, 'submitted', '2026-01-01T00:00:00Z', { id: low });
    await addHistory(created.id, 'in_review', '2026-01-01T00:00:00Z', { id: high });

    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    expect(response.body.recentUpdates.map((update) => update.id)).toEqual([high, low]);
  });
});

describe('GET /api/v1/dashboard/summary - privacy', () => {
  it('never returns admin notes or who made a change', async () => {
    const created = await createRequest(clientA);
    await pool.query('UPDATE requests SET admin_notes = $1 WHERE id = $2', [
      'PRIVATE-MARKER',
      created.id,
    ]);
    await addHistory(created.id, 'in_review', '2099-01-01T00:00:00Z', { note: 'Looking at it' });

    const response = await getSummary(clientA);

    expect(response.status).toBe(200);
    expect(response.body.recentUpdates).toHaveLength(2);
    const text = JSON.stringify(response.body);
    for (const hidden of ['PRIVATE-MARKER', 'adminNotes', 'admin_notes', 'createdBy', 'created_by']) {
      expect(text).not.toContain(hidden);
    }
    expect(text).not.toContain(admin.id);
  });
});
