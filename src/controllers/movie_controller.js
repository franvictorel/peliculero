
const tmdbService = require('../services/tmdb_service');
const preferenceRepository = require(
    '../repositories/preference_repository'
);

async function getPopularMovies(req, res) {
    try {
        const movies = await tmdbService.getPopularMovies();

        res.status(200).json(movies);

    } catch (error) {
        console.error(error.message);

        res.status(502).json({
            error: 'No se pudieron obtener las películas.'
        });
    }
}

async function getRecommendations(req, res) {
    const {
        genre = '',
        decade = '',
        duration = '',
        rating = '',
        niche = 'false',
        surprise = 'false'
    } = req.query;

    const validGenres = [
        '', '28', '35', '18', '10749',
        '53', '27', '878'
    ];

    const validDecades = [
        '',
        '1920',
        '1930',
        '1940',
        '1950',
        '1960',
        '1970',
        '1980',
        '1990',
        '2000',
        '2010',
        '2020'
    ]

    const validDurations = [
        '', 'short', 'medium', 'long'
    ];

    const validRatings = [
        '', '6', '7', '8', '9'
    ];

    const validBooleans = [
        'true', 'false'
    ];

    if (
        !validGenres.includes(genre) ||
        !validDecades.includes(decade) ||
        !validDurations.includes(duration) ||
        !validRatings.includes(rating) ||
        !validBooleans.includes(niche) ||
        !validBooleans.includes(surprise)
    ) {
        return res.status(400).json({
            error: 'Los filtros seleccionados no son válidos.'
        });
    }

    try {
        const filters = surprise === 'true'
            ? {
                surprise: true
            }
            : {
                genre,
                decade,
                duration,
                rating,
                niche: niche === 'true'
            };

        let excludedMovieIds = [];

        if (req.user) {

            const tasteMovies =
                await preferenceRepository.getTasteMovies(
                    req.user.id
                );

            excludedMovieIds = tasteMovies.map(
                movie => Number(movie.tmdb_id)
            );
        }

        const result =
            await tmdbService.getRecommendations(
                filters,
                excludedMovieIds
            );

        res.set('Cache-Control', 'private, no-store');

        res.status(200).json(result);

    } catch (error) {
        console.error(error.message);

        res.status(502).json({
            error: 'No se pudieron obtener recomendaciones.'
        });
    }
}

// ========================================
// SEARCH MOVIES
// ========================================

async function searchMovies(req, res) {

    const { q = '', page = '1' } = req.query;

    if (typeof q !== 'string') {

        return res.status(400).json({
            error: 'La búsqueda no es válida.'
        });
    }

    const query = q.trim();

    if (query.length < 2 || query.length > 150) {

        return res.status(400).json({
            error: 'La búsqueda debe tener entre 2 y 150 caracteres.'
        });
    }

    const pageNumber = Number(page);

    if (
        typeof page !== 'string' ||
        !/^\d+$/.test(page) ||
        !Number.isInteger(pageNumber) ||
        pageNumber < 1 ||
        pageNumber > 500
    ) {

        return res.status(400).json({
            error: 'El número de página no es válido.'
        });
    }

    try {

        const result = await tmdbService.searchMovies(
            query,
            pageNumber
        );

        return res.status(200).json(result);

    } catch (error) {

        console.error(error.message);

        return res.status(502).json({
            error: 'No se pudo realizar la búsqueda.'
        });
    }
}


// ========================================
// MOVIE DETAILS
// ========================================

async function getMovieDetails(req, res) {

    const { id } = req.params;

    const movieId = Number(id);

    if (
        !/^\d+$/.test(id) ||
        !Number.isSafeInteger(movieId) ||
        movieId <= 0 ||
        movieId > 4294967295
    ) {

        return res.status(400).json({
            error: 'El identificador de la película no es válido.'
        });
    }

    try {

        const movie = await tmdbService.getMovieDetails(
            movieId
        );

        return res.status(200).json({
            movie
        });

    } catch (error) {

        if (error.message === 'TMDB API error: 404') {

            return res.status(404).json({
                error: 'No encontramos esa película.'
            });
        }

        console.error(error.message);

        return res.status(502).json({
            error: 'No se pudieron obtener los detalles de la película.'
        });
    }
}

module.exports = {
    getPopularMovies,
    getRecommendations,
    searchMovies,
    getMovieDetails
};