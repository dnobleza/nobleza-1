// Unit tests for the intake script. No database and no server: we call the functions directly.
const {
  PROJECT_TYPES,
  BUDGET_RANGES,
  QUESTIONS,
  checkAnswers,
} = require('../src/intake/intakeScript');

// Written out by hand on purpose: if a key or value in the script changes by accident, this fails.
const SINGLE = {
  project_goal: ['sell_online', 'get_customers', 'take_bookings', 'run_business_faster', 'not_sure'],
  page_count: ['1_3', '4_6', '7_plus', 'not_sure'],
  has_branding: ['yes', 'logo_only', 'no', 'not_sure'],
  has_domain: ['yes', 'no', 'not_sure'],
  product_count: ['under_30', '30_100', 'over_100', 'not_sure'],
  booking_target: ['appointments', 'classes', 'rooms_equipment', 'other'],
  booking_payment: ['yes', 'no', 'not_sure'],
  system_users: ['just_me', 'staff', 'customers', 'staff_and_customers'],
  mobile_platform: ['android', 'ios', 'both', 'not_sure'],
  mobile_has_system: ['yes', 'no', 'not_sure'],
  login_who: ['customers', 'staff', 'both', 'not_sure'],
  login_roles: ['yes', 'no', 'not_sure'],
  style: ['modern_minimal', 'bold_colorful', 'professional', 'not_sure'],
  timeline: ['1_month', '1_2_months', '3_plus', 'flexible', 'not_sure'],
};
const MULTI = {
  payment_methods: ['cards_ewallets', 'cod', 'bank_transfer', 'not_sure'],
  system_manages: ['records', 'orders', 'schedules', 'reports', 'other'],
  features: [
    'login',
    'payments',
    'booking',
    'admin_dashboard',
    'contact_form',
    'email_notifications',
    'other',
    'not_sure',
  ],
};
const TEXT_MAX = {
  project_type_other: 500,
  business_name: 100,
  business_description: 500,
  api_systems: 500,
  api_behavior: 500,
  features_other: 500,
  extra_notes: 1000,
};
const ALL_KEYS = [
  ...Object.keys(SINGLE),
  ...Object.keys(MULTI),
  ...Object.keys(TEXT_MAX),
  'references',
];

const LOGIN_KEYS = ['login_who', 'login_roles'];

const reference = (overrides = {}) => ({
  url: 'https://example.com',
  likes: ['colors'],
  mode: 'inspiration',
  ...overrides,
});

// login_who and login_roles are only valid together with the login feature.
function withLogin(key, value) {
  return LOGIN_KEYS.includes(key) ? { features: ['login'], [key]: value } : { [key]: value };
}

function expect400(answers, message) {
  let error;
  try {
    checkAnswers(answers);
  } catch (err) {
    error = err;
  }
  expect(error).toBeDefined();
  expect(error.statusCode).toBe(400);
  if (message) expect(error.message).toContain(message);
}

describe('the script', () => {
  it('has exactly the allowed keys', () => {
    expect(Object.keys(QUESTIONS).sort()).toEqual([...ALL_KEYS].sort());
  });

  it('lists the project types and budget ranges the database allows', () => {
    expect(PROJECT_TYPES).toContain('website');
    expect(BUDGET_RANGES).toEqual([
      'under_10k',
      '10k_25k',
      '25k_50k',
      '50k_100k',
      'above_100k',
      'custom',
      'not_sure',
    ]);
  });
});

describe('keys', () => {
  it('accepts an empty object', () => {
    expect(checkAnswers({})).toEqual({});
  });

  it.each(['pages', 'website', 'adminNotes', 'constructor', 'toString'])(
    'rejects the unknown key %s',
    (key) => expect400({ [key]: 'yes' }, 'Unknown intake answer')
  );

  // JSON.parse makes "__proto__" a normal key, which is how it would arrive over HTTP.
  it('rejects the key __proto__', () => {
    expect400(JSON.parse('{"__proto__": "yes"}'), 'Unknown intake answer');
  });

  it.each([
    ['a list', []],
    ['text', 'a'],
  ])('rejects %s instead of an object', (_label, value) => {
    expect400(value);
  });

  it('rejects more than 10 KB', () => {
    expect400({ extra_notes: 'a'.repeat(11000) }, '10 KB');
  });
});

