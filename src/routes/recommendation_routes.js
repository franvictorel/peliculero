const express = require('express');

const recommendationController = require(
    '../controllers/recommendation_controller'
);

const { authenticateToken } = require(
    '../middlewares/auth_middleware'
);

const router = express.Router();


// ========================================
// PERSONALIZED RECOMMENDATIONS
// ========================================

router.get(
    '/personalized',
    authenticateToken,
    recommendationController.getPersonalizedRecommendations
);


module.exports = router;