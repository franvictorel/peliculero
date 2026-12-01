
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

module.exports = {
    getPopularMovies
};
