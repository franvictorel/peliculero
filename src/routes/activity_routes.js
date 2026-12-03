const express = require('express');

const activityController = require('../controllers/activity_controller');

const {
    authenticateToken
} = require('../middlewares/auth_middleware');

const router = express.Router();


// ========================================
// PERSONALIZED FEED
// ========================================

router.get(
    '/feed',
    authenticateToken,
    activityController.getFeed
);


module.exports = router;