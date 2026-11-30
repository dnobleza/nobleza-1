const requestRepository = require('../repositories/request.repository');
const NotFoundError = require('../errors/NotFoundError');
const ConflictError = require('../errors/ConflictError');
const ValidationError = require('../errors/ValidationError');
const {
  checkAnswers,
  projectTypeFor,
  dropInactiveDetails,
} = require('../intake/intakeScript');
const { MIN_PROJECT_PRICE, MAX_BUDGET_AMOUNT } = require('../intake/pricing');
const { withTransaction } = require('../config/db');

// "Active" = still moving. Drafts and finished requests are left out.
const ACTIVE_STATUSES = ['submitted', 'in_review', 'quoted', 'in_progress'];

// Saves the request and its first history row together: both are saved, or neither.
// Expects validated input. clientId comes from the token, never from the request body.
function createRequest(clientId, input) {
  const status = input.draft ? 'draft' : 'submitted';

  return withTransaction(async (db) => {
    const request = await requestRepository.create(
      {
        clientId,
        status,
        title: input.title,
        // The project_kind answer wins over the projectType that was sent.
        projectType: projectTypeFor(input.intakeAnswers) ?? input.projectType,
        description: input.description,
        budgetRange: input.budgetRange,
        budgetPhp: input.budgetPhp,
        targetDeadline: input.targetDeadline,
        referenceLinks: input.referenceLinks,
        intakeAnswers: input.intakeAnswers,
      },
      db
    );
    await requestRepository.insertHistory(
      { requestId: request.id, fromStatus: null, toStatus: status, note: null, createdBy: clientId },
      db
    );
    return request;
  });
}

// Expects a validated limit (a whole number from 1 to 50).
function listRequests(clientId, { active, limit }) {
  const statuses = active ? ACTIVE_STATUSES : null;
  return requestRepository.findByClient({ clientId, statuses, limit });
}

// Returns the request with its history. Someone else's request gets the same 404 as a missing one.
async function getRequest(clientId, requestId) {
  const request = await requestRepository.findByIdForClient(requestId, clientId);
  if (!request) {
    throw new NotFoundError('Request not found');
  }
  const history = await requestRepository.findHistory(requestId);
  return { ...request, history };
}

// Locks the client's own draft until the transaction ends, so two calls cannot change it at once.
async function lockDraft(clientId, requestId, db) {
  const request = await requestRepository.findByIdForClientForUpdate(requestId, clientId, db);
  if (!request) {
    throw new NotFoundError('Request not found');
  }
  if (request.status !== 'draft') {
    throw new ConflictError('Only a draft can be changed or submitted');
  }
  return request;
}

// New answers replace old ones key by key. null removes a key.
function mergeAnswers(saved, changes = {}) {
  const merged = { ...saved, ...changes };
  return Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== null));
}

// The budget_php to save. Only "custom" may have an amount sent with it.
function nextBudgetPhp(current, changes) {
  // null clears the amount, whatever the range is.
  if (changes.budgetAmount === null) return null;
  const budgetRange = changes.budgetRange ?? current.budgetRange;
  if (changes.budgetAmount !== undefined) {
    if (budgetRange !== 'custom') {
      throw new ValidationError('budgetAmount is only allowed when budgetRange is custom');
    }
    return changes.budgetAmount;
  }
  // Switching to a range removes the old typed amount.
  if (changes.budgetRange !== undefined) return null;
  return current.budgetPhp;
}

// Expects validated changes. The merged result is checked again, because rules can span two saves.
async function updateDraft(clientId, requestId, changes) {
  await withTransaction(async (db) => {
    const current = await lockDraft(clientId, requestId, db);
    // A new kind of project removes the old detail answers, then the rest is checked as one set.
    const merged = mergeAnswers(current.intakeAnswers, changes.intakeAnswers);
    const kept = dropInactiveDetails(current.intakeAnswers, merged);
    const intakeAnswers = checkAnswers(mergeAnswers(kept, changes.intakeAnswers));
    await requestRepository.updateDraft(
      requestId,
      {
        projectType: projectTypeFor(intakeAnswers) ?? changes.projectType ?? current.projectType,
        budgetRange: changes.budgetRange ?? current.budgetRange,
        budgetPhp: nextBudgetPhp(current, changes),
        intakeAnswers,
      },
      db
    );
  });
  // Read after the commit, so the answer is exactly what GET would return.
  return getRequest(clientId, requestId);
}

// project_type needs no check here: the database never allows it to be empty.
function checkReadyToSubmit({ intakeAnswers, budgetRange, budgetPhp }) {
  checkAnswers(intakeAnswers, { forSubmit: true });

  // Only a draft may have no budget.
  if (budgetRange === null) {
    throw new ValidationError('budgetRange is required before submitting');
  }

  const hasAmount =
    budgetPhp !== null && budgetPhp >= MIN_PROJECT_PRICE && budgetPhp <= MAX_BUDGET_AMOUNT;
  if (budgetRange === 'custom' && !hasAmount) {
    const min = MIN_PROJECT_PRICE.toLocaleString('en-US');
    throw new ValidationError(`A custom budget needs a budgetAmount of at least ${min}`);
  }
}

// Status change and history row are saved together: both, or neither.
async function submitRequest(clientId, requestId) {
  await withTransaction(async (db) => {
    const current = await lockDraft(clientId, requestId, db);
    checkReadyToSubmit(current);
    await requestRepository.updateStatus(requestId, 'submitted', db);
    await requestRepository.insertHistory(
      { requestId, fromStatus: 'draft', toStatus: 'submitted', note: null, createdBy: clientId },
      db
    );
  });
  return getRequest(clientId, requestId);
}

module.exports = { createRequest, listRequests, getRequest, updateDraft, submitRequest };
