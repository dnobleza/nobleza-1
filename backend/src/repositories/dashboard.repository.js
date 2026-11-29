const { pool } = require('../config/db');

// Read-only report queries for the client dashboard. Nothing here writes.
// admin_notes and created_by are deliberately not selected anywhere in this file.

// One query, four counts. FILTER (WHERE ...) makes a count look only at the matching rows.
// count(*) gives a bigint, which pg returns as text, so ::int turns it into a number.
// With no GROUP BY there is always exactly one row, so a client with no requests gets zeros.
async function countByStatus(clientId) {
  const result = await pool.query(
    `SELECT
       count(*) FILTER (WHERE status IN ('submitted', 'in_review', 'quoted', 'in_progress'))::int AS active,
       count(*) FILTER (WHERE status = 'in_review')::int AS in_review,
       count(*) FILTER (WHERE status = 'completed')::int AS completed,
       count(*)::int AS total
     FROM requests
     WHERE client_id = $1
       AND status <> 'draft'`,
    [clientId]
  );
  const row = result.rows[0];
  return {
    active: row.active,
    inReview: row.in_review,
    completed: row.completed,
    total: row.total,
  };
}

// The newest history rows across this client's own requests, with each request's title.
// The id in ORDER BY decides between rows saved at the same time.
async function findRecentUpdates(clientId, limit) {
  const result = await pool.query(
    `SELECT h.id, h.request_id, r.title AS request_title, h.to_status, h.note, h.created_at
     FROM request_status_history h
     JOIN requests r ON r.id = h.request_id
     WHERE r.client_id = $1
       AND r.status <> 'draft'
       AND h.to_status <> 'draft'
     ORDER BY h.created_at DESC, h.id DESC
     LIMIT $2`,
    [clientId, limit]
  );
  return result.rows.map((row) => ({
    id: row.id,
    requestId: row.request_id,
    requestTitle: row.request_title,
    toStatus: row.to_status,
    note: row.note,
    createdAt: row.created_at,
  }));
}

module.exports = { countByStatus, findRecentUpdates };
