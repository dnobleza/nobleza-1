// The words and the branching of the "Start a project" chat: steps, questions, labels and rules.
// Data only. The checks that use it are in intakeScript.js.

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

const MAX_URL = 300;
const MAX_OTHER = 500;

// Small helpers so each question below stays short.
// "target" says where the answer is saved: 'answer' means intakeAnswers[id].
const question = (id, type, prompt, extra) => ({ id, type, prompt, target: 'answer', ...extra });
const single = (id, prompt, options, extra) => question(id, 'single', prompt, { options, ...extra });
const multi = (id, prompt, options, extra) => question(id, 'multi', prompt, { options, ...extra });
const text = (id, prompt, maxLength, extra) => question(id, 'text', prompt, { maxLength, ...extra });

const option = (value, label, extra) => ({ value, label, ...extra });
const NOT_SURE = option('not_sure', 'Not sure yet');
const YES_NO = [option('yes', 'Yes'), option('no', 'No'), NOT_SURE];

// The box behind a "Something else" chip. It is only allowed when that chip is picked.
const otherText = (id, when) => text(id, 'Something else', MAX_OTHER, { when });

// "when" = the question is only asked, and the answer only allowed, if the rule is true.
// Three shapes: { key, equals }, { key, includes } and { key, isEmpty: true }.
const NEEDS_LOGIN = { when: { key: 'features', includes: 'login' } };

// "projectType" and "details" on an option: the type the request gets, and the detail group to ask.
const sets = (projectType, details) => (details ? { projectType, details } : { projectType });

const PROJECT_KINDS = [
  option('business_website', 'Business website', sets('website', 'website')),
  option('online_store', 'Online store', sets('website', 'store')),
  option('booking_system', 'Booking or appointment system', sets('web_app', 'booking')),
  option('business_system', 'A system for my business', sets('web_app', 'system')),
  option('mobile_app', 'Mobile app', sets('mobile_app', 'mobile')),
  option('api_connect', 'Connect two systems (API)', sets('api', 'api')),
  option('other', 'Something else', sets('other')),
  // "Not sure yet" asks the goal question, and the goal decides.
  option('not_sure', 'Not sure yet', sets('not_sure')),
];

const PROJECT_GOALS = [
  option('sell_online', 'Sell products online', sets('website', 'store')),
  option('get_customers', 'Get more customers', sets('website', 'website')),
  option('take_bookings', 'Take bookings', sets('web_app', 'booking')),
  option('run_business_faster', 'Run my business faster', sets('web_app', 'system')),
  option('not_sure', 'Not sure yet', {
    ...sets('not_sure'),
    say: "No problem. We'll start with a simple website and shape it together.",
  }),
];

const BUDGET_OPTIONS = [
  option('under_10k', 'Under ₱10,000', { showStarterPackage: true }),
  option('10k_25k', '₱10,000 to ₱25,000'),
  option('25k_50k', '₱25,000 to ₱50,000'),
  option('50k_100k', '₱50,000 to ₱100,000'),
  option('above_100k', 'Above ₱100,000'),
  // "custom" = the client typed an exact amount.
  option('custom', "I'll type an amount"),
  NOT_SURE,
];
const BUDGET_RANGES = BUDGET_OPTIONS.map((item) => item.value);

// The question above the amount box. The minimum comes from pricing.js, so it is written only once.
const AMOUNT_PROMPT = `How much is your budget? (minimum ₱${MIN_PROJECT_PRICE.toLocaleString('en-US')})`;

// The shape of one entry in "references".
const REFERENCE_FIELDS = {
  url: { type: 'url', label: 'Link', maxLength: MAX_URL },
  likes: {
    id: 'likes',
    type: 'multi',
    label: 'What you like',
    options: [
      option('colors', 'Colors'),
      option('layout', 'Layout'),
      option('style', 'Overall style'),
      option('feature', 'A feature'),
      option('everything', 'Everything'),
    ],
  },
  mode: {
    id: 'mode',
    type: 'single',
    label: 'How to use it',
    options: [
      option('inspiration', 'Inspiration'),
      option('match_closely', 'Match it closely', {
        say: "We'll take inspiration from the layout and style, but we build your own original design.",
      }),
    ],
  },
};

