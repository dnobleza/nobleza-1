// The "Start a project" script. This is the ONE place that lists the questions, the allowed answers
// and their limits. The frontend chat is built from it, and the server checks answers against it.

const ValidationError = require('../errors/ValidationError');
const { isPlainObject, rejectText, NULL_CHAR, UNPAIRED_SURROGATE } = require('../utils/text');
const { MIN_PROJECT_PRICE, MAX_BUDGET_AMOUNT } = require('./pricing');

// Must match the CHECK constraints in the database: project types come from the create-requests
// migration, budget ranges from the budget-tiers migration.
const PROJECT_TYPES = [
  'website',
  'web_app',
  'mobile_app',
  'automation',
  'ui_ux',
  'maintenance',
  'api',
  'other',
  'not_sure',
];
// "custom" = the client typed an exact amount.
const BUDGET_RANGES = [
  'under_10k',
  '10k_25k',
  '25k_50k',
  '50k_100k',
  'above_100k',
  'custom',
  'not_sure',
];

const MAX_INTAKE_BYTES = 10 * 1024;
const MAX_URL = 300;
const YES_NO = ['yes', 'no', 'not_sure'];

// Small helpers so each question below fits on a line or two.
const single = (id, options, extra) => ({ id, type: 'single', options, ...extra });
const multi = (id, options, extra) => ({ id, type: 'multi', options, ...extra });
const text = (id, maxLength, extra) => ({ id, type: 'text', maxLength, ...extra });

// "requires" = the answer is only allowed when another answer includes a value.
const NEEDS_LOGIN = { requires: { key: 'features', includes: 'login' } };

// The shape of one entry in "references".
const REFERENCE_FIELDS = {
  url: { type: 'url', maxLength: MAX_URL },
  likes: multi('likes', ['colors', 'layout', 'style', 'feature', 'everything']),
  mode: single('mode', ['inspiration', 'match_closely']),
};

// The steps only group the questions for the chat. Answers are saved flat: { page_count: '4_6' }.
const STEPS = [
  {
    id: 'goal',
    questions: [
      single('project_goal', [
        'sell_online',
        'get_customers',
        'take_bookings',
        'run_business_faster',
        'not_sure',
      ]),
      text('project_type_other', 500),
    ],
  },
  {
    id: 'business',
    questions: [
      text('business_name', 100, { requiredAtSubmit: true }),
      text('business_description', 500),
    ],
  },
  {
    id: 'website',
    questions: [
      single('page_count', ['1_3', '4_6', '7_plus', 'not_sure']),
      single('has_branding', ['yes', 'logo_only', 'no', 'not_sure']),
      single('has_domain', YES_NO),
    ],
  },
  {
    id: 'store',
    questions: [
      single('product_count', ['under_30', '30_100', 'over_100', 'not_sure']),
      multi('payment_methods', ['cards_ewallets', 'cod', 'bank_transfer', 'not_sure']),
    ],
  },
  {
    id: 'booking',
    questions: [
      single('booking_target', ['appointments', 'classes', 'rooms_equipment', 'other']),
      single('booking_payment', YES_NO),
    ],
  },
  {
    id: 'system',
    questions: [
      single('system_users', ['just_me', 'staff', 'customers', 'staff_and_customers']),
      multi('system_manages', ['records', 'orders', 'schedules', 'reports', 'other']),
    ],
  },
  {
    id: 'mobile',
    questions: [
      single('mobile_platform', ['android', 'ios', 'both', 'not_sure']),
      single('mobile_has_system', YES_NO),
    ],
  },
  {
    id: 'api',
    questions: [text('api_systems', 500), text('api_behavior', 500)],
  },
  {
    id: 'features',
    questions: [
      multi('features', [
        'login',
        'payments',
        'booking',
        'admin_dashboard',
        'contact_form',
        'email_notifications',
        'other',
        'not_sure',
      ]),
      text('features_other', 500),
      single('login_who', ['customers', 'staff', 'both', 'not_sure'], NEEDS_LOGIN),
      single('login_roles', YES_NO, NEEDS_LOGIN),
    ],
  },
  {
    id: 'references',
    questions: [{ id: 'references', type: 'urls', maxItems: 3, fields: REFERENCE_FIELDS }],
  },
  {
    id: 'style',
    questions: [single('style', ['modern_minimal', 'bold_colorful', 'professional', 'not_sure'])],
  },
  {
    id: 'timeline',
    questions: [single('timeline', ['1_month', '1_2_months', '3_plus', 'flexible', 'not_sure'])],
  },
  {
    id: 'notes',
    questions: [text('extra_notes', 1000)],
  },
];

// Every question by its id, for example QUESTIONS.page_count. Built from STEPS: no second list.
const QUESTIONS = Object.fromEntries(
  STEPS.flatMap((step) => step.questions).map((question) => [question.id, question])
);

