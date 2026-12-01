
const tmdbService = require('../services/tmdb_service');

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

        const result =
            await tmdbService.getRecommendations(filters);

        res.status(200).json(result);

    } catch (error) {
        console.error(error.message);

        res.status(502).json({
            error: 'No se pudieron obtener recomendaciones.'
        });
    }
}

module.exports = {
    getPopularMovies,
    getRecommendations
};
