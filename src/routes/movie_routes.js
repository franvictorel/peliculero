
const express = require('express');
const movieController = require('../controllers/movie_controller');

const router = express.Router();

router.get('/popular', movieController.getPopularMovies);

router.get(
    '/recommendations',
    movieController.getRecommendations
);

module.exports = router;