function checkSingle(value, question, name) {
  if (!question.options.includes(value)) {
    throw new ValidationError(`${name} must be one of: ${question.options.join(', ')}`);
  }
  return value;
}

function checkMulti(value, question, name) {
  const allKnown =
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => question.options.includes(item));
  // A Set keeps each value once, so a smaller size means something was repeated.
  if (!allKnown || new Set(value).size !== value.length) {
    throw new ValidationError(
      `${name} must be a list without repeats of: ${question.options.join(', ')}`
    );
  }
  if (value.includes('not_sure') && value.length > 1) {
    throw new ValidationError(`${name}: not_sure cannot be combined with other values`);
  }
  return value;
}

function checkText(value, question, name) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (trimmed.length < 1 || trimmed.length > question.maxLength) {
    throw new ValidationError(`${name} must be text of 1 to ${question.maxLength} characters`);
  }
  return trimmed;
}

// Only http:// and https:// links. The server never opens them.
function checkUrl(value, name) {
  const url = typeof value === 'string' ? value.trim() : '';
  if (url.length > MAX_URL || !/^https?:\/\//i.test(url) || !URL.canParse(url)) {
    throw new ValidationError(
      `${name} must be an http:// or https:// url of at most ${MAX_URL} characters`
    );
  }
  return url;
}

function checkReference(value) {
  const allowed = Object.keys(REFERENCE_FIELDS);
  if (!isPlainObject(value) || Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new ValidationError(`Each of the references must be { ${allowed.join(', ')} }`);
  }
  return {
    url: checkUrl(value.url, 'references url'),
    likes: checkMulti(value.likes, REFERENCE_FIELDS.likes, 'references likes'),
    mode: checkSingle(value.mode, REFERENCE_FIELDS.mode, 'references mode'),
  };
}

function checkReferences(value, question) {
  if (!Array.isArray(value) || value.length > question.maxItems) {
    throw new ValidationError(`references must be a list of at most ${question.maxItems} items`);
  }
  return value.map(checkReference);
}

// Checks one answer and returns the cleaned value. Throws a 400 for an unknown key or a bad value.
function checkAnswerValue(key, value) {
  // Object.hasOwn: "constructor" or "__proto__" must not count as questions.
  if (!Object.hasOwn(QUESTIONS, key)) {
    throw new ValidationError(`Unknown intake answer: ${key}`);
  }
  const question = QUESTIONS[key];
  if (question.type === 'single') return checkSingle(value, question, key);
  if (question.type === 'multi') return checkMulti(value, question, key);
  if (question.type === 'text') return checkText(value, question, key);
  return checkReferences(value, question);
}

// Checks on the object as a whole, before looking at single answers.
function checkAnswersObject(answers) {
  if (!isPlainObject(answers)) {
    throw new ValidationError('intakeAnswers must be an object');
  }
  if (Buffer.byteLength(JSON.stringify(answers), 'utf8') > MAX_INTAKE_BYTES) {
    throw new ValidationError('intakeAnswers must be at most 10 KB');
  }
  rejectText({ intakeAnswers: answers }, NULL_CHAR, 'null characters');
  rejectText({ intakeAnswers: answers }, UNPAIRED_SURROGATE, 'unpaired surrogates');
}

// Checks a complete set of answers and returns the cleaned copy.
// forSubmit: true also demands the answers marked requiredAtSubmit.
function checkAnswers(answers, { forSubmit = false } = {}) {
  checkAnswersObject(answers);

  const cleaned = {};
  for (const [key, value] of Object.entries(answers)) {
    cleaned[key] = checkAnswerValue(key, value);
  }

  for (const question of Object.values(QUESTIONS)) {
    const { id, requires, requiredAtSubmit } = question;
    const answered = Object.hasOwn(cleaned, id);
    // "?." gives undefined instead of an error when there is no features answer.
    if (answered && requires && !cleaned[requires.key]?.includes(requires.includes)) {
      throw new ValidationError(
        `${id} is only allowed when ${requires.key} includes ${requires.includes}`
      );
    }
    if (forSubmit && requiredAtSubmit && !answered) {
      throw new ValidationError(`${id} is required before submitting`);
    }
  }
  return cleaned;
}

// What GET /intake/script sends to the frontend.
function getPublicScript() {
  return {
    steps: STEPS,
    // Fields that are saved in their own columns, not in intakeAnswers.
    requestFields: {
      projectType: { options: PROJECT_TYPES },
      budgetRange: { options: BUDGET_RANGES },
      budgetAmount: { min: MIN_PROJECT_PRICE, max: MAX_BUDGET_AMOUNT, onlyWith: 'custom' },
    },
  };
}

module.exports = {
  PROJECT_TYPES,
  BUDGET_RANGES,
  QUESTIONS,
  checkAnswerValue,
  checkAnswersObject,
  checkAnswers,
  getPublicScript,
};
