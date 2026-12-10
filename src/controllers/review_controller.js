const reviewRepository = require('../repositories/review_repository');
const profileRepository = require('../repositories/profile_repository');
const tmdbService = require('../services/tmdb_service');
const metadataService = require('../services/metadata_service');
const recommendationCache = require('../services/recommendation_cache_service');


// ========================================
// CONSTANTS
// ========================================

const PAGE_SIZE = 20;
const MIN_REVIEW_LENGTH = 10;
const MAX_REVIEW_LENGTH = 3000;
const MAX_UNSIGNED_INT = 4294967295;


// ========================================
// VALIDATION HELPERS
// ========================================

function isValidId(id) {

    return (
        Number.isSafeInteger(id) &&
        id > 0 &&
        id <= MAX_UNSIGNED_INT
    );
}


function isValidUsername(username) {

    return (
        typeof username === 'string' &&
        /^[a-zA-Z0-9_]{3,30}$/.test(username)
    );
}


function validateReview(body) {

    const {
        content,
        containsSpoilers = false
    } = body ?? {};

    if (typeof content !== 'string') {

        return {
            error: 'El contenido de la reseña es obligatorio.'
        };
    }

    const trimmedContent = content.trim();

    const length = Array.from(trimmedContent).length;

    if (
        length < MIN_REVIEW_LENGTH ||
        length > MAX_REVIEW_LENGTH
    ) {

        return {
            error: 'La reseña debe tener entre 10 y 3000 caracteres.'
        };
    }

    if (typeof containsSpoilers !== 'boolean') {

        return {
            error: 'El indicador de spoilers debe ser booleano.'
        };
    }

    return {
        content: trimmedContent,
        containsSpoilers
    };
}


function getPagination(req) {

    const page = Number(req.query.page ?? 1);

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 500
    ) {
        return null;
    }

    return {
        page,
        limit: PAGE_SIZE + 1,
        offset: (page - 1) * PAGE_SIZE
    };
}


function paginatedResponse(reviews, page) {

    return {
        reviews: reviews.slice(0, PAGE_SIZE),

        pagination: {
            page,
            pageSize: PAGE_SIZE,
            hasMore: reviews.length > PAGE_SIZE && page < 500
        }
    };
}


function handleError(res, error) {

    console.error('Review error:', error.message);

    return res.status(500).json({
        message: 'Ocurrió un error al procesar las reseñas.'
    });
}


// ========================================
// CREATE REVIEW
// ========================================

async function createReview(req, res) {

    const userId = req.user.id;
    const tmdbId = Number(req.params.tmdbId);

    if (!isValidId(tmdbId)) {

        return res.status(400).json({
            message: 'El ID de la película no es válido.'
        });
    }

    const validation = validateReview(req.body);

    if (validation.error) {

        return res.status(400).json({
            message: validation.error
        });
    }

    try {

        const existingReview =
            await reviewRepository.getUserMovieReview(
                userId,
                tmdbId,
                userId
            );

        if (existingReview) {

            return res.status(409).json({
                message: 'Ya escribiste una reseña para esta película.'
            });
        }

        let movie;

        try {

            movie = await tmdbService.getMovieDetails(tmdbId);

        } catch (error) {

            if (error.message === 'TMDB API error: 404') {
                return res.status(404).json({
                    message: 'Película no encontrada.'
                });
            }

            console.error('TMDB error:', error.message);

            return res.status(502).json({
                message: 'No pudimos obtener los datos de la película.'
            });
        }

        if (!movie || Number(movie.id) !== tmdbId) {

            return res.status(502).json({
                message: 'No pudimos verificar la película.'
            });
        }

        const review = await reviewRepository.createReview(
            userId,
            movie,
            validation.content,
            validation.containsSpoilers
        );

        recommendationCache.invalidate(userId);

        await metadataService.synchronizeMovieSafely(movie);

        recommendationCache.invalidate(userId);

        return res.status(201).json({
            message: 'Reseña publicada correctamente.',
            review
        });

    } catch (error) {

        if (error.code === 'ER_DUP_ENTRY') {

            return res.status(409).json({
                message: 'Ya existe una reseña para esta película.'
            });
        }

        return handleError(res, error);
    }
}


// ========================================
// GET REVIEW BY ID
// ========================================

async function getReviewById(req, res) {

    const reviewId = Number(req.params.reviewId);
    const viewerId = req.user?.id ?? null;

    if (!isValidId(reviewId)) {

        return res.status(400).json({
            message: 'El ID de la reseña no es válido.'
        });
    }

    try {

        const review = await reviewRepository.getReviewById(
            reviewId,
            viewerId
        );

        if (!review) {

            return res.status(404).json({
                message: 'Reseña no encontrada.'
            });
        }

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json({ review });

    } catch (error) {

        return handleError(res, error);
    }
}


// ========================================
// GET MOVIE REVIEWS
// ========================================

