const express = require('express');
const dashboardValidation = require('../validations/dashboard.validation');
const dashboardController = require('../controllers/dashboard.controller');
const { requireAuth, requireRole } = require('../middlewares/auth.middleware');

const router = express.Router();

// Every route below needs a logged-in client. Runs before any validation.
router.use(requireAuth, requireRole('client'));

router.get('/summary', dashboardValidation.validateSummaryQuery, dashboardController.getSummary);

module.exports = router;
