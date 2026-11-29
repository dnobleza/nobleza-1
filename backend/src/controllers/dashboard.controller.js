const dashboardService = require('../services/dashboard.service');

// The client id always comes from the token (req.user.id).
async function getSummary(req, res) {
  const summary = await dashboardService.getSummary(req.user.id);
  res.status(200).json(summary);
}

module.exports = { getSummary };
