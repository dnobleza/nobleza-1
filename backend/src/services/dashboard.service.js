const dashboardRepository = require('../repositories/dashboard.repository');

const RECENT_UPDATES_LIMIT = 5;

// clientId comes from the token, never from the request.
// The two queries don't depend on each other, so Promise.all runs them at the same time.
async function getSummary(clientId) {
  const [counts, recentUpdates] = await Promise.all([
    dashboardRepository.countByStatus(clientId),
    dashboardRepository.findRecentUpdates(clientId, RECENT_UPDATES_LIMIT),
  ]);
  return { counts, recentUpdates };
}

module.exports = { getSummary };
