// Migration: a draft may not have a budget yet. The chat saves the draft before it asks for one.
// Every request that is not a draft must still have a budget.

const CONSTRAINT = 'requests_budget_required_check';

exports.up = (pgm) => {
  pgm.alterColumn('requests', 'budget_range', { notNull: false });
  pgm.addConstraint('requests', CONSTRAINT, {
    check: "status = 'draft' OR budget_range IS NOT NULL",
  });
};

// NOT NULL can only come back once no row is empty, so missing budgets become not_sure first.
exports.down = (pgm) => {
  pgm.dropConstraint('requests', CONSTRAINT);
  pgm.sql(`UPDATE requests SET budget_range = 'not_sure' WHERE budget_range IS NULL`);
  pgm.alterColumn('requests', 'budget_range', { notNull: true });
};
