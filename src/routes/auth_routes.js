
const express = require('express');

const authController = require('../controllers/auth_controller');

const {
    authenticateToken
} = require('../middlewares/auth_middleware');

const {
    loginLimiter,
    registerLimiter
} = require('../middlewares/rate_limit_middleware');

const router = express.Router();

router.post(
    '/register',
    registerLimiter,
    authController.register
);

router.post(
    '/login',
    loginLimiter,
    authController.login
);

router.post(
    '/logout',
    authController.logout
);

router.get(
    '/me',
    authenticateToken,
    authController.getMe
);

module.exports = router;
