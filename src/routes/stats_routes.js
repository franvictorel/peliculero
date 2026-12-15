const express = require('express');

const {
    authenticateToken
} = require('../middlewares/auth_middleware');

const {
    requirePremium
} = require('../middlewares/premium_middleware');

const {
    getMyStats
} = require('../controllers/stats_controller');

const router = express.Router();

router.get(
    '/me',
    authenticateToken,
    requirePremium,
    getMyStats
);

module.exports = router;
