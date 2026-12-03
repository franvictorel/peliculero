const tmdbService = require('./tmdb_service');

const metadataRepository = require(
    '../repositories/metadata_repository'
);


// ========================================
// SYNCHRONIZE SINGLE MOVIE
// ========================================

async function synchronizeMovie(tmdbId, movieDetails = null) {

    const status =
        await metadataRepository.getMetadataStatus(tmdbId);

    if (!status) {
        throw new Error('La película no existe localmente.');
    }

    if (status.metadata_updated_at) {
        return false;
    }

    const movie = movieDetails
        || await tmdbService.getMovieDetails(tmdbId);

    if (Number(movie.id) !== Number(tmdbId)) {
        throw new Error('Los identificadores no coinciden.');
    }

    if (
        !movie.metadata
        || !Array.isArray(movie.metadata.genres)
        || !Array.isArray(movie.metadata.credits)
    ) {
        throw new Error('Los metadatos no son válidos.');
    }

    await metadataRepository.saveMovieMetadata(
        status.id,
        movie.metadata
    );

    return true;
}


// ========================================
// SAFE SYNCHRONIZATION
// ========================================

async function synchronizeMovieSafely(movie) {

    try {

        return await synchronizeMovie(movie.id, movie);

    } catch (error) {

        console.error(
            `Metadata synchronization error (${movie.id}):`,
            error.message
        );

        return false;
    }
}


// ========================================
// SYNCHRONIZE PENDING MOVIES
// ========================================

async function synchronizePendingMovies(limit = 50) {

    if (
        !Number.isInteger(limit)
        || limit < 1
        || limit > 50
    ) {
        throw new Error('El límite debe estar entre 1 y 50.');
    }

    const movies =
        await metadataRepository.getPendingMovies(limit);

    const result = {
        processed: movies.length,
        synchronized: 0,
        skipped: 0,
        failed: []
    };

    for (const movie of movies) {

        try {

            if (await synchronizeMovie(movie.tmdb_id)) {

                result.synchronized++;

            } else {

                result.skipped++;
            }

        } catch (error) {

            result.failed.push({
                tmdbId: movie.tmdb_id,
                title: movie.title,
                message: error.message
            });
        }
    }

    return result;
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    synchronizeMovie,
    synchronizeMovieSafely,
    synchronizePendingMovies
};
