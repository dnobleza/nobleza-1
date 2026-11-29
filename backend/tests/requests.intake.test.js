// PATCH /api/v1/requests/:id (save a draft) and POST /api/v1/requests/:id/submit.
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');
const { signToken } = require('../src/utils/jwt');

const REQUESTS_URL = '/api/v1/requests';
const CLIENT_A = 'dddddddd-0000-0000-0000-000000000001';
const CLIENT_B = 'dddddddd-0000-0000-0000-000000000002';
const MISSING_ID = '00000000-0000-0000-0000-000000000000';
const AMOUNT_MESSAGE = 'budgetAmount must be a whole number from 5,000 to 100,000,000';

const tokenA = signToken(CLIENT_A, 'client');
const tokenB = signToken(CLIENT_B, 'client');

// Insert the users directly: these tests do not need real passwords.
beforeEach(async () => {
  await pool.query('DELETE FROM users');
  await pool.query(
    `INSERT INTO users (id, name, email, mobile_number, password_hash)
     VALUES ($1, 'A', 'intake-a@example.com', '+639171234567', 'not-a-real-hash'),
            ($2, 'B', 'intake-b@example.com', '+639181234567', 'not-a-real-hash')`,
    [CLIENT_A, CLIENT_B]
  );
});

afterAll(async () => {
  await pool.end();
});

function send(method, path, body, token = tokenA) {
  const call = request(app)[method](`${REQUESTS_URL}${path}`).set('Authorization', `Bearer ${token}`);
  return body === undefined ? call : call.send(body);
}

const patch = (id, body, token) => send('patch', `/${id}`, body, token);
const submit = (id, token) => send('post', `/${id}/submit`, undefined, token);

async function createRequest(overrides = {}) {
  const response = await send('post', '', {
    title: 'Company website',
    projectType: 'website',
    description: 'A five page website for our company.',
    budgetRange: '10k_25k',
    draft: true,
    ...overrides,
  });
  expect(response.status).toBe(201);
  return response.body.request;
}

async function readRow(id) {
  const result = await pool.query(
    'SELECT status, project_type, budget_range, budget_php, intake_answers FROM requests WHERE id = $1',
    [id]
  );
  return result.rows[0];
}

async function readHistory(id) {
  const result = await pool.query(
    `SELECT from_status, to_status, created_by FROM request_status_history
     WHERE request_id = $1 ORDER BY created_at, id`,
    [id]
  );
  return result.rows;
}

async function expectError(responsePromise, status, message) {
  const response = await responsePromise;
  expect(response.status).toBe(status);
  expect(response.body).toEqual({ error: expect.any(String) });
  if (message) expect(response.body.error).toContain(message);
}

describe('POST /api/v1/requests - intake answers are checked', () => {
  it('returns 400 for an unknown key and saves nothing', async () => {
    await expectError(
      send('post', '', {
        title: 'Company website',
        projectType: 'website',
        description: 'A five page website.',
        budgetRange: '10k_25k',
        intakeAnswers: { pages: 5 },
      }),
      400,
      'Unknown intake answer'
    );

    const result = await pool.query('SELECT count(*)::int AS count FROM requests');
    expect(result.rows[0].count).toBe(0);
  });
});

