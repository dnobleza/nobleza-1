const ValidationError = require('../errors/ValidationError');

// The summary takes no query parameters at all, so any name in req.query is a mistake.
function validateSummaryQuery(req, res, next) {
  const [unknown] = Object.keys(req.query);
  if (unknown !== undefined) {
    throw new ValidationError(`Unknown query parameter: ${unknown}`);
  }
  next();
}

module.exports = { validateSummaryQuery };
