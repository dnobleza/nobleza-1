// Migration: replace the budget ranges with finer ones and add "custom" (a typed amount).
// The lists are written out here on purpose: a migration is a snapshot and must not change later.
// budget_php is not touched in either direction.

const CONSTRAINT = 'requests_budget_range_check';

exports.up = (pgm) => {
  // The old CHECK would refuse the new values, so it goes first.
  pgm.dropConstraint('requests', CONSTRAINT);

  // under_50k could be any amount below 50k, so we do not guess a new range for it.
  pgm.sql(`
    UPDATE requests
    SET budget_range = CASE budget_range
      WHEN 'under_50k' THEN 'not_sure'
      WHEN '100k_250k' THEN 'above_100k'
      WHEN 'above_250k' THEN 'above_100k'
    END
    WHERE budget_range IN ('under_50k', '100k_250k', 'above_250k')
  `);

  pgm.addConstraint('requests', CONSTRAINT, {
    check: `budget_range IN ('under_10k', '10k_25k', '25k_50k', '50k_100k',
      'above_100k', 'custom', 'not_sure')`,
  });
};

// Best effort: up() lost which rows were under_50k, 100k_250k or above_250k, so those cannot come back.
exports.down = (pgm) => {
  pgm.dropConstraint('requests', CONSTRAINT);

  pgm.sql(`
    UPDATE requests
    SET budget_range = CASE budget_range
      WHEN 'under_10k' THEN 'under_50k'
      WHEN '10k_25k' THEN 'under_50k'
      WHEN '25k_50k' THEN 'under_50k'
      WHEN 'above_100k' THEN 'not_sure'
      WHEN 'custom' THEN 'not_sure'
    END
    WHERE budget_range IN ('under_10k', '10k_25k', '25k_50k', 'above_100k', 'custom')
  `);

  pgm.addConstraint('requests', CONSTRAINT, {
    check: `budget_range IN ('under_50k', '50k_100k', '100k_250k', 'above_250k', 'not_sure')`,
  });
};
