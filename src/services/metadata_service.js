const tmdbService = require('./tmdb_service');

const metadataRepository = require(
    '../repositories/metadata_repository'
);

const extendedMetadataRepository = require(
    '../repositories/extended_metadata_repository'
);

async function synchronizeMovie(tmdbId, movieDetails = null) {
    const status =
        await metadataRepository.getMetadataStatus(tmdbId);

    if (!status) {
        throw new Error('La película no existe localmente.');
    }

    const needsBasicMetadata =
        !status.metadata_updated_at;

    const needsExtendedMetadata =
        !status.extended_metadata_updated_at;

    if (!needsBasicMetadata && !needsExtendedMetadata) {
        return false;
    }

    const movie = movieDetails
        || await tmdbService.getMovieDetails(tmdbId);

    if (Number(movie.id) !== Number(tmdbId)) {
        throw new Error('Los identificadores no coinciden.');
    }

    if (needsBasicMetadata) {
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
    }

    if (needsExtendedMetadata) {
        const metadata = movie.extendedMetadata;

        if (
            !metadata
            || !Array.isArray(metadata.countries)
            || !(
                metadata.runtimeMinutes === null
                || (
                    Number.isInteger(metadata.runtimeMinutes)
                    && metadata.runtimeMinutes > 0
                    && metadata.runtimeMinutes <= 65535
                )
            )
            || !(
                metadata.originalLanguage === null
                || (
                    typeof metadata.originalLanguage === 'string'
                    && /^[a-z]{2,3}$/.test(metadata.originalLanguage)
                )
            )
            || !metadata.countries.every(country =>
                country
                && typeof country.code === 'string'
                && /^[A-Z]{2}$/.test(country.code)
                && typeof country.name === 'string'
                && country.name.trim().length > 0
                && country.name.length <= 100
            )
        ) {
            throw new Error(
                'Los metadatos extendidos no son válidos.'
            );
        }

        await extendedMetadataRepository.saveExtendedMetadata(
            status.id,
            metadata
        );
    }

    return true;
}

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

module.exports = {
    synchronizeMovie,
    synchronizeMovieSafely,
    synchronizePendingMovies
};
