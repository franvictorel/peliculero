const express = require('express');

const socialController = require('../controllers/social_controller');

const {
    authenticateToken
} = require('../middlewares/auth_middleware');

const router = express.Router();


// =========================
// PUBLIC ROUTES
// =========================

router.get(
    '/search',
    socialController.searchUsers
);

router.get(
    '/:username/followers',
    socialController.getFollowers
);

router.get(
    '/:username/following',
    socialController.getFollowing
);


// =========================
// PROTECTED ROUTES
// =========================

router.get(
    '/:username/follow-status',
    authenticateToken,
    socialController.getFollowStatus
);

router.put(
    '/:username/follow',
    authenticateToken,
    socialController.followUser
);

router.delete(
    '/:username/follow',
    authenticateToken,
    socialController.unfollowUser
);


module.exports = router;