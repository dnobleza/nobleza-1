const ValidationError = require('../errors/ValidationError');
const {
  PROJECT_TYPES,
  BUDGET_RANGES,
  QUESTIONS,
  checkAnswerValue,
  checkAnswersObject,
  checkAnswers,
} = require('../intake/intakeScript');
const { MIN_PROJECT_PRICE, MAX_BUDGET_AMOUNT } = require('../intake/pricing');
const { isPlainObject, rejectText, NULL_CHAR, UNPAIRED_SURROGATE } = require('../utils/text');

const ALLOWED_FIELDS = [
  'title',
  'projectType',
  'description',
  'budgetRange',
  'budgetPhp',
  'targetDeadline',
  'referenceLinks',
  'intakeAnswers',
  'draft',
];
const UPDATE_FIELDS = ['projectType', 'budgetRange', 'budgetAmount', 'intakeAnswers'];

const MAX_BUDGET_PHP = 2147483647; // largest number an "integer" column can hold
const MAX_LINKS = 5;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Optional fields may be left out or sent as null.
function isMissing(value) {
  return value === undefined || value === null;
}

function readText(value, field, min, max) {
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} is required and must be text`);
  }
  const text = value.trim();
  if (text.length < min || text.length > max) {
    throw new ValidationError(`${field} must be ${min} to ${max} characters`);
  }
  return text;
}

function readChoice(value, field, choices) {
  if (!choices.includes(value)) {
    throw new ValidationError(`${field} must be one of: ${choices.join(', ')}`);
  }
  return value;
}

// A draft may not have a budget yet. A submitted request must.
function readBudgetRange(value, isDraft) {
  if (isDraft && isMissing(value)) return null;
  return readChoice(value, 'budgetRange', BUDGET_RANGES);
}

function readBudgetPhp(value) {
  if (isMissing(value)) return null;
  if (!Number.isInteger(value) || value < 0 || value > MAX_BUDGET_PHP) {
    throw new ValidationError(`budgetPhp must be a whole number from 0 to ${MAX_BUDGET_PHP}`);
  }
  return value;
}

// "2099-02-30" has the right shape but is not a day. JavaScript would roll it into March,
// so we convert to a date and back and check nothing changed.
function isRealDate(text) {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// Today's date in the Philippines as YYYY-MM-DD ("en-CA" writes dates that way).
function todayInManila() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}

function readTargetDeadline(value) {
  if (isMissing(value)) return null;
  if (typeof value !== 'string' || !DATE_PATTERN.test(value) || !isRealDate(value)) {
    throw new ValidationError('targetDeadline must be a real date as YYYY-MM-DD');
  }
  // Dates written as YYYY-MM-DD sort the same way as text, so < works.
  if (value < todayInManila()) {
    throw new ValidationError('targetDeadline must be today or later');
  }
  return value;
}

// Only web links. This blocks things like "javascript:..." that would be unsafe to click.
function isWebLink(value) {
  if (typeof value !== 'string' || !URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === 'http:' || protocol === 'https:';
}

function readReferenceLinks(value) {
  if (isMissing(value)) return [];
  if (!Array.isArray(value) || value.length > MAX_LINKS) {
    throw new ValidationError(`referenceLinks must be a list of at most ${MAX_LINKS} links`);
  }
  if (!value.every(isWebLink)) {
    throw new ValidationError('referenceLinks must only contain http or https links');
  }
  return value;
}

// Only keys and values from the intake script are accepted.
function readIntakeAnswers(value) {
  if (isMissing(value)) return {};
  return checkAnswers(value);
}

function readDraft(value) {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') {
    throw new ValidationError('draft must be true or false');
  }
  return value;
}

function rejectUnknownFields(body, allowed) {
  const unknown = Object.keys(body).find((key) => !allowed.includes(key));
  if (unknown !== undefined) {
    throw new ValidationError(`Unknown field: ${unknown}`);
  }
}

// On success, replaces req.body with the cleaned values.
function validateCreate(req, res, next) {
  const body = req.body ?? {};
  if (!isPlainObject(body)) {
    throw new ValidationError('Body must be a JSON object');
  }

  rejectUnknownFields(body, ALLOWED_FIELDS);

  const cleaned = {
    title: readText(body.title, 'title', 3, 120),
    projectType: readChoice(body.projectType, 'projectType', PROJECT_TYPES),
    description: readText(body.description, 'description', 5, 5000),
    budgetRange: readBudgetRange(body.budgetRange, body.draft === true),
    budgetPhp: readBudgetPhp(body.budgetPhp),
    targetDeadline: readTargetDeadline(body.targetDeadline),
    referenceLinks: readReferenceLinks(body.referenceLinks),
    intakeAnswers: readIntakeAnswers(body.intakeAnswers),
    draft: readDraft(body.draft),
  };

  // Checked after the rules above, so sizes are already limited.
  rejectText(cleaned, NULL_CHAR, 'null characters');
  rejectText(cleaned, UNPAIRED_SURROGATE, 'unpaired surrogates');

  req.body = cleaned;
  next();
}

// A whole number of pesos. Number.isInteger is false for text, decimals, NaN and Infinity.
function readBudgetAmount(value) {
  if (!Number.isInteger(value) || value < MIN_PROJECT_PRICE || value > MAX_BUDGET_AMOUNT) {
    const min = MIN_PROJECT_PRICE.toLocaleString('en-US');
    const max = MAX_BUDGET_AMOUNT.toLocaleString('en-US');
    throw new ValidationError(`budgetAmount must be a whole number from ${min} to ${max}`);
  }
  return value;
}

// For PATCH: each answer is either null ("remove it") or a value the script allows.
function readAnswerChanges(value) {
  checkAnswersObject(value);
  const changes = {};
  for (const [key, answer] of Object.entries(value)) {
    if (answer !== null) {
      changes[key] = checkAnswerValue(key, answer);
    } else if (Object.hasOwn(QUESTIONS, key)) {
      changes[key] = null;
    } else {
      throw new ValidationError(`Unknown intake answer: ${key}`);
    }
  }
  return changes;
}

// PATCH body: any of the update fields, at least one. req.body keeps only the fields that were sent.
function validateUpdate(req, res, next) {
  const body = req.body ?? {};
  if (!isPlainObject(body)) {
    throw new ValidationError('Body must be a JSON object');
  }
  rejectUnknownFields(body, UPDATE_FIELDS);
  if (Object.keys(body).length === 0) {
    throw new ValidationError(`Send at least one of: ${UPDATE_FIELDS.join(', ')}`);
  }

  const changes = {};
  if (body.projectType !== undefined) {
    changes.projectType = readChoice(body.projectType, 'projectType', PROJECT_TYPES);
  }
  if (body.budgetRange !== undefined) {
    changes.budgetRange = readChoice(body.budgetRange, 'budgetRange', BUDGET_RANGES);
  }
  if (body.budgetAmount !== undefined) {
    // null clears the saved amount. Picking "custom" in the same call still needs a real amount.
    const clears = body.budgetAmount === null && changes.budgetRange !== 'custom';
    changes.budgetAmount = clears ? null : readBudgetAmount(body.budgetAmount);
  }
  // Choosing "custom" means typing the amount in the same step.
  if (changes.budgetRange === 'custom' && changes.budgetAmount === undefined) {
    throw new ValidationError('budgetAmount is required when budgetRange is custom');
  }
  if (body.intakeAnswers !== undefined) {
    changes.intakeAnswers = readAnswerChanges(body.intakeAnswers);
  }

  req.body = changes;
  next();
}

// Express 5 does not allow replacing req.query, so the cleaned values go in res.locals.
// limit is ALWAYS set here: a missing limit must never reach the database (LIMIT NULL = no limit).
function validateListQuery(req, res, next) {
  const { limit = String(DEFAULT_LIMIT), active = 'false' } = req.query;
  const limitMessage = `limit must be a whole number from 1 to ${MAX_LIMIT}`;

  // Digits only. Rejects "abc", "1.5", "-1", "" and a repeated ?limit= (which arrives as an array).
  if (typeof limit !== 'string' || !/^\d+$/.test(limit)) {
    throw new ValidationError(limitMessage);
  }
  const limitNumber = Number(limit);
  if (limitNumber < 1 || limitNumber > MAX_LIMIT) {
    throw new ValidationError(limitMessage);
  }

  if (active !== 'true' && active !== 'false') {
    throw new ValidationError('active must be true or false');
  }

  res.locals.listOptions = { limit: limitNumber, active: active === 'true' };
  next();
}

// Stops a bad id here, so the database never sees it (it would answer with an error, a 500 for us).
function validateRequestId(req, res, next) {
  if (!UUID_PATTERN.test(req.params.id)) {
    throw new ValidationError('id must be a valid UUID');
  }
  next();
}

module.exports = {
  validateCreate,
  validateUpdate,
  validateListQuery,
  validateRequestId,
};