describe('PATCH /api/v1/requests/:id', () => {
  it('merges answers, keeping the ones not sent', async () => {
    const draft = await createRequest({ intakeAnswers: { business_name: 'Bakery' } });

    const response = await patch(draft.id, {
      projectType: 'web_app',
      intakeAnswers: { page_count: '4_6', business_description: '  Bread  ' },
    });

    expect(response.status).toBe(200);
    expect(response.body.request).toMatchObject({
      id: draft.id,
      status: 'draft',
      projectType: 'web_app',
      budgetRange: '10k_25k',
      history: expect.any(Array),
    });
    expect(response.body.request.intakeAnswers).toEqual({
      business_name: 'Bakery',
      page_count: '4_6',
      business_description: 'Bread',
    });
  });

  it('removes a key sent as null', async () => {
    const draft = await createRequest({
      intakeAnswers: { business_name: 'Bakery', page_count: '4_6' },
    });

    const response = await patch(draft.id, { intakeAnswers: { page_count: null } });

    expect(response.body.request.intakeAnswers).toEqual({ business_name: 'Bakery' });
  });

  it('checks the merged answers: login cannot be removed while login_who stays', async () => {
    const draft = await createRequest({
      intakeAnswers: { features: ['login'], login_who: 'staff' },
    });

    await expectError(patch(draft.id, { intakeAnswers: { features: ['payments'] } }), 400, 'login');
    expect((await readRow(draft.id)).intake_answers.features).toEqual(['login']);

    const both = await patch(draft.id, {
      intakeAnswers: { features: ['payments'], login_who: null },
    });
    expect(both.status).toBe(200);
  });

  it('accepts login_roles when login was saved earlier', async () => {
    const draft = await createRequest({ intakeAnswers: { features: ['login'] } });

    const response = await patch(draft.id, { intakeAnswers: { login_roles: 'yes' } });

    expect(response.status).toBe(200);
  });

  it.each([
    ['an unknown field', { title: 'New title' }],
    ['status', { status: 'submitted' }],
    ['adminNotes', { adminNotes: 'x' }],
    ['budgetPhp', { budgetPhp: 6000 }],
    ['an unknown answer', { intakeAnswers: { pages: 5 } }],
    ['an unknown answer sent as null', { intakeAnswers: { pages: null } }],
    ['a wrong answer value', { intakeAnswers: { page_count: '99' } }],
    ['intakeAnswers as a list', { intakeAnswers: [] }],
    ['intakeAnswers as null', { intakeAnswers: null }],
    ['a wrong projectType', { projectType: 'game' }],
    ['a null projectType', { projectType: null }],
    ['an old budgetRange', { budgetRange: 'under_50k' }],
    ['an empty body', {}],
    ['a list body', []],
  ])('returns 400 for %s and changes nothing', async (_label, body) => {
    const draft = await createRequest();
    const before = await readRow(draft.id);

    await expectError(patch(draft.id, body), 400);

    expect(await readRow(draft.id)).toEqual(before);
  });

  it('returns 400 when the merged answers are over 10 KB', async () => {
    const wide = '€'.repeat(500);
    const draft = await createRequest({
      intakeAnswers: {
        project_type_other: wide,
        business_description: wide,
        api_systems: wide,
        api_behavior: wide,
        features_other: wide,
      },
    });

    await expectError(patch(draft.id, { intakeAnswers: { extra_notes: '€'.repeat(1000) } }), 400, '10 KB');
  });

  it('returns 404 for another client and changes nothing', async () => {
    const draft = await createRequest();

    await expectError(patch(draft.id, { projectType: 'api' }, tokenB), 404);

    expect((await readRow(draft.id)).project_type).toBe('website');
  });

  it('returns 404 for a missing request and 400 for a bad id', async () => {
    await expectError(patch(MISSING_ID, { projectType: 'api' }), 404);
    await expectError(patch('123', { projectType: 'api' }), 400);
  });

  it('returns 409 for a request that is not a draft', async () => {
    const submitted = await createRequest({ draft: false });

    await expectError(patch(submitted.id, { projectType: 'api' }), 409);

    expect((await readRow(submitted.id)).project_type).toBe('website');
  });

  it('is for clients only', async () => {
    const draft = await createRequest();

    await expectError(patch(draft.id, { projectType: 'api' }, signToken(CLIENT_A, 'admin')), 403);
    const anonymous = await request(app).patch(`${REQUESTS_URL}/${draft.id}`).send({});
    expect(anonymous.status).toBe(401);
  });
});

