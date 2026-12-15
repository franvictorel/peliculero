const profileRepository = require('../repositories/profile_repository');

const tmdbService = require('../services/tmdb_service');
const metadataService = require('../services/metadata_service');
const recommendationCache = require(
    '../services/recommendation_cache_service'
);

const MAX_DISPLAY_NAME_LENGTH = 60;
const MAX_BIO_LENGTH = 300;
const MAX_FAVORITES = 4;
const libraryRepository = require('../repositories/library_repository');


// ========================================
// VALIDATION HELPERS
// ========================================

function isValidUsername(username) {

    return typeof username === 'string'
        && /^[a-zA-Z0-9_]{3,30}$/.test(username);
}

function isValidTmdbId(id) {

    return Number.isSafeInteger(id)
        && id > 0
        && id <= 4294967295;
}


// ========================================
// GET PUBLIC PROFILE
// ========================================

async function getProfile(req, res) {
    res.set('Cache-Control', 'no-store');

    try {

        const { username } = req.params;

        if (!isValidUsername(username)) {

            return res.status(400).json({
                message: 'El nombre de usuario no es válido.'
            });
        }

        const profile =
            await profileRepository.findProfileByUsername(
                username
            );

        if (!profile) {

            return res.status(404).json({
                message: 'No encontramos ese usuario.'
            });
        }

        const [stats, favorites, recentActivity] =
            await Promise.all([

                profileRepository.getProfileStats(
                    profile.id
                ),

                profileRepository.getFavoriteMovies(
                    profile.id
                ),

                profileRepository.getRecentActivity(
                    profile.id
                )
            ]);

        return res.status(200).json({
            profile: { ...profile, isPremium: Number(profile.isPremium) === 1 },
            stats,
            favorites,
            recentActivity
        });

    } catch (error) {

        console.error(
            'Get profile error:',
            error.message
        );

        return res.status(500).json({
            message: 'No pudimos obtener el perfil.'
        });
    }
}


// ========================================
// UPDATE PERSONAL PROFILE
// ========================================

async function updateProfile(req, res) {
    res.set('Cache-Control', 'private, no-store');

    try {

        const userId = req.user.id;

        let { displayName, bio } = req.body || {};

        if (
            typeof displayName !== 'string' ||
            typeof bio !== 'string'
        ) {

            return res.status(400).json({
                message: 'Los datos del perfil no son válidos.'
            });
        }

        displayName = displayName.trim();
        bio = bio.trim();

        if (
            displayName.length >
            MAX_DISPLAY_NAME_LENGTH
        ) {

            return res.status(400).json({
                message: 'El nombre visible no puede superar los 60 caracteres.'
            });
        }

        if (bio.length > MAX_BIO_LENGTH) {

            return res.status(400).json({
                message: 'La biografía no puede superar los 300 caracteres.'
            });
        }

        const profile =
            await profileRepository.updateProfile(
                userId,
                {
                    displayName: displayName || null,
                    bio: bio || null
                }
            );

        if (!profile) {

            return res.status(404).json({
                message: 'El usuario no existe.'
            });
        }

        return res.status(200).json({
            message: 'Perfil actualizado correctamente.',
            profile: { ...profile, isPremium: Number(profile.isPremium) === 1 }
        });

    } catch (error) {

        console.error(
            'Update profile error:',
            error.message
        );

        return res.status(500).json({
            message: 'No pudimos actualizar el perfil.'
        });
    }
}


// ========================================
// UPDATE FAVORITE MOVIES
// ========================================

async function updateFavorites(req, res) {

    try {

        const userId = req.user.id;

        const { movieIds } = req.body || {};

        if (!Array.isArray(movieIds)) {

            return res.status(400).json({
                message: 'La selección de películas no es válida.'
            });
        }

        if (movieIds.length > MAX_FAVORITES) {

            return res.status(400).json({
                message: 'Podés seleccionar hasta cuatro películas favoritas.'
            });
        }

        if (!movieIds.every(isValidTmdbId)) {

            return res.status(400).json({
                message: 'Uno o más identificadores no son válidos.'
            });
        }

        const uniqueIds = new Set(movieIds);

        if (uniqueIds.size !== movieIds.length) {

            return res.status(400).json({
                message: 'No podés repetir películas favoritas.'
            });
        }

        // Obtain trusted movie information from TMDB

        let movies;

        try {

            movies = await Promise.all(

                movieIds.map(id =>
                    tmdbService.getMovieDetails(id)
                )
            );

        } catch (error) {

            if (error.message === 'TMDB API error: 404') {

                return res.status(404).json({
                    message: 'Una de las películas seleccionadas no existe.'
                });
            }

            console.error(
                'Favorite movies TMDB error:',
                error.message
            );

            return res.status(502).json({
                message: 'No pudimos obtener las películas desde TMDB.'
            });
        }

        const favorites =
            await profileRepository.replaceFavorites(
                userId,
                movies
            );

        for (const movie of movies) {

            await metadataService.synchronizeMovieSafely(movie);
        }

        recommendationCache.invalidate(userId);

        return res.status(200).json({
            message: 'Películas favoritas actualizadas.',
            favorites
        });

    } catch (error) {

        console.error(
            'Update favorites error:',
            error.message
        );

        return res.status(500).json({
            message: 'No pudimos guardar tus películas favoritas.'
        });
    }
}

// =========================
// GET PUBLIC LIBRARY
// =========================

async function getPublicLibrary(req, res) {

    const { username } = req.params;
    const { status } = req.query;

    if (!isValidUsername(username)) {

        return res.status(400).json({
            message: 'Nombre de usuario inválido.'
        });
    }

    if (
        status !== undefined
        && !['watchlist', 'watched'].includes(status)
    ) {

        return res.status(400).json({
            message: 'Estado de biblioteca inválido.'
        });
    }

    try {

        const profile =
            await profileRepository.findProfileByUsername(username);

        if (!profile) {

            return res.status(404).json({
                message: 'El usuario no existe.'
            });
        }

        const movies = await libraryRepository.getUserMovies(
            profile.id,
            status || null
        );

        return res.status(200).json({

            profile: {
                id: profile.id,
                username: profile.username,
                display_name: profile.display_name,
                avatar_url: profile.avatar_url
            },

            movies
        });

    } catch (error) {

        console.error('Error al obtener biblioteca pública:', error);

        return res.status(500).json({
            message: 'No se pudo obtener la biblioteca.'
        });
    }
}

module.exports = {
    getProfile,
    updateProfile,
    updateFavorites,
    getPublicLibrary
};