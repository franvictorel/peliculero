const express = require('express');

const reviewController = require('../controllers/review_controller');

const {
    authenticateToken,
    optionalAuthentication
} = require('../middlewares/auth_middleware');

const router = express.Router();


// ========================================
// PUBLIC ROUTES
// ========================================

router.get(
    '/movie/:tmdbId',
    optionalAuthentication,
    reviewController.getMovieReviews
);

router.get(
    '/user/:username',
    optionalAuthentication,
    reviewController.getUserReviews
);

router.get(
    '/:reviewId',
    optionalAuthentication,
    reviewController.getReviewById
);


// ========================================
// PROTECTED ROUTES
// ========================================

router.post(
    '/movie/:tmdbId',
    authenticateToken,
    reviewController.createReview
);

router.put(
    '/:reviewId',
    authenticateToken,
    reviewController.updateReview
);

router.delete(
    '/:reviewId',
    authenticateToken,
    reviewController.deleteReview
);

router.put(
    '/:reviewId/like',
    authenticateToken,
    reviewController.likeReview
);

router.delete(
    '/:reviewId/like',
    authenticateToken,
    reviewController.unlikeReview
);


module.exports = router;