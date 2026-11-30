// The "Start a project" script: the checks. The questions themselves are in intakeSteps.js, the ONE
// place that lists them. The frontend chat is built from it, and the server checks answers against it.

const ValidationError = require('../errors/ValidationError');
const { isPlainObject, rejectText, NULL_CHAR, UNPAIRED_SURROGATE } = require('../utils/text');
const { MIN_PROJECT_PRICE, MAX_BUDGET_AMOUNT } = require('./pricing');
const { PROJECT_TYPES, BUDGET_RANGES, MAX_URL, STEPS, MESSAGES } = require('./intakeSteps');

const MAX_INTAKE_BYTES = 10 * 1024;

// The detail groups of the "details" step: { website: [...], store: [...], ... }.
const DETAIL_GROUPS = STEPS.find((step) => step.groups).groups;

const ALL_QUESTIONS = STEPS.flatMap(
  (step) => step.questions ?? Object.values(step.groups).flat()
);

// Every intake answer by its id, for example QUESTIONS.page_count. Built from STEPS: no second list.
// Budget questions are left out: they are saved in columns, not in intakeAnswers.
const QUESTIONS = Object.fromEntries(
  ALL_QUESTIONS.filter((question) => question.target === 'answer').map((question) => [
    question.id,
    question,
  ])
);

// Which detail group a key belongs to, for example GROUP_OF.page_count is 'website'.
const GROUP_OF = Object.fromEntries(
  Object.entries(DETAIL_GROUPS).flatMap(([group, questions]) =>
    questions.map((question) => [question.id, group])
  )
);

// The option the client's answers point to. When they were not sure, the goal decides.
function chosenOption({ project_kind: kind, project_goal: goal }) {
  const source = kind === 'not_sure' && goal ? 'project_goal' : 'project_kind';
  const value = source === 'project_goal' ? goal : kind;
  // "?." gives undefined when there is no answer yet.
  return QUESTIONS[source].options.find((option) => option.value === value);
}

// undefined = the answers do not say what to build yet.
function projectTypeFor(answers) {
  return chosenOption(answers)?.projectType;
}

// undefined = no detail questions.
function detailGroupFor(answers) {
  return chosenOption(answers)?.details;
}

// When the detail group changes, the saved answers of the old group are removed.
// Returns the saved answers without them. "merged" is what the answers would be after the change.
function dropInactiveDetails(saved, merged) {
  const oldGroup = detailGroupFor(saved);
  if (!oldGroup || oldGroup === detailGroupFor(merged)) return saved;
  return Object.fromEntries(Object.entries(saved).filter(([key]) => GROUP_OF[key] !== oldGroup));
}

// Is the "when" rule of a question true for these answers?
function matchesWhen(when, answers) {
  const value = answers[when.key];
  if (when.isEmpty) return value === undefined || value.length === 0;
  if (when.includes !== undefined) return value?.includes(when.includes) === true;
  return value === when.equals;
}

function describeWhen({ key, equals, includes, isEmpty }) {
  if (isEmpty) return `${key} is empty`;
  if (includes !== undefined) return `${key} includes ${includes}`;
  return `${key} is ${equals}`;
}

const valuesOf = (question) => question.options.map((option) => option.value);

function checkSingle(value, question, name) {
  const allowed = valuesOf(question);
  if (!allowed.includes(value)) {
    throw new ValidationError(`${name} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function checkMulti(value, question, name) {
  const allowed = valuesOf(question);
  const allKnown =
    Array.isArray(value) && value.length > 0 && value.every((item) => allowed.includes(item));
  // A Set keeps each value once, so a smaller size means something was repeated.
  if (!allKnown || new Set(value).size !== value.length) {
    throw new ValidationError(`${name} must be a list without repeats of: ${allowed.join(', ')}`);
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
  const { fields } = QUESTIONS.references;
  const allowed = Object.keys(fields);
  if (!isPlainObject(value) || Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new ValidationError(`Each of the references must be { ${allowed.join(', ')} }`);
  }
  return {
    url: checkUrl(value.url, 'references url'),
    likes: checkMulti(value.likes, fields.likes, 'references likes'),
    mode: checkSingle(value.mode, fields.mode, 'references mode'),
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

// One answer against the rest: is it allowed to be there at all?
function checkAllowed(key, answers) {
  if (!appliesTo(key, answers)) {
    throw new ValidationError(`${key} does not apply to this kind of project`);
  }
  const { when } = QUESTIONS[key];
  if (when && !matchesWhen(when, answers)) {
    throw new ValidationError(`${key} is only allowed when ${describeWhen(when)}`);
  }
}

// A detail question only applies when its group is the chosen one. All others always apply.
function appliesTo(key, answers) {
  return !GROUP_OF[key] || GROUP_OF[key] === detailGroupFor(answers);
}

// Checks a complete set of answers and returns the cleaned copy.
// forSubmit: true also demands the answers marked requiredAtSubmit, where the question applies.
function checkAnswers(answers, { forSubmit = false } = {}) {
  checkAnswersObject(answers);

  const cleaned = {};
  for (const [key, value] of Object.entries(answers)) {
    cleaned[key] = checkAnswerValue(key, value);
  }

  for (const key of Object.keys(cleaned)) {
    checkAllowed(key, cleaned);
  }

  if (forSubmit) {
    const missing = Object.values(QUESTIONS).find(
      ({ id, requiredAtSubmit }) =>
        requiredAtSubmit && appliesTo(id, cleaned) && !Object.hasOwn(cleaned, id)
    );
    if (missing) {
      throw new ValidationError(`${missing.id} is required before submitting`);
    }
  }
  return cleaned;
}

// What GET /intake/script sends to the frontend.
function getPublicScript() {
  return {
    steps: STEPS,
    messages: MESSAGES,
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
  projectTypeFor,
  dropInactiveDetails,
  getPublicScript,
};