describe('single choice answers', () => {
  const cases = Object.entries(SINGLE).flatMap(([key, values]) => values.map((v) => [key, v]));

  it.each(cases)('accepts %s = %s', (key, value) => {
    expect(checkAnswers(withLogin(key, value))[key]).toBe(value);
  });

  it.each(Object.keys(SINGLE))('rejects a wrong value for %s', (key) => {
    expect400(withLogin(key, 'nope'), key);
    expect400(withLogin(key, [SINGLE[key][0]]), key);
    expect400(withLogin(key, null), key);
  });
});

describe('multiple choice answers', () => {
  it.each(Object.entries(MULTI))('accepts every value of %s', (key, values) => {
    for (const value of values) {
      expect(checkAnswers({ [key]: [value] })[key]).toEqual([value]);
    }
  });

  it.each(Object.keys(MULTI))('rejects wrong shapes and values for %s', (key) => {
    const [first] = MULTI[key];
    expect400({ [key]: first }, key);
    expect400({ [key]: [] }, key);
    expect400({ [key]: ['nope'] }, key);
    expect400({ [key]: [first, first] }, key);
  });

  it.each(['payment_methods', 'features'])('does not combine not_sure in %s', (key) => {
    expect400({ [key]: [MULTI[key][0], 'not_sure'] }, 'not_sure');
  });
});

describe('text answers', () => {
  it.each(Object.entries(TEXT_MAX))('%s: trims and allows up to %i characters', (key, max) => {
    expect(checkAnswers({ [key]: `  ${'a'.repeat(max)}  ` })[key]).toBe('a'.repeat(max));
    expect400({ [key]: 'a'.repeat(max + 1) }, key);
    expect400({ [key]: '   ' }, key);
    expect400({ [key]: 5 }, key);
  });

  it('rejects a null character', () => {
    expect400({ business_name: `A${String.fromCharCode(0)}B` }, 'null characters');
  });

  it('rejects an unpaired surrogate', () => {
    expect400({ business_name: `A${String.fromCharCode(0xd800)}` }, 'unpaired surrogates');
  });
});

describe('login questions', () => {
  it.each(LOGIN_KEYS)('rejects %s when features does not include login', (key) => {
    expect400({ [key]: 'not_sure' }, 'login');
    expect400({ features: ['payments'], [key]: 'not_sure' }, 'login');
  });
});

describe('references', () => {
  it('accepts up to 3, with http and https links', () => {
    const references = [
      reference(),
      reference({ url: 'http://example.org/a?b=1', mode: 'match_closely' }),
      reference({ likes: ['layout', 'style', 'feature', 'everything'] }),
    ];
    expect(checkAnswers({ references }).references).toEqual(references);
  });

  it('accepts an empty list', () => {
    expect(checkAnswers({ references: [] }).references).toEqual([]);
  });

  it('rejects 4', () => {
    expect400({ references: Array(4).fill(reference()) }, 'at most 3');
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,hi',
    'ftp://example.com/file',
    'file:///etc/hosts',
    'mailto:a@example.com',
    'http:example.com',
    'example.com',
    'not a url',
    `https://example.com/${'a'.repeat(300)}`,
    123,
  ])('rejects the url %s', (url) => {
    expect400({ references: [reference({ url })] }, 'url');
  });

  it.each([
    ['a string instead of an object', 'https://example.com'],
    ['an unknown key', reference({ note: 'x' })],
    ['no url', { likes: ['colors'], mode: 'inspiration' }],
    ['no likes', { url: 'https://example.com', mode: 'inspiration' }],
    ['a wrong like', reference({ likes: ['price'] })],
    ['a wrong mode', reference({ mode: 'copy' })],
  ])('rejects %s', (_label, item) => {
    expect400({ references: [item] });
  });

  it('rejects something that is not a list', () => {
    expect400({ references: reference() }, 'references');
  });
});

describe('required at submit', () => {
  it('needs business_name only when submitting', () => {
    expect(() => checkAnswers({})).not.toThrow();
    expect(() => checkAnswers({}, { forSubmit: true })).toThrow('business_name');
    expect(() => checkAnswers({ business_name: 'Bakery' }, { forSubmit: true })).not.toThrow();
  });
});
