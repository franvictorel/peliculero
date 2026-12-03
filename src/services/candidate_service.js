const tmdbService = require('./tmdb_service');


// ========================================
// CONFIGURATION
// ========================================

const MAX_GENRES = 3;
const MAX_DIRECTORS = 3;
const MAX_ACTORS = 3;
const MAX_DECADES = 2;
const MAX_REFERENCE_MOVIES = 5;

const MAX_RESULTS_PER_SOURCE = 20;
const MAX_CONCURRENT_REQUESTS = 4;


// ========================================
// GET POSITIVE PREFERENCES
// ========================================

function getPositivePreferences(preferences, limit) {

    return preferences
        .filter(preference => preference.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}


// ========================================
// BUILD CANDIDATE SOURCES
// ========================================

function buildCandidateSources(profile) {

    const sources = [];


    // Reference movies

    for (const movie of profile.referenceMovies
        .slice(0, MAX_REFERENCE_MOVIES)) {

        sources.push({
            type: 'related',
            id: movie.id,
            name: movie.title,
            weight: movie.weight,

            fetch: () =>
                tmdbService.getRelatedMovies(movie.id)
        });
    }


    // Preferred genres

    for (const genre of getPositivePreferences(
        profile.genres,
        MAX_GENRES
    )) {

        sources.push({
            type: 'genre',
            id: genre.id,
            name: genre.name,
            weight: genre.score,

            fetch: () =>
                tmdbService.discoverPersonalizedMovies({
                    genreId: genre.id
                })
        });
    }


    // Preferred directors

    for (const director of getPositivePreferences(
        profile.directors,
        MAX_DIRECTORS
    )) {

        sources.push({
            type: 'director',
            id: director.id,
            name: director.name,
            weight: director.score,

            fetch: () =>
                tmdbService.discoverPersonalizedMovies({
                    directorId: director.id
                })
        });
    }


    // Preferred actors

    for (const actor of getPositivePreferences(
        profile.actors,
        MAX_ACTORS
    )) {

        sources.push({
            type: 'actor',
            id: actor.id,
            name: actor.name,
            weight: actor.score,

            fetch: () =>
                tmdbService.discoverPersonalizedMovies({
                    actorId: actor.id
                })
        });
    }


    // Preferred decades

    for (const decade of getPositivePreferences(
        profile.decades,
        MAX_DECADES
    )) {

        sources.push({
            type: 'decade',
            id: decade.id,
            name: decade.name,
            weight: decade.score,

            fetch: () =>
                tmdbService.discoverPersonalizedMovies({
                    decade: decade.id
                })
        });
    }

    return sources;
}


// ========================================
// VALIDATE CANDIDATE
// ========================================

function isValidCandidate(movie) {

    if (!Number.isSafeInteger(movie.id)) {
        return false;
    }

    if (movie.id <= 0 || movie.adult) {
        return false;
    }

    if (!movie.title || !movie.release_date) {
        return false;
    }

    const today = new Date()
        .toISOString()
        .slice(0, 10);

    if (movie.release_date > today) {
        return false;
    }

    return true;
}


// ========================================
// ADD CANDIDATES
// ========================================

function addCandidates(
    candidates,
    movies,
    source,
    knownMovieIds
) {

    for (const movie of movies.slice(
        0,
        MAX_RESULTS_PER_SOURCE
    )) {

        if (!isValidCandidate(movie)) {
            continue;
        }

        if (knownMovieIds.has(movie.id)) {
            continue;
        }

        if (!candidates.has(movie.id)) {

            candidates.set(movie.id, {

                id: movie.id,

                title: movie.title,

                originalTitle: movie.original_title,

                overview: movie.overview,

                year: Number(
                    movie.release_date.slice(0, 4)
                ),

                genreIds: movie.genre_ids || [],

                rating: movie.vote_average || 0,

                voteCount: movie.vote_count || 0,

                popularity: movie.popularity || 0,

                posterPath: movie.poster_path || null,

                sources: []
            });
        }

        const candidate = candidates.get(movie.id);

        candidate.sources.push({
            type: source.type,
            id: source.id,
            name: source.name,
            weight: source.weight
        });
    }
}


// ========================================
// GENERATE CANDIDATES
// ========================================

async function generateCandidates(profile) {

    const knownMovieIds = new Set(
        profile.knownMovieIds.map(Number)
    );

    const candidates = new Map();

    const sources = buildCandidateSources(profile);

    const failedSources = [];

    let successfulSources = 0;


    // Process requests in batches

    for (
        let i = 0;
        i < sources.length;
        i += MAX_CONCURRENT_REQUESTS
    ) {

        const batch = sources.slice(
            i,
            i + MAX_CONCURRENT_REQUESTS
        );

        const results = await Promise.allSettled(
            batch.map(source => source.fetch())
        );

        results.forEach((result, index) => {

            const source = batch[index];

            if (result.status === 'fulfilled') {

                successfulSources++;

                addCandidates(
                    candidates,
                    result.value,
                    source,
                    knownMovieIds
                );

            } else {

                failedSources.push({
                    type: source.type,
                    name: source.name,

                    error:
                        result.reason?.message
                        || 'Error desconocido'
                });
            }
        });
    }

    return {

        candidates: [...candidates.values()],

        totalSources: sources.length,

        successfulSources,

        failedSources
    };
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    generateCandidates
};