async function getMovieReviews(req, res) {

    const tmdbId = Number(req.params.tmdbId);
    const viewerId = req.user?.id ?? null;

    if (!isValidId(tmdbId)) {

        return res.status(400).json({
            message: 'El ID de la película no es válido.'
        });
    }

    const pagination = getPagination(req);

    if (!pagination) {

        return res.status(400).json({
            message: 'La página solicitada no es válida.'
        });
    }

    try {

        const reviews = await reviewRepository.getMovieReviews(
            tmdbId,
            viewerId,
            pagination.limit,
            pagination.offset
        );

        const myReview = viewerId
            ? await reviewRepository.getUserMovieReview(
                viewerId,
                tmdbId,
                viewerId
            )
            : null;

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json({

            ...paginatedResponse(
                reviews,
                pagination.page
            ),

            myReview
        });

    } catch (error) {

        return handleError(res, error);
    }
}


// ========================================
// GET USER REVIEWS
// ========================================

async function getUserReviews(req, res) {

    const username = req.params.username;
    const viewerId = req.user?.id ?? null;

    if (!isValidUsername(username)) {

        return res.status(400).json({
            message: 'El nombre de usuario no es válido.'
        });
    }

    const pagination = getPagination(req);

    if (!pagination) {

        return res.status(400).json({
            message: 'La página solicitada no es válida.'
        });
    }

    try {

        const profile =
            await profileRepository.findProfileByUsername(
                username
            );

        if (!profile) {

            return res.status(404).json({
                message: 'Usuario no encontrado.'
            });
        }

        const reviews = await reviewRepository.getUserReviews(
            profile.id,
            viewerId,
            pagination.limit,
            pagination.offset
        );

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json(
            paginatedResponse(
                reviews,
                pagination.page
            )
        );

    } catch (error) {

        return handleError(res, error);
    }
}


// ========================================
// UPDATE REVIEW
// ========================================

async function updateReview(req, res) {

    const userId = req.user.id;
    const reviewId = Number(req.params.reviewId);

    if (!isValidId(reviewId)) {

        return res.status(400).json({
            message: 'El ID de la reseña no es válido.'
        });
    }

    const validation = validateReview(req.body);

    if (validation.error) {

        return res.status(400).json({
            message: validation.error
        });
    }

    try {

        const existingReview =
            await reviewRepository.getReviewById(
                reviewId,
                userId
            );

        if (!existingReview) {

            return res.status(404).json({
                message: 'Reseña no encontrada.'
            });
        }

        if (Number(existingReview.user_id) !== userId) {

            return res.status(403).json({
                message: 'No podés editar esta reseña.'
            });
        }

        const review = await reviewRepository.updateReview(
            reviewId,
            userId,
            validation.content,
            validation.containsSpoilers
        );

        if (!review) {

            return res.status(404).json({
                message: 'Reseña no encontrada.'
            });
        }

        return res.status(200).json({
            message: 'Reseña actualizada correctamente.',
            review
        });

    } catch (error) {

        return handleError(res, error);
    }
}


// ========================================
// DELETE REVIEW
// ========================================

async function deleteReview(req, res) {

    const userId = req.user.id;
    const reviewId = Number(req.params.reviewId);

    if (!isValidId(reviewId)) {

        return res.status(400).json({
            message: 'El ID de la reseña no es válido.'
        });
    }

    try {

        const review = await reviewRepository.getReviewById(
            reviewId,
            userId
        );

        if (!review) {

            return res.status(404).json({
                message: 'Reseña no encontrada.'
            });
        }

        if (Number(review.user_id) !== userId) {

            return res.status(403).json({
                message: 'No podés eliminar esta reseña.'
            });
        }

        const deleted = await reviewRepository.deleteReview(
            reviewId,
            userId
        );

        if (!deleted) {

            return res.status(404).json({
                message: 'Reseña no encontrada.'
            });
        }

        return res.status(200).json({
            message: 'Reseña eliminada correctamente.'
        });

    } catch (error) {

        return handleError(res, error);
    }
}


// ========================================
// LIKE / UNLIKE REVIEW
// ========================================

async function changeReviewLike(req, res, shouldLike) {

    const userId = req.user.id;
    const reviewId = Number(req.params.reviewId);

    if (!isValidId(reviewId)) {

        return res.status(400).json({
            message: 'El ID de la reseña no es válido.'
        });
    }

    try {

        const existingReview =
            await reviewRepository.getReviewById(
                reviewId,
                userId
            );

        if (!existingReview) {

            return res.status(404).json({
                message: 'Reseña no encontrada.'
            });
        }

        if (shouldLike) {

            await reviewRepository.likeReview(
                reviewId,
                userId
            );

        } else {

            await reviewRepository.unlikeReview(
                reviewId,
                userId
            );
        }

        const review = await reviewRepository.getReviewById(
            reviewId,
            userId
        );

        if (!review) {

            return res.status(404).json({
                message: 'Reseña no encontrada.'
            });
        }

        return res.status(200).json({
            reviewId,
            likedByMe: Boolean(review.liked_by_me),
            likesCount: Number(review.likes_count)
        });

    } catch (error) {

        if (error.code === 'ER_NO_REFERENCED_ROW_2') {

            return res.status(404).json({
                message: 'La reseña o el usuario ya no existe.'
            });
        }

        return handleError(res, error);
    }
}


async function likeReview(req, res) {

    return changeReviewLike(req, res, true);
}


async function unlikeReview(req, res) {

    return changeReviewLike(req, res, false);
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    createReview,
    getReviewById,
    getMovieReviews,
    getUserReviews,
    updateReview,
    deleteReview,
    likeReview,
    unlikeReview
};

