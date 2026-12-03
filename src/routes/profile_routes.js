const express = require('express');

const profileController =
    require('../controllers/profile_controller');

const { authenticateToken } =
    require('../middlewares/auth_middleware');

const router = express.Router();


// ========================================
// PROTECTED ROUTES
// ========================================

router.put(
    '/me',
    authenticateToken,
    profileController.updateProfile
);

router.put(
    '/me/favorites',
    authenticateToken,
    profileController.updateFavorites
);


// ========================================
// PUBLIC ROUTES
// ========================================

router.get(
    '/:username/library',
    profileController.getPublicLibrary
);

router.get(
    '/:username',
    profileController.getProfile
);


module.exports = router;