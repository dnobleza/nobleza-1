const express = require('express');
const intakeController = require('../controllers/intake.controller');
const { requireAuth, requireRole } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(requireAuth, requireRole('client'));

router.get('/script', intakeController.getScript);

module.exports = router;
