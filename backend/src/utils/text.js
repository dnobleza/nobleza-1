// Checks on text and objects that more than one validator needs.
const ValidationError = require('../errors/ValidationError');

// A "plain object" is { ... }: not null and not an array.
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Two kinds of text we refuse. Postgres cannot store the null character, and an "unpaired surrogate"
// (half of a two-part character) is broken text: in intakeAnswers it makes the database fail.
// With the "u" flag, \p{Surrogate} matches only a half that has no partner.
const NULL_CHAR = /\u0000/;
const UNPAIRED_SURROGATE = /\p{Surrogate}/u;

// True if any text inside value matches the pattern. Looks inside lists and objects (keys and values).
function containsText(value, pattern) {
  if (typeof value === 'string') return pattern.test(value);
  if (typeof value !== 'object' || value === null) return false;
  return Object.entries(value).some(
    ([key, item]) => containsText(key, pattern) || containsText(item, pattern)
  );
}

// Throws a 400 naming the first field that contains such text.
function rejectText(fields, pattern, description) {
  const badField = Object.keys(fields).find((field) => containsText(fields[field], pattern));
  if (badField !== undefined) {
    throw new ValidationError(`${badField} must not contain ${description}`);
  }
}

module.exports = { isPlainObject, rejectText, NULL_CHAR, UNPAIRED_SURROGATE };
