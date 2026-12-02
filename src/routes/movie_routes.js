const express = require('express');
const movieController = require('../controllers/movie_controller');

const router = express.Router();

router.get(
    '/popular',
    movieController.getPopularMovies
);

router.get(
    '/recommendations',
    movieController.getRecommendations
);

router.get(
    '/search',
    movieController.searchMovies
);

router.get(
    '/details/:id',
    movieController.getMovieDetails
);

module.exports = router;