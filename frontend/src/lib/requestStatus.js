// Shared facts about project requests. The values on the left are what the
// backend stores; the text on the right is what people read.

// The five stepper steps, in order. Cancelled and declined are NOT steps.
export const STEPS = [
  'submitted',
  'in_review',
  'quoted',
  'in_progress',
  'completed',
];

export const STATUS_LABELS = {
  submitted: 'Submitted',
  in_review: 'In review',
  quoted: 'Quoted',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  declined: 'Declined',
};

export const PROJECT_TYPE_LABELS = {
  website: 'Website',
  web_app: 'Web app',
  mobile_app: 'Mobile app',
  automation: 'Automation',
  ui_ux: 'UI/UX design',
  maintenance: 'Maintenance',
  api: 'API',
  other: 'Other',
  not_sure: 'Not sure yet',
};

export const BUDGET_LABELS = {
  under_10k: 'Under ₱10,000',
  '10k_25k': '₱10,000 to ₱25,000',
  '25k_50k': '₱25,000 to ₱50,000',
  '50k_100k': '₱50,000 to ₱100,000',
  above_100k: 'Above ₱100,000',
  custom: 'Custom amount',
  not_sure: 'Not sure yet',
};

// "₱50,000 to ₱100,000", plus the exact amount when the client typed one.
export function formatBudget(budgetRange, budgetPhp) {
  // A draft may not have a budget yet.
  if (budgetRange == null) return '—';
  const label = BUDGET_LABELS[budgetRange];
  // "== null" is true for both null and undefined.
  if (budgetPhp == null) return label;
  return `${label} (₱${budgetPhp.toLocaleString('en-US')})`;
}

// A short code people can quote in an email: the first 8 characters of the id.
export function shortReference(id) {
  return id.slice(0, 8).toUpperCase();
}

// 'submitted' -> 1 ... 'completed' -> 5. Anything else -> 0.
// indexOf returns -1 when the value is not in the list, and -1 + 1 = 0.
export function getStepNumber(status) {
  return STEPS.indexOf(status) + 1;
}
