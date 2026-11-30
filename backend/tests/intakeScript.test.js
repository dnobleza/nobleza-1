// Unit tests for the intake script. No database and no server: we call the functions directly.
const {
  PROJECT_TYPES,
  BUDGET_RANGES,
  QUESTIONS,
  checkAnswers,
  projectTypeFor,
  dropInactiveDetails,
  getPublicScript,
} = require('../src/intake/intakeScript');

// Written out by hand on purpose: if a key or value in the script changes by accident, this fails.
const SINGLE = {
  project_kind: [
    'business_website',
    'online_store',
    'booking_system',
    'business_system',
    'mobile_app',
    'api_connect',
    'other',
    'not_sure',
  ],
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
  booking_target_other: 500,
  system_manages_other: 500,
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

const STORE = { project_kind: 'online_store' };
const WEBSITE = { project_kind: 'business_website' };
const BOOKING = { project_kind: 'booking_system' };
const SYSTEM = { project_kind: 'business_system' };
const MOBILE = { project_kind: 'mobile_app' };
const API = { project_kind: 'api_connect' };

// The other answers each key needs before it is allowed.
const NEEDS = {
  project_goal: { project_kind: 'not_sure' },
  project_type_other: { project_kind: 'other' },
  page_count: WEBSITE,
  has_branding: WEBSITE,
  has_domain: WEBSITE,
  product_count: STORE,
  payment_methods: STORE,
  booking_target: BOOKING,
  booking_target_other: { ...BOOKING, booking_target: 'other' },
  booking_payment: BOOKING,
  system_users: SYSTEM,
  system_manages: SYSTEM,
  system_manages_other: { ...SYSTEM, system_manages: ['other'] },
  mobile_platform: MOBILE,
  mobile_has_system: MOBILE,
  api_systems: API,
  api_behavior: API,
  features_other: { features: ['other'] },
  login_who: { features: ['login'] },
  login_roles: { features: ['login'] },
};

const withNeeds = (key, value) => ({ ...NEEDS[key], [key]: value });

const reference = (overrides = {}) => ({
  url: 'https://example.com',
  likes: ['colors'],
  mode: 'inspiration',
  ...overrides,
});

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

describe('the public script', () => {
  const script = getPublicScript();
  const allQuestions = script.steps.flatMap(
    (step) => step.questions ?? Object.values(step.groups).flat()
  );
  const find = (id) => allQuestions.find((question) => question.id === id);

  it('has the 7 steps in order', () => {
    expect(script.steps.map((step) => [step.id, step.title])).toEqual([
      ['build', 'What to build'],
      ['about', 'About you'],
      ['details', 'A few details'],
      ['features', 'Features'],
      ['look', 'Look and feel'],
      ['budget', 'Budget and timeline'],
      ['review', 'Review'],
    ]);
    expect(Object.keys(script.steps[2].groups)).toEqual([
      'website',
      'store',
      'booking',
      'system',
      'mobile',
      'api',
    ]);
  });

  it('gives every question a prompt and a target, and every option a label', () => {
    for (const question of allQuestions) {
      expect(question.prompt).toEqual(expect.any(String));
      expect(['answer', 'budgetRange', 'budgetAmount']).toContain(question.target);
      for (const option of question.options ?? []) {
        expect(option).toMatchObject({ value: expect.any(String), label: expect.any(String) });
      }
    }
  });

  it('uses the agreed wording', () => {
    expect(find('project_kind').prompt).toBe(
      "Hi, I'm Pilandok. I'll ask a few quick questions to shape your project. What do you want to build?"
    );
    expect(find('timeline').options[1]).toEqual({ value: '1_2_months', label: '1 to 2 months' });
    expect(script.messages.clearDetailsWarning).toBe(
      'Changing this will clear your answers for the details step.'
    );
    expect(script.messages.afterSubmit).toBe(
      'Sent. Codehaus will review your request and get back to you. You can follow it in My requests.'
    );
  });

  it('says which questions are required at submit, optional or required in their step', () => {
    const ids = (flag) => allQuestions.filter((q) => q[flag]).map((q) => q.id);

    expect(ids('requiredAtSubmit')).toEqual([
      'project_kind',
      'business_name',
      'api_systems',
      'api_behavior',
      'budget_range',
      'budget_amount',
    ]);
    expect(ids('optional')).toEqual(['business_description', 'references', 'extra_notes']);
    expect(ids('requiredInStep')).toEqual(['api_systems', 'api_behavior']);
  });

  it('asks for the typed amount with the minimum, and keeps the chip label', () => {
    expect(find('budget_amount').prompt).toBe('How much is your budget? (minimum ₱5,000)');
    expect(find('budget_range').options).toContainEqual({
      value: 'custom',
      label: "I'll type an amount",
    });
  });

  it('carries the branching rules', () => {
    expect(find('project_goal').when).toEqual({ key: 'project_kind', equals: 'not_sure' });
    expect(find('login_who').when).toEqual({ key: 'features', includes: 'login' });
    expect(find('style').when).toEqual({ key: 'references', isEmpty: true });
    expect(find('budget_amount')).toMatchObject({
      type: 'amount',
      target: 'budgetAmount',
      when: { key: 'budgetRange', equals: 'custom' },
    });
    expect(find('project_kind').options[1]).toEqual({
      value: 'online_store',
      label: 'Online store',
      projectType: 'website',
      details: 'store',
    });
    expect(find('budget_range').options[0]).toEqual({
      value: 'under_10k',
      label: 'Under ₱10,000',
      showStarterPackage: true,
    });
  });

  it('names the text key each "Something else" chip fills', () => {
    expect(find('project_kind').otherAnswer).toBe('project_type_other');
    expect(find('booking_target').otherAnswer).toBe('booking_target_other');
    expect(find('system_manages').otherAnswer).toBe('system_manages_other');
    expect(find('features').otherAnswer).toBe('features_other');
  });
});

describe('projectTypeFor', () => {
  it.each([
    ['business_website', 'website'],
    ['online_store', 'website'],
    ['booking_system', 'web_app'],
    ['business_system', 'web_app'],
    ['mobile_app', 'mobile_app'],
    ['api_connect', 'api'],
    ['other', 'other'],
    ['not_sure', 'not_sure'],
  ])('project_kind %s gives %s', (kind, type) => {
    expect(projectTypeFor({ project_kind: kind })).toBe(type);
  });

  it.each([
    ['sell_online', 'website'],
    ['get_customers', 'website'],
    ['take_bookings', 'web_app'],
    ['run_business_faster', 'web_app'],
    ['not_sure', 'not_sure'],
  ])('the goal %s gives %s', (goal, type) => {
    expect(projectTypeFor({ project_kind: 'not_sure', project_goal: goal })).toBe(type);
  });

  it('gives undefined without a project_kind', () => {
    expect(projectTypeFor({})).toBeUndefined();
  });
});

describe('detail answers', () => {
  it.each([
    ['without a project_kind', {}],
    ['from another group', MOBILE],
    ['for "other"', { project_kind: 'other' }],
    ['for a goal that is not sure', { project_kind: 'not_sure', project_goal: 'not_sure' }],
  ])('are rejected %s', (_label, context) => {
    expect400({ ...context, product_count: 'under_30' }, 'product_count');
  });

  it.each([
    ['sell_online', { product_count: 'under_30' }],
    ['get_customers', { page_count: '1_3' }],
    ['take_bookings', { booking_payment: 'yes' }],
    ['run_business_faster', { system_users: 'staff' }],
  ])('follow the goal %s', (goal, detail) => {
    const answers = { project_kind: 'not_sure', project_goal: goal, ...detail };

    expect(checkAnswers(answers)).toEqual(answers);
  });
});

describe('dropInactiveDetails', () => {
  const saved = { ...STORE, business_name: 'Bakery', product_count: 'under_30' };

  it('removes the old group when the group changes', () => {
    expect(dropInactiveDetails(saved, { ...saved, ...MOBILE })).toEqual({
      ...STORE,
      business_name: 'Bakery',
    });
  });

  it('keeps everything when the group stays the same', () => {
    const merged = { ...saved, project_kind: 'not_sure', project_goal: 'sell_online' };

    expect(dropInactiveDetails(saved, merged)).toEqual(saved);
  });
});

describe('questions that depend on another answer', () => {
  it.each([
    ['project_goal', { project_kind: 'online_store', project_goal: 'sell_online' }],
    ['project_type_other', { project_kind: 'mobile_app', project_type_other: 'A game' }],
    ['features_other', { features: ['payments'], features_other: 'Maps' }],
    ['booking_target_other', { ...BOOKING, booking_target: 'classes', booking_target_other: 'x' }],
    ['system_manages_other', { ...SYSTEM, system_manages: ['orders'], system_manages_other: 'x' }],
    ['login_who', { features: ['payments'], login_who: 'staff' }],
    ['login_roles', { login_roles: 'yes' }],
    ['style', { references: [reference()], style: 'professional' }],
  ])('rejects %s when its condition is not met', (key, answers) => {
    expect400(answers, key);
  });

  it('allows style when references is an empty list', () => {
    expect(() => checkAnswers({ references: [], style: 'professional' })).not.toThrow();
  });
});

describe('keys', () => {
  it('accepts an empty object', () => {
    expect(checkAnswers({})).toEqual({});
  });

  // budget_range is a question in the script, but it is saved in its own column.
  it.each(['pages', 'website', 'adminNotes', 'constructor', 'toString', 'budget_range'])(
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
    expect(checkAnswers(withNeeds(key, value))[key]).toBe(value);
  });

  it.each(Object.keys(SINGLE))('rejects a wrong value for %s', (key) => {
    expect400(withNeeds(key, 'nope'), key);
    expect400(withNeeds(key, [SINGLE[key][0]]), key);
    expect400(withNeeds(key, null), key);
  });
});

