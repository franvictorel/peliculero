const preferenceService = require('./preference_service');
const candidateService = require('./candidate_service');
const affinityService = require('./affinity_service');
const tmdbService = require('./tmdb_service');
const metadataService = require('./metadata_service');
const preferenceRepository = require(
    '../repositories/preference_repository'
);
const recommendationCache = require(
    './recommendation_cache_service'
);


// ========================================
// CONFIGURATION
// ========================================

const MAX_SHORTLIST_SIZE = 40;
const MAX_RECOMMENDATIONS = 20;
const MAX_CONCURRENT_REQUESTS = 5;
const MIN_RUNTIME = 50;


// ========================================
// CREATE PREFERENCE MAP
// ========================================

function createPreferenceMap(preferences) {

    return new Map(
        preferences.map(preference => [
            Number(preference.id),
            preference.score
        ])
    );
}


// ========================================
// PRELIMINARY SCORE
// ========================================

function calculatePreliminaryScore(
    candidate,
    genrePreferences,
    decadePreferences
) {

    // Genre affinity

    const genreIds = candidate.genreIds || [];

    const genreScore = genreIds.length
        ? genreIds.reduce(
            (sum, id) =>
                sum + (genrePreferences.get(Number(id)) ?? 0),
            0
        ) / genreIds.length
        : 0;


    // Decade affinity

    const decade =
        Math.floor(candidate.year / 10) * 10;

    const decadeScore =
        decadePreferences.get(decade) ?? 0;


    // Source affinity

    const sources = candidate.sources || [];

    const sourceWeights = {
        related: 0.20,
        director: 0.25,
        actor: 0.15
    };

    const sourceScores = new Map();

    for (const source of sources) {

        if (!(source.type in sourceWeights)) {
            continue;
        }

        const weight = Math.min(
            1,
            Math.max(0, Number(source.weight) || 0)
        );

        const previous =
            sourceScores.get(source.type) || 0;

        sourceScores.set(
            source.type,
            Math.max(previous, weight)
        );
    }

    let sourceScore = 0;

    for (const [type, score] of sourceScores) {

        sourceScore += score * sourceWeights[type];
    }


    // Community rating

    const ratingScore =
        (candidate.rating || 0) / 10;

    const voteConfidence =
        Math.min(
            1,
            Math.log10((candidate.voteCount || 0) + 1) / 3
        );


    // Final preliminary score

    return (

        genreScore * 0.30

        + decadeScore * 0.10

        + sourceScore

        + ratingScore * voteConfidence * 0.10
    );
}


// ========================================
// SHORTLIST CANDIDATES
// ========================================

function shortlistCandidates(candidates, profile) {

    const genrePreferences =
        createPreferenceMap(profile.genres);

    const decadePreferences =
        createPreferenceMap(profile.decades);

    return candidates

        .map(candidate => ({

            ...candidate,

            preliminaryScore:
                calculatePreliminaryScore(
                    candidate,
                    genrePreferences,
                    decadePreferences
                )
        }))

        .sort((a, b) =>

            b.preliminaryScore - a.preliminaryScore

            || b.rating - a.rating

            || a.id - b.id
        )

        .slice(0, MAX_SHORTLIST_SIZE);
}


// ========================================
// ENRICH CANDIDATES
// ========================================

async function enrichCandidates(candidates) {

    const movies = [];
    const failedMovies = [];

    for (
        let i = 0;
        i < candidates.length;
        i += MAX_CONCURRENT_REQUESTS
    ) {

        const batch = candidates.slice(
            i,
            i + MAX_CONCURRENT_REQUESTS
        );

        const results = await Promise.allSettled(

            batch.map(async candidate => {

                const details =
                    await tmdbService.getMovieDetails(
                        candidate.id
                    );

                return {

                    ...candidate,

                    ...details,

                    sources: candidate.sources
                };
            })
        );

        results.forEach((result, index) => {

            if (result.status === 'fulfilled') {

                const movie = result.value;

                if (
                    Number.isFinite(movie.runtime)
                    && movie.runtime >= MIN_RUNTIME
                    && movie.metadata
                ) {

                    movies.push(movie);
                }

            } else {

                failedMovies.push({
                    id: batch[index].id,

                    error:
                        result.reason?.message
                        || 'Error desconocido'
                });
            }
        });
    }

    return {
        movies,
        failedMovies
    };
}


// ========================================
// FALLBACK CANDIDATES
// ========================================

