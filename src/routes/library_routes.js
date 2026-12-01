
const express = require('express');

const libraryController = require('../controllers/library_controller');

const {
    authenticateToken
} = require('../middlewares/auth_middleware');

const router = express.Router();

// All library endpoints require authentication
router.use(authenticateToken);

router.get('/', libraryController.getLibrary);

router.get('/:tmdbId', libraryController.getMovieStatus);

router.put('/:tmdbId', libraryController.saveMovie);

router.delete('/:tmdbId/rating', libraryController.removeRating);

router.delete('/:tmdbId', libraryController.removeMovie);

module.exports = router;
