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
    const draft = await createRequest({
      intakeAnswers: { project_kind: 'business_website', business_name: 'Bakery' },
    });

    const response = await patch(draft.id, {
      budgetRange: '25k_50k',
      intakeAnswers: { page_count: '4_6', business_description: '  Bread  ' },
    });

    expect(response.status).toBe(200);
    expect(response.body.request).toMatchObject({
      id: draft.id,
      status: 'draft',
      projectType: 'website',
      budgetRange: '25k_50k',
      history: expect.any(Array),
    });
    expect(response.body.request.intakeAnswers).toEqual({
      project_kind: 'business_website',
      business_name: 'Bakery',
      page_count: '4_6',
      business_description: 'Bread',
    });
  });

  it('removes a key sent as null', async () => {
    const draft = await createRequest({
      intakeAnswers: { business_name: 'Bakery', business_description: 'Bread' },
    });

    const response = await patch(draft.id, { intakeAnswers: { business_description: null } });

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
    const longLink = {
      url: `https://example.com/${'€'.repeat(280)}`,
      likes: ['colors'],
      mode: 'inspiration',
    };
    const draft = await createRequest({
      intakeAnswers: {
        project_kind: 'api_connect',
        features: ['other'],
        business_description: wide,
        api_systems: wide,
        api_behavior: wide,
        features_other: wide,
        references: [longLink, longLink, longLink],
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
  const ready = { intakeAnswers: { project_kind: 'other', business_name: 'Bakery' } };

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
    ['project_kind is missing', { intakeAnswers: { business_name: 'Bakery' } }, 'project_kind'],
    ['business_name is missing', { intakeAnswers: { project_kind: 'other' } }, 'business_name'],
    ['budgetRange is missing', { ...ready, budgetRange: undefined }, 'budgetRange is required'],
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
    const draft = await createRequest({
      intakeAnswers: { project_kind: 'other', business_name: 'Bakery' },
    });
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

describe('a draft without a budget yet', () => {
  it('can be created without budgetRange', async () => {
    const draft = await createRequest({ budgetRange: undefined });

    expect(draft.budgetRange).toBeNull();
    expect((await readRow(draft.id)).budget_range).toBeNull();
  });

  it('can save answers and then the budget', async () => {
    const draft = await createRequest({ budgetRange: undefined });

    const answers = await patch(draft.id, { intakeAnswers: { business_name: 'Bakery' } });
    expect(answers.status).toBe(200);
    expect(answers.body.request.budgetRange).toBeNull();

    const budget = await patch(draft.id, { budgetRange: 'under_10k' });
    expect(budget.body.request.budgetRange).toBe('under_10k');
  });

  it.each([
    ['a request that is not a draft', { draft: false }],
    ['a draft with a wrong budgetRange', { draft: true, budgetRange: 'a_million' }],
  ])('is not allowed for %s', async (_label, overrides) => {
    await expectError(
      send('post', '', {
        title: 'Company website',
        projectType: 'website',
        description: 'A five page website.',
        ...overrides,
      }),
      400,
      'budgetRange'
    );
  });
});

describe('project_kind decides the projectType', () => {
  it('overrides the projectType sent when creating', async () => {
    const draft = await createRequest({ intakeAnswers: { project_kind: 'mobile_app' } });

    expect(draft.projectType).toBe('mobile_app');
  });

  it('is applied on PATCH, even over a projectType in the same body', async () => {
    const draft = await createRequest();

    const response = await patch(draft.id, {
      projectType: 'other',
      intakeAnswers: { project_kind: 'booking_system' },
    });

    expect(response.body.request.projectType).toBe('web_app');
  });

  it('follows the goal when the client was not sure', async () => {
    const draft = await createRequest({ intakeAnswers: { project_kind: 'not_sure' } });

    const response = await patch(draft.id, { intakeAnswers: { project_goal: 'take_bookings' } });

    expect(response.body.request.projectType).toBe('web_app');
  });
});

describe('changing the project kind', () => {
  const storeAnswers = {
    project_kind: 'online_store',
    business_name: 'Bakery',
    product_count: 'under_30',
    payment_methods: ['cod'],
    features: ['payments'],
  };

  it('removes the old detail answers and keeps the rest', async () => {
    const draft = await createRequest({ intakeAnswers: storeAnswers });

    const response = await patch(draft.id, { intakeAnswers: { project_kind: 'mobile_app' } });

    const expected = {
      project_kind: 'mobile_app',
      business_name: 'Bakery',
      features: ['payments'],
    };
    expect(response.status).toBe(200);
    expect(response.body.request.intakeAnswers).toEqual(expected);
    expect(response.body.request.projectType).toBe('mobile_app');
    expect((await readRow(draft.id)).intake_answers).toEqual(expected);
  });

  it('removes them when the goal changes too', async () => {
    const draft = await createRequest({
      intakeAnswers: {
        project_kind: 'not_sure',
        project_goal: 'sell_online',
        product_count: 'under_30',
      },
    });

    const response = await patch(draft.id, { intakeAnswers: { project_goal: 'get_customers' } });

    expect(response.body.request.intakeAnswers).toEqual({
      project_kind: 'not_sure',
      project_goal: 'get_customers',
    });
  });

  it('still rejects an old-group answer sent in the same PATCH', async () => {
    const draft = await createRequest({ intakeAnswers: storeAnswers });

    await expectError(
      patch(draft.id, { intakeAnswers: { project_kind: 'mobile_app', product_count: '30_100' } }),
      400,
      'product_count'
    );

    expect((await readRow(draft.id)).intake_answers).toEqual(storeAnswers);
  });
});

describe('PATCH /api/v1/requests/:id - removing with null', () => {
  const withLogin = { features: ['login'], login_who: 'staff', login_roles: 'yes' };

  it.each([
    ['login_who is still set', { features: ['payments'], login_roles: null }],
    ['login_roles is still set', { features: ['payments'], login_who: null }],
    ['features is removed and both are still set', { features: null }],
  ])('returns 400 when %s, and changes nothing', async (_label, intakeAnswers) => {
    const draft = await createRequest({ intakeAnswers: withLogin });

    await expectError(patch(draft.id, { intakeAnswers }), 400, 'login');

    expect((await readRow(draft.id)).intake_answers).toEqual(withLogin);
  });

  it('removes login when both follow-ups are null in the same PATCH', async () => {
    const draft = await createRequest({ intakeAnswers: withLogin });

    const response = await patch(draft.id, {
      intakeAnswers: { features: ['payments'], login_who: null, login_roles: null },
    });

    expect(response.status).toBe(200);
    expect((await readRow(draft.id)).intake_answers).toEqual({ features: ['payments'] });
  });

  it('lets a draft lose business_name, and then submit returns 400', async () => {
    const draft = await createRequest({
      intakeAnswers: { project_kind: 'other', business_name: 'Bakery' },
    });

    const response = await patch(draft.id, { intakeAnswers: { business_name: null } });

    expect(response.status).toBe(200);
    expect(response.body.request.intakeAnswers).toEqual({ project_kind: 'other' });
    await expectError(submit(draft.id), 400, 'business_name');
    expect((await readRow(draft.id)).status).toBe('draft');
  });

  it('clears budget_php with budgetAmount null, and then submit asks for an amount', async () => {
    const draft = await createRequest({
      budgetRange: 'custom',
      budgetPhp: 7000,
      intakeAnswers: { project_kind: 'other', business_name: 'Bakery' },
    });

    const response = await patch(draft.id, { budgetAmount: null });

    expect(response.status).toBe(200);
    expect(response.body.request).toMatchObject({ budgetRange: 'custom', budgetPhp: null });
    expect((await readRow(draft.id)).budget_php).toBeNull();
    await expectError(submit(draft.id), 400, 'budgetAmount');
  });

  it.each([
    ['the saved range is not custom', {}],
    ['the same PATCH picks another range', { budgetRange: '25k_50k' }],
  ])('accepts budgetAmount null when %s', async (_label, extra) => {
    const draft = await createRequest({ budgetPhp: 12000 });

    const response = await patch(draft.id, { ...extra, budgetAmount: null });

    expect(response.status).toBe(200);
    expect(response.body.request.budgetPhp).toBeNull();
  });

  it('rejects budgetRange null and changes nothing', async () => {
    const draft = await createRequest();

    await expectError(patch(draft.id, { budgetRange: null }), 400, 'budgetRange');

    expect((await readRow(draft.id)).budget_range).toBe('10k_25k');
  });
});

describe('POST /api/v1/requests/:id/submit - the api path', () => {
  const base = { project_kind: 'api_connect', business_name: 'Bakery' };
  const systems = { api_systems: 'Shop and stock' };
  const behavior = { api_behavior: 'Sync every order' };

  it.each([
    ['both are missing', {}, 'api_systems'],
    ['only api_behavior is missing', systems, 'api_behavior'],
    ['only api_systems is missing', behavior, 'api_systems'],
  ])('returns 400 when %s and stays a draft', async (_label, answers, message) => {
    const draft = await createRequest({ intakeAnswers: { ...base, ...answers } });

    await expectError(submit(draft.id), 400, `${message} is required before submitting`);

    expect((await readRow(draft.id)).status).toBe('draft');
    expect(await readHistory(draft.id)).toHaveLength(1);
  });

  it('returns 200 when both are present', async () => {
    const draft = await createRequest({ intakeAnswers: { ...base, ...systems, ...behavior } });

    const response = await submit(draft.id);

    expect(response.status).toBe(200);
    expect(response.body.request.status).toBe('submitted');
  });
});
