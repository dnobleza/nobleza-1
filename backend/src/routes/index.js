const express = require('express');
const authRoutes = require('./auth.routes');
const requestRoutes = require('./request.routes');
const adminRequestRoutes = require('./adminRequest.routes');
const dashboardRoutes = require('./dashboard.routes');
const intakeRoutes = require('./intake.routes');

// All feature endpoints live under /api/v1 (mounted in app.js).
const router = express.Router();

router.use('/auth', authRoutes);
router.use('/requests', requestRoutes);
router.use('/admin/requests', adminRequestRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/intake', intakeRoutes);

module.exports = router;
