const express = require('express');

const diaryController = require('../controllers/diary_controller');

const {
    authenticateToken
} = require('../middlewares/auth_middleware');

const router = express.Router();

router.get(
    '/user/:username',
    diaryController.getUserViewings
);

router.get(
    '/movie/:tmdbId',
    authenticateToken,
    diaryController.getMovieViewings
);

router.post(
    '/movie/:tmdbId',
    authenticateToken,
    diaryController.createViewing
);

router.get(
    '/:viewingId',
    diaryController.getViewingById
);

router.put(
    '/:viewingId',
    authenticateToken,
    diaryController.updateViewing
);

router.delete(
    '/:viewingId',
    authenticateToken,
    diaryController.deleteViewing
);

module.exports = router;
