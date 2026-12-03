
const libraryRepository = require('../repositories/library_repository');
const tmdbService = require('../services/tmdb_service');
const metadataService = require('../services/metadata_service');
const recommendationCache = require(
    '../services/recommendation_cache_service'
);

const VALID_STATUSES = ['watchlist', 'watched'];

// ========================================
// VALIDATE TMDB ID
// ========================================

function isValidTmdbId(id) {
    return Number.isSafeInteger(id)
        && id > 0
        && id <= 4294967295;
}

// ========================================
// SAVE OR UPDATE MOVIE
// ========================================

async function saveMovie(req, res) {
    try {
        const userId = req.user.id;
        const tmdbId = Number(req.params.tmdbId);

        let { status, rating = null } = req.body || {};

        if (!isValidTmdbId(tmdbId)) {
            return res.status(400).json({
                message: 'Identificador de película inválido.'
            });
        }

        if (
            rating !== null &&
            (!Number.isInteger(rating) ||
                rating < 1 ||
                rating > 10)
        ) {
            return res.status(400).json({
                message: 'La calificación debe ser un entero entre 1 y 10.'
            });
        }

        // Rating a movie automatically marks it as watched
        if (rating !== null) {
            status = 'watched';
        }

        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({
                message: 'Estado de película inválido.'
            });
        }

        let movie;

        try {
            movie = await tmdbService.getMovieDetails(tmdbId);
        } catch (error) {
            if (error.message === 'TMDB API error: 404') {
                return res.status(404).json({
                    message: 'La película no existe.'
                });
            }

            console.error('TMDB error:', error.message);

            return res.status(502).json({
                message: 'No se pudo obtener la información de la película.'
            });
        }

        const savedMovie = await libraryRepository.saveUserMovie(
            userId,
            movie,
            status,
            rating
        );

        await metadataService.synchronizeMovieSafely(movie);

        recommendationCache.invalidate(userId);

        return res.status(200).json({
            message: 'Película guardada correctamente.',
            movie: {
                tmdb_id: tmdbId,
                ...savedMovie
            }
        });

    } catch (error) {
        console.error('Save movie error:', error.message);

        return res.status(500).json({
            message: 'No se pudo guardar la película.'
        });
    }
}

// ========================================
// GET USER LIBRARY
// ========================================

async function getLibrary(req, res) {
    try {
        const userId = req.user.id;
        const { status } = req.query;

        if (
            status !== undefined &&
            !VALID_STATUSES.includes(status)
        ) {
            return res.status(400).json({
                message: 'Estado de película inválido.'
            });
        }

        const movies = await libraryRepository.getUserMovies(
            userId,
            status || null
        );

        return res.status(200).json({
            movies
        });

    } catch (error) {
        console.error('Get library error:', error.message);

        return res.status(500).json({
            message: 'No se pudo obtener la biblioteca.'
        });
    }
}

// ========================================
// GET MOVIE STATUS
// ========================================

async function getMovieStatus(req, res) {
    try {
        const userId = req.user.id;
        const tmdbId = Number(req.params.tmdbId);

        if (!isValidTmdbId(tmdbId)) {
            return res.status(400).json({
                message: 'Identificador de película inválido.'
            });
        }

        const movie = await libraryRepository.getUserMovie(
            userId,
            tmdbId
        );

        return res.status(200).json({
            movie
        });

    } catch (error) {
        console.error('Get movie status error:', error.message);

        return res.status(500).json({
            message: 'No se pudo obtener el estado de la película.'
        });
    }
}

// ========================================
// REMOVE RATING
// ========================================

async function removeRating(req, res) {
    try {
        const userId = req.user.id;
        const tmdbId = Number(req.params.tmdbId);

        if (!isValidTmdbId(tmdbId)) {
            return res.status(400).json({
                message: 'Identificador de película inválido.'
            });
        }

        const removed = await libraryRepository.removeRating(
            userId,
            tmdbId
        );

        if (!removed) {
            return res.status(404).json({
                message: 'No se encontró una película vista.'
            });
        }

        recommendationCache.invalidate(userId);

        return res.status(200).json({
            message: 'Calificación eliminada correctamente.'
        });

    } catch (error) {
        console.error('Remove rating error:', error.message);

        return res.status(500).json({
            message: 'No se pudo eliminar la calificación.'
        });
    }
}

// ========================================
// REMOVE MOVIE
// ========================================

async function removeMovie(req, res) {
    try {
        const userId = req.user.id;
        const tmdbId = Number(req.params.tmdbId);

        if (!isValidTmdbId(tmdbId)) {
            return res.status(400).json({
                message: 'Identificador de película inválido.'
            });
        }

        const removed = await libraryRepository.removeUserMovie(
            userId,
            tmdbId
        );

        if (!removed) {
            return res.status(404).json({
                message: 'La película no está en tu biblioteca.'
            });
        }

        recommendationCache.invalidate(userId);

        return res.status(200).json({
            message: 'Película eliminada de tu biblioteca.'
        });

    } catch (error) {
        console.error('Remove movie error:', error.message);

        return res.status(500).json({
            message: 'No se pudo eliminar la película.'
        });
    }
}

module.exports = {
    saveMovie,
    getLibrary,
    getMovieStatus,
    removeRating,
    removeMovie
};
