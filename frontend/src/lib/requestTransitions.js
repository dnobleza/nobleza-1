// Which status an admin may move a request to. This is a COPY of
// backend/src/utils/requestTransitions.js, and a test checks they match.
// It only decides what to offer on screen: the backend still checks every move.
export const ADMIN_TRANSITIONS = {
  submitted: ['in_review', 'declined'],
  in_review: ['quoted', 'declined'],
  quoted: ['in_progress', 'declined'],
  in_progress: ['completed'],
};

// An empty list means the status is final.
export function adminNextStatuses(from) {
  return ADMIN_TRANSITIONS[from] ?? [];
}
