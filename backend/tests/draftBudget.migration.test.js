// Checks the draft-budget-nullable migration: only a draft may have no budget, and the way back.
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

const CLIENT_ID = 'eeeeeeee-0000-0000-0000-000000000001';
const CHECK_VIOLATION = '23514'; // Postgres error code for a broken CHECK constraint

// Runs the real migration tool against the test database (setup-env.js points DATABASE_URL there).
function migrate(...args) {
  execFileSync(process.execPath, [MIGRATE_BIN, ...args, '-m', 'src/db/migrations'], {
    cwd: BACKEND_DIR,
    env: process.env,
    stdio: 'pipe',
  });
}

// Undoes draft-budget-nullable (and any migration added after it).
function migrateDownPastDraftBudget() {
  const files = fs.readdirSync(MIGRATIONS_DIR).sort();
  const index = files.findIndex((file) => file.endsWith('_draft-budget-nullable.js'));
  // Without this guard, a missing file would make "down" undo the wrong migration.
  if (index === -1) {
    throw new Error('The draft-budget-nullable migration file does not exist');
  }
  migrate('down', String(files.length - index));
}

function insertWithoutBudget(status) {
  return pool.query(
    `INSERT INTO requests (client_id, title, project_type, description, budget_range, status)
     VALUES ($1, 'Site', 'website', 'A five page website.', NULL, $2)`,
    [CLIENT_ID, status]
  );
}

beforeEach(async () => {
  await pool.query('DELETE FROM users');
  await pool.query(
    `INSERT INTO users (id, name, email, mobile_number, password_hash)
     VALUES ($1, 'Client', 'draft-budget@example.com', '+639171234567', 'not-a-real-hash')`,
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

describe('requests_budget_required_check', () => {
  it('allows a draft without a budget', async () => {
    await expect(insertWithoutBudget('draft')).resolves.toBeDefined();
  });

  it('refuses a submitted request without a budget', async () => {
    await expect(insertWithoutBudget('submitted')).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'requests_budget_required_check',
    });
  });
});

describe('draft-budget-nullable migration, down', () => {
  it('turns missing budgets into not_sure', async () => {
    await insertWithoutBudget('draft');

    migrateDownPastDraftBudget();

    const result = await pool.query('SELECT budget_range FROM requests');
    expect(result.rows).toEqual([{ budget_range: 'not_sure' }]);
  }, 30000);
});
