// Checks the budget-tiers migration: the new CHECK, how old rows are remapped, and the way back.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../src/config/db');

const BACKEND_DIR = path.join(__dirname, '..');
const MIGRATIONS_DIR = path.join(BACKEND_DIR, 'src', 'db', 'migrations');
const MIGRATE_BIN = path.join(
  BACKEND_DIR,
  'node_modules',
  'node-pg-migrate',
  'bin',
  'node-pg-migrate.js'
);

const CLIENT_ID = 'bbbbbbbb-0000-0000-0000-000000000001';
const CHECK_VIOLATION = '23514'; // Postgres error code for a broken CHECK constraint

// Runs the real migration tool as a separate program. setup-env.js already pointed
// DATABASE_URL at the test database, and the child program inherits it.
function migrate(...args) {
  execFileSync(process.execPath, [MIGRATE_BIN, ...args, '-m', 'src/db/migrations'], {
    cwd: BACKEND_DIR,
    env: process.env,
    stdio: 'pipe',
  });
}

// Undoes budget-tiers (and any migration added after it).
function migrateDownPastBudgetTiers() {
  const files = fs.readdirSync(MIGRATIONS_DIR).sort();
  const index = files.findIndex((file) => file.endsWith('_budget-tiers.js'));
  // Without this guard, a missing file would make "down" undo the wrong migration.
  if (index === -1) {
    throw new Error('The budget-tiers migration file does not exist');
  }
  migrate('down', String(files.length - index));
}

function insertRequest(budgetRange, title = budgetRange) {
  return pool.query(
    `INSERT INTO requests (client_id, title, project_type, description, budget_range, budget_php)
     VALUES ($1, $2, 'website', 'A five page website.', $3, 12345)`,
    [CLIENT_ID, title, budgetRange]
  );
}

// Returns { title: { range, php } }. Each test uses the starting value as the title.
async function readBudgets() {
  const result = await pool.query('SELECT title, budget_range, budget_php FROM requests');
  return Object.fromEntries(
    result.rows.map((row) => [row.title, { range: row.budget_range, php: row.budget_php }])
  );
}

beforeEach(async () => {
  await pool.query('DELETE FROM users');
  await pool.query(
    `INSERT INTO users (id, name, email, mobile_number, password_hash)
     VALUES ($1, 'Client', 'migration@example.com', '+639171234567', 'not-a-real-hash')`,
    [CLIENT_ID]
  );
});

// Whatever happened in a test, leave the database fully migrated.
afterEach(async () => {
  await pool.query('DELETE FROM users');
  migrate('up');
});

afterAll(async () => {
  await pool.end();
});

describe('requests_budget_range_check', () => {
  it('accepts custom', async () => {
    await expect(insertRequest('custom')).resolves.toBeDefined();
  });

  it.each(['under_50k', '100k_250k', 'above_250k', 'a_million'])('rejects %s', async (value) => {
    await expect(insertRequest(value)).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'requests_budget_range_check',
    });
  });
});

describe('budget-tiers migration', () => {
  it('remaps old rows and leaves budget_php alone', async () => {
    migrateDownPastBudgetTiers();
    for (const value of ['under_50k', '50k_100k', '100k_250k', 'above_250k', 'not_sure']) {
      await insertRequest(value);
    }

    migrate('up');

    expect(await readBudgets()).toEqual({
      under_50k: { range: 'not_sure', php: 12345 },
      '50k_100k': { range: '50k_100k', php: 12345 },
      '100k_250k': { range: 'above_100k', php: 12345 },
      above_250k: { range: 'above_100k', php: 12345 },
      not_sure: { range: 'not_sure', php: 12345 },
    });
  }, 30000);

  it('goes back down, mapping new values to old ones', async () => {
    const newValues = [
      'under_10k',
      '10k_25k',
      '25k_50k',
      '50k_100k',
      'above_100k',
      'custom',
      'not_sure',
    ];
    for (const value of newValues) {
      await insertRequest(value);
    }

    migrateDownPastBudgetTiers();

    expect(await readBudgets()).toEqual({
      under_10k: { range: 'under_50k', php: 12345 },
      '10k_25k': { range: 'under_50k', php: 12345 },
      '25k_50k': { range: 'under_50k', php: 12345 },
      '50k_100k': { range: '50k_100k', php: 12345 },
      above_100k: { range: 'not_sure', php: 12345 },
      custom: { range: 'not_sure', php: 12345 },
      not_sure: { range: 'not_sure', php: 12345 },
    });
  }, 30000);
});