async function generateFallbackCandidates(profile) {

    const knownIds = new Set(
        profile.knownMovieIds.map(Number)
    );

    const movies =
        await tmdbService.discoverPersonalizedMovies();

    const uniqueMovies = new Map();

    const today = new Date()
        .toISOString()
        .slice(0, 10);

    for (const movie of movies) {

        if (
            knownIds.has(movie.id)
            || movie.adult
            || !movie.release_date
            || movie.release_date > today
        ) {
            continue;
        }

        uniqueMovies.set(movie.id, {

            id: movie.id,

            title: movie.title,

            year: Number(
                movie.release_date.slice(0, 4)
            ),

            genreIds: movie.genre_ids || [],

            rating: movie.vote_average || 0,

            voteCount: movie.vote_count || 0,

            sources: []
        });
    }

    return [...uniqueMovies.values()];
}


// ========================================
// FORMAT RECOMMENDATION
// ========================================

function formatRecommendation(movie, fallback) {

    return {

        id: movie.id,

        title: movie.title,

        originalTitle: movie.originalTitle,

        overview: movie.overview,

        year: movie.year,

        runtime: movie.runtime,

        poster: movie.poster,

        rating: movie.rating,

        voteCount: movie.voteCount,

        genres: movie.genres,

        directors: movie.directors,

        cast: movie.cast,

        isArgentine: movie.isArgentine,

        affinityScore:
            fallback ? null : movie.affinityScore,

        affinityBreakdown:
            fallback ? null : movie.affinityBreakdown,

        reasons: fallback
            ? [{
                type: 'popular',
                text: 'Una película popular para descubrir'
            }]
            : movie.reasons
    };
}

// ========================================
// SYNCHRONIZE USER PENDING METADATA
// ========================================

async function synchronizeUserMetadata(userId) {

    const movies =
        await preferenceRepository.getTasteMovies(userId);

    const pendingMovies = movies

        .filter(movie => !movie.metadata_updated_at)

        .slice(0, 10);

    for (const movie of pendingMovies) {

        try {

            await metadataService.synchronizeMovie(
                movie.tmdb_id
            );

        } catch (error) {

            console.error(
                `Pending metadata error (${movie.tmdb_id}):`,
                error.message
            );
        }
    }
}


// ========================================
// PERSONALIZED RECOMMENDATIONS
// ========================================

async function generatePersonalizedRecommendations(userId) {

    const startedAt = Date.now();

    await synchronizeUserMetadata(userId);

    const profile =
        await preferenceService.buildTasteProfile(userId);

    const candidateResult =
        await candidateService.generateCandidates(profile);

    let candidates = candidateResult.candidates;

    let fallback = false;


    // Fallback for users without candidates

    if (!candidates.length) {

        fallback = true;

        candidates =
            await generateFallbackCandidates(profile);
    }


    // Preliminary ranking

    const shortlist =
        shortlistCandidates(candidates, profile);


    // Fetch complete movie details

    const enrichment =
        await enrichCandidates(shortlist);


    // Final ranking

    const rankedMovies = fallback

        ? enrichment.movies.sort((a, b) =>

            b.rating - a.rating

            || b.voteCount - a.voteCount

            || a.id - b.id
        )

        : affinityService.rankMovies(
            enrichment.movies,
            profile
        );


    // Select recommendations

    const recommendations = rankedMovies

        .slice(0, MAX_RECOMMENDATIONS)

        .map(movie =>
            formatRecommendation(movie, fallback)
        );


    return {

        personalized: !fallback,

        recommendations,

        profile: {

            totalTasteMovies: profile.totalTasteMovies,

            synchronizedMovies: profile.synchronizedMovies,

            pendingMovies: profile.pendingMovies,

            genres: profile.genres
                .filter(item => item.score > 0)
                .slice(0, 5),

            directors: profile.directors
                .filter(item => item.score > 0)
                .slice(0, 5),

            actors: profile.actors
                .filter(item => item.score > 0)
                .slice(0, 5),

            decades: profile.decades
                .filter(item => item.score > 0)
                .slice(0, 5),

            referenceMovies: profile.referenceMovies
        },

        diagnostics: {

            totalCandidates: candidates.length,

            shortlistedCandidates: shortlist.length,

            enrichedMovies: enrichment.movies.length,

            failedMovies: enrichment.failedMovies,

            failedSources: candidateResult.failedSources,

            executionTimeMs: Date.now() - startedAt
        }
    };
}

// ========================================
// CACHED PERSONALIZED RECOMMENDATIONS
// ========================================

async function getPersonalizedRecommendations(userId) {

    return recommendationCache.getOrGenerate(

        userId,

        generatePersonalizedRecommendations
    );
}

// ========================================
// EXPORTS
// ========================================

module.exports = {
    getPersonalizedRecommendations
};