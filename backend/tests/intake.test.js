// GET /api/v1/intake/script: what the frontend chat is built from.
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');
const { signToken } = require('../src/utils/jwt');

const SCRIPT_URL = '/api/v1/intake/script';
const USER_ID = 'cccccccc-0000-0000-0000-000000000001';

afterAll(async () => {
  await pool.end();
});

function getAs(role) {
  return request(app)
    .get(SCRIPT_URL)
    .set('Authorization', `Bearer ${signToken(USER_ID, role)}`);
}

describe('GET /api/v1/intake/script', () => {
  it('returns 401 without a token', async () => {
    const response = await request(app).get(SCRIPT_URL);
    expect(response.status).toBe(401);
  });

  it('returns 403 for an admin', async () => {
    expect((await getAs('admin')).status).toBe(403);
  });

  it('returns the steps and request fields to a client', async () => {
    const response = await getAs('client');

    expect(response.status).toBe(200);
    const { steps, requestFields } = response.body.script;
    const questions = steps.flatMap((step) => step.questions ?? Object.values(step.groups).flat());
    expect(steps).toHaveLength(7);
    expect(questions.find((q) => q.id === 'business_name')).toMatchObject({
      type: 'text',
      maxLength: 100,
      requiredAtSubmit: true,
    });
    expect(requestFields.budgetRange.options).toContain('custom');
    expect(requestFields.projectType.options).toContain('website');
    expect(requestFields.budgetAmount).toEqual({ min: 5000, max: 100000000, onlyWith: 'custom' });
  });

  it('returns the price floor and the starter package', async () => {
    const response = await getAs('client');

    expect(response.body.pricing).toEqual({
      minProjectPrice: 5000,
      starterPackageShowBelow: 25000,
      starterPackage: {
        price: 5000,
        includes: [
          'One-page website',
          'Mobile-friendly design',
          'Contact form',
          'Simple template-based design',
        ],
        excludes: [
          'User login',
          'Online payments',
          'Admin dashboard',
          'Custom design',
          'Writing the content',
        ],
        clientSupplies: ['Text', 'Photos'],
      },
    });
  });
});