describe('PATCH /api/v1/requests/:id - budget amount', () => {
  it.each([5000, 100000000])('accepts %i with custom', async (budgetAmount) => {
    const draft = await createRequest();

    const response = await patch(draft.id, { budgetRange: 'custom', budgetAmount });

    expect(response.status).toBe(200);
    expect(response.body.request).toMatchObject({ budgetRange: 'custom', budgetPhp: budgetAmount });
  });

  it.each([4999, 5000.5, '5000', -5000, 0, 100000001, 1e20, null, true])(
    'rejects %p and says the limits',
    async (budgetAmount) => {
      const draft = await createRequest();

      await expectError(
        patch(draft.id, { budgetRange: 'custom', budgetAmount }),
        400,
        AMOUNT_MESSAGE
      );

      expect((await readRow(draft.id)).budget_php).toBeNull();
    }
  );

  // JSON has no NaN or Infinity, but a huge number like 1e400 is read as Infinity.
  it.each([
    ['1e400', AMOUNT_MESSAGE],
    ['NaN', 'Invalid JSON body'],
    ['Infinity', 'Invalid JSON body'],
  ])('rejects a raw %s', async (raw, message) => {
    const draft = await createRequest();

    const response = await request(app)
      .patch(`${REQUESTS_URL}/${draft.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Content-Type', 'application/json')
      .send(`{"budgetRange":"custom","budgetAmount":${raw}}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toContain(message);
  });

  it('rejects an amount when the range is not custom', async () => {
    const draft = await createRequest();

    await expectError(patch(draft.id, { budgetAmount: 6000 }), 400, 'custom');
    await expectError(patch(draft.id, { budgetRange: '10k_25k', budgetAmount: 12000 }), 400, 'custom');
  });

  it('rejects custom without an amount, even if one was saved before', async () => {
    const draft = await createRequest({ budgetRange: 'custom', budgetPhp: 7000 });

    await expectError(patch(draft.id, { budgetRange: 'custom' }), 400, 'budgetAmount');
  });

  it('can change the amount alone when the saved range is custom', async () => {
    const draft = await createRequest();
    await patch(draft.id, { budgetRange: 'custom', budgetAmount: 6000 });

    const response = await patch(draft.id, { budgetAmount: 7000 });

    expect(response.body.request.budgetPhp).toBe(7000);
  });

  it('clears the amount when the range changes away from custom', async () => {
    const draft = await createRequest();
    await patch(draft.id, { budgetRange: 'custom', budgetAmount: 6000 });

    const response = await patch(draft.id, { budgetRange: '25k_50k' });

    expect(response.body.request).toMatchObject({ budgetRange: '25k_50k', budgetPhp: null });
  });

  it('keeps the saved amount when only answers are saved', async () => {
    const draft = await createRequest({ budgetPhp: 12000 });

    const response = await patch(draft.id, { intakeAnswers: { business_name: 'Bakery' } });

    expect(response.body.request.budgetPhp).toBe(12000);
  });
});

describe('POST /api/v1/requests/:id/submit', () => {
  const ready = { intakeAnswers: { business_name: 'Bakery' } };

  it('submits a draft and writes exactly one history row', async () => {
    const draft = await createRequest(ready);

    const response = await submit(draft.id);

    expect(response.status).toBe(200);
    expect(response.body.request).toMatchObject({ id: draft.id, status: 'submitted', lastStep: 1 });
    const history = await readHistory(draft.id);
    expect(history).toHaveLength(2);
    expect(history[1]).toEqual({ from_status: 'draft', to_status: 'submitted', created_by: CLIENT_A });
  });

  it('returns 409 the second time and adds no history', async () => {
    const draft = await createRequest(ready);
    await submit(draft.id);

    await expectError(submit(draft.id), 409);

    expect(await readHistory(draft.id)).toHaveLength(2);
  });

  it.each([
    ['business_name is missing', {}, 'business_name'],
    ['custom has no amount', { ...ready, budgetRange: 'custom' }, 'budgetAmount'],
    ['custom has a small amount', { ...ready, budgetRange: 'custom', budgetPhp: 100 }, '5,000'],
  ])('returns 400 when %s and stays a draft', async (_label, overrides, message) => {
    const draft = await createRequest(overrides);

    await expectError(submit(draft.id), 400, message);

    expect((await readRow(draft.id)).status).toBe('draft');
    expect(await readHistory(draft.id)).toHaveLength(1);
  });

  it('returns 404 for another client', async () => {
    const draft = await createRequest(ready);

    await expectError(submit(draft.id, tokenB), 404);

    expect((await readRow(draft.id)).status).toBe('draft');
  });

  it('returns 400 for a bad id', async () => {
    await expectError(submit('123'), 400);
  });
});

describe('admin_notes', () => {
  it('never appears in a client response', async () => {
    const draft = await createRequest({ intakeAnswers: { business_name: 'Bakery' } });
    await pool.query('UPDATE requests SET admin_notes = $1 WHERE id = $2', ['SECRET-NOTE', draft.id]);

    const responses = [
      await patch(draft.id, { projectType: 'api' }),
      await submit(draft.id),
      await send('get', `/${draft.id}`),
      await send('get', ''),
    ];

    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(response.text).not.toMatch(/SECRET-NOTE|adminNotes|admin_notes/);
    }
  });
});