// The 7 steps of the chat, in order. Answers are saved flat: { page_count: '4_6' }.
// The "details" step has groups instead of questions: only one group is asked.
const STEPS = [
  {
    id: 'build',
    title: 'What to build',
    questions: [
      single(
        'project_kind',
        "Hi, I'm Pilandok. I'll ask a few quick questions to shape your project. What do you want to build?",
        PROJECT_KINDS,
        { requiredAtSubmit: true, otherAnswer: 'project_type_other' }
      ),
      single(
        'project_goal',
        "That's okay, most people start here. What's the main goal?",
        PROJECT_GOALS,
        { when: { key: 'project_kind', equals: 'not_sure' } }
      ),
      otherText('project_type_other', { key: 'project_kind', equals: 'other' }),
    ],
  },
  {
    id: 'about',
    title: 'About you',
    questions: [
      text('business_name', "What's your business or project called?", 100, {
        requiredAtSubmit: true,
      }),
      text('business_description', 'What does it do, in a sentence or two?', 500, {
        optional: true,
      }),
    ],
  },
  {
    id: 'details',
    title: 'A few details',
    groups: {
      website: [
        single('page_count', 'How many pages do you think you need?', [
          option('1_3', '1 to 3'),
          option('4_6', '4 to 6'),
          option('7_plus', '7 or more'),
          NOT_SURE,
        ]),
        single('has_branding', 'Do you already have a logo and brand colors?', [
          option('yes', 'Yes'),
          option('logo_only', 'Logo only'),
          option('no', 'No'),
          NOT_SURE,
        ]),
        single('has_domain', 'Do you have a domain name and hosting?', YES_NO),
      ],
      store: [
        single('product_count', 'About how many products will you sell?', [
          option('under_30', 'Under 30'),
          option('30_100', '30 to 100'),
          option('over_100', 'More than 100'),
          NOT_SURE,
        ]),
        multi('payment_methods', 'How will customers pay?', [
          option('cards_ewallets', 'Cards and e-wallets'),
          option('cod', 'Cash on delivery'),
          option('bank_transfer', 'Bank transfer'),
          NOT_SURE,
        ]),
      ],
      booking: [
        single(
          'booking_target',
          'What gets booked?',
          [
            option('appointments', 'Appointments'),
            option('classes', 'Classes or sessions'),
            option('rooms_equipment', 'Rooms or equipment'),
            option('other', 'Something else'),
          ],
          { otherAnswer: 'booking_target_other' }
        ),
        otherText('booking_target_other', { key: 'booking_target', equals: 'other' }),
        single('booking_payment', 'Do customers pay when they book?', YES_NO),
      ],
      system: [
        single('system_users', 'Who will use it?', [
          option('just_me', 'Just me'),
          option('staff', 'My staff'),
          option('customers', 'My customers'),
          option('staff_and_customers', 'Staff and customers'),
        ]),
        multi(
          'system_manages',
          'What does it need to manage?',
          [
            option('records', 'Records and files'),
            option('orders', 'Orders or sales'),
            option('schedules', 'Schedules'),
            option('reports', 'Reports'),
            option('other', 'Something else'),
          ],
          { otherAnswer: 'system_manages_other' }
        ),
        otherText('system_manages_other', { key: 'system_manages', includes: 'other' }),
      ],
      mobile: [
        single('mobile_platform', 'Which phones?', [
          option('android', 'Android'),
          option('ios', 'iPhone'),
          option('both', 'Both'),
          NOT_SURE,
        ]),
        single(
          'mobile_has_system',
          'Do you already have a website or system it connects to?',
          YES_NO
        ),
      ],
      api: [
        // requiredInStep: the chat has no "Skip" here. requiredAtSubmit: the server demands it too,
        // but only when this group is the one being asked.
        text('api_systems', 'Which systems do you want to connect?', 500, {
          requiredInStep: true,
          requiredAtSubmit: true,
        }),
        text('api_behavior', 'What should happen between them?', 500, {
          requiredInStep: true,
          requiredAtSubmit: true,
        }),
      ],
    },
  },
  {
    id: 'features',
    title: 'Features',
    questions: [
      multi(
        'features',
        'What should it be able to do? Tick all that apply.',
        [
          option('login', 'User accounts and login'),
          option('payments', 'Online payments'),
          option('booking', 'Booking or appointments'),
          option('admin_dashboard', 'Admin dashboard'),
          option('contact_form', 'Contact or inquiry form'),
          option('email_notifications', 'Email notifications'),
          option('other', 'Something else'),
          NOT_SURE,
        ],
        { otherAnswer: 'features_other' }
      ),
      otherText('features_other', { key: 'features', includes: 'other' }),
      single(
        'login_who',
        'Who needs to log in?',
        [
          option('customers', 'Customers'),
          option('staff', 'My staff'),
          option('both', 'Both'),
          NOT_SURE,
        ],
        NEEDS_LOGIN
      ),
      single(
        'login_roles',
        'Do different users see different things?',
        [option('yes', 'Yes (for example admin and user)'), option('no', 'No'), NOT_SURE],
        NEEDS_LOGIN
      ),
    ],
  },
  {
    id: 'look',
    title: 'Look and feel',
    questions: [
      question('references', 'urls', 'Any websites you like? Paste up to 3 links.', {
        maxItems: 3,
        fields: REFERENCE_FIELDS,
        optional: true,
      }),
      single(
        'style',
        'Which style fits you best?',
        [
          option('modern_minimal', 'Modern and minimal'),
          option('bold_colorful', 'Bold and colorful'),
          option('professional', 'Professional and corporate'),
          NOT_SURE,
        ],
        { when: { key: 'references', isEmpty: true } }
      ),
    ],
  },
  {
    id: 'budget',
    title: 'Budget and timeline',
    questions: [
      // These two are saved in their own columns, so their target is not 'answer'.
      single('budget_range', 'Do you have a budget in mind?', BUDGET_OPTIONS, {
        target: 'budgetRange',
        requiredAtSubmit: true,
      }),
      question('budget_amount', 'amount', AMOUNT_PROMPT, {
        target: 'budgetAmount',
        min: MIN_PROJECT_PRICE,
        max: MAX_BUDGET_AMOUNT,
        requiredAtSubmit: true,
        when: { key: 'budgetRange', equals: 'custom' },
      }),
      single('timeline', 'When do you need it?', [
        option('1_month', 'Within 1 month'),
        option('1_2_months', '1 to 2 months'),
        option('3_plus', '3 months or more'),
        option('flexible', 'Flexible'),
        NOT_SURE,
      ]),
    ],
  },
  {
    id: 'review',
    title: 'Review',
    questions: [text('extra_notes', 'Anything else you want us to know?', 1000, { optional: true })],
  },
];

// Other things Pilandok says that do not belong to one question.
const MESSAGES = {
  afterSubmit:
    'Sent. Codehaus will review your request and get back to you. You can follow it in My requests.',
  clearDetailsWarning: 'Changing this will clear your answers for the details step.',
};

module.exports = { PROJECT_TYPES, BUDGET_RANGES, MAX_URL, STEPS, MESSAGES };