describe('multiple choice answers', () => {
  it.each(Object.entries(MULTI))('accepts every value of %s', (key, values) => {
    for (const value of values) {
      expect(checkAnswers(withNeeds(key, [value]))[key]).toEqual([value]);
    }
  });

  it.each(Object.keys(MULTI))('rejects wrong shapes and values for %s', (key) => {
    const [first] = MULTI[key];
    expect400(withNeeds(key, first), key);
    expect400(withNeeds(key, []), key);
    expect400(withNeeds(key, ['nope']), key);
    expect400(withNeeds(key, [first, first]), key);
  });

  it.each(['payment_methods', 'features'])('does not combine not_sure in %s', (key) => {
    expect400(withNeeds(key, [MULTI[key][0], 'not_sure']), 'not_sure');
  });
});

describe('text answers', () => {
  it.each(Object.entries(TEXT_MAX))('%s: trims and allows up to %i characters', (key, max) => {
    expect(checkAnswers(withNeeds(key, `  ${'a'.repeat(max)}  `))[key]).toBe('a'.repeat(max));
    expect400(withNeeds(key, 'a'.repeat(max + 1)), key);
    expect400(withNeeds(key, '   '), key);
    expect400(withNeeds(key, 5), key);
  });

  it('rejects a null character', () => {
    expect400({ business_name: `A${String.fromCharCode(0)}B` }, 'null characters');
  });

  it('rejects an unpaired surrogate', () => {
    expect400({ business_name: `A${String.fromCharCode(0xd800)}` }, 'unpaired surrogates');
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
  const submit = (answers) => () => checkAnswers(answers, { forSubmit: true });

  it('needs project_kind and business_name only when submitting', () => {
    expect(() => checkAnswers({})).not.toThrow();
    expect(submit({ business_name: 'Bakery' })).toThrow('project_kind');
    expect(submit({ project_kind: 'other' })).toThrow('business_name');
    expect(submit({ project_kind: 'other', business_name: 'Bakery' })).not.toThrow();
  });

  it('needs both API answers only on the api path', () => {
    const base = { ...API, business_name: 'Bakery' };

    expect(() => checkAnswers(base)).not.toThrow();
    expect(submit(base)).toThrow('api_systems');
    expect(submit({ ...base, api_systems: 'Shop and stock' })).toThrow('api_behavior');
    expect(submit({ ...base, api_behavior: 'Sync orders' })).toThrow('api_systems');
    expect(submit({ ...base, api_systems: 'a', api_behavior: 'b' })).not.toThrow();
    expect(submit({ ...STORE, business_name: 'Bakery' })).not.toThrow();
  });
});
