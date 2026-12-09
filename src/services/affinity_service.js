// ========================================
// CONFIGURATION
// ========================================

const WEIGHTS = Object.freeze({
    genres: 0.30,
    directors: 0.25,
    similarity: 0.20,
    actors: 0.15,
    decades: 0.10
});


// ========================================
// UTILITY FUNCTIONS
// ========================================

function clamp(value, min = -1, max = 1) {

    return Math.min(max, Math.max(min, value));
}


function createPreferenceMap(preferences) {

    return new Map(
        preferences.map(preference => [
            Number(preference.id),
            preference
        ])
    );
}


// ========================================
// PREPARE TASTE PROFILE
// ========================================

function prepareTasteProfile(profile) {

    return {

        genres:
            createPreferenceMap(profile.genres),

        directors:
            createPreferenceMap(profile.directors),

        actors:
            createPreferenceMap(profile.actors),

        decades:
            createPreferenceMap(profile.decades),

        referenceMovies:
            createPreferenceMap(profile.referenceMovies)
    };
}


// ========================================
// CALCULATE FEATURE AFFINITY
// ========================================

function calculateFeatureAffinity(
    features,
    preferences
) {

    if (!preferences.size) {

        return null;
    }

    if (!features.length) {

        return 0;
    }

    let totalScore = 0;
    let totalWeight = 0;

    const processedIds = new Set();

    for (const feature of features) {

        const id = Number(feature.id);

        if (processedIds.has(id)) {
            continue;
        }

        processedIds.add(id);

        const importance = feature.importance ?? 1;

        const preference = preferences.get(id);

        totalScore +=
            (preference?.score ?? 0) * importance;

        totalWeight += importance;
    }

    if (!totalWeight) {
        return 0;
    }

    return clamp(totalScore / totalWeight);
}


// ========================================
// CALCULATE GENRE AFFINITY
// ========================================

function calculateGenreAffinity(movie, profile) {

    const genres = (movie.metadata?.genres || [])
        .map(genre => ({
            id: genre.id
        }));

    return calculateFeatureAffinity(
        genres,
        profile.genres
    );
}


// ========================================
// CALCULATE DIRECTOR AFFINITY
// ========================================

function calculateDirectorAffinity(movie, profile) {

    const directors = (movie.metadata?.credits || [])
        .filter(credit => credit.role === 'director')
        .map(credit => ({
            id: credit.id
        }));

    return calculateFeatureAffinity(
        directors,
        profile.directors
    );
}


// ========================================
// CALCULATE ACTOR AFFINITY
// ========================================

function calculateActorAffinity(movie, profile) {

    const actors = (movie.metadata?.credits || [])
        .filter(credit => credit.role === 'actor')
        .map(credit => ({
            id: credit.id,

            importance:
                1 / (1 + Number(credit.order ?? 0) * 0.15)
        }));

    return calculateFeatureAffinity(
        actors,
        profile.actors
    );
}


// ========================================
// CALCULATE DECADE AFFINITY
// ========================================

function calculateDecadeAffinity(movie, profile) {

    if (!profile.decades.size) {
        return null;
    }

    const year = Number(movie.year);

    if (!Number.isFinite(year) || year <= 0) {
        return 0;
    }

    const decade = Math.floor(year / 10) * 10;

    return profile.decades.get(decade)?.score ?? 0;
}


// ========================================
// CALCULATE REFERENCE SIMILARITY
// ========================================

function calculateSimilarity(movie, profile) {

    if (!profile.referenceMovies.size) {
        return null;
    }

    const relatedSources = (movie.sources || [])
        .filter(source => source.type === 'related');

    if (!relatedSources.length) {
        return 0;
    }

    const maxReferenceWeight = Math.max(
        ...[...profile.referenceMovies.values()]
            .map(reference => reference.weight),
        0
    );

    if (!maxReferenceWeight) {
        return 0;
    }

    let similarity = 0;

    const processedIds = new Set();

    for (const source of relatedSources) {

        const id = Number(source.id);

        if (processedIds.has(id)) {
            continue;
        }

        processedIds.add(id);

        const reference =
            profile.referenceMovies.get(id);

        if (!reference) {
            continue;
        }

        similarity +=
            reference.weight / maxReferenceWeight;
    }

    return clamp(similarity, 0, 1);
}


// ========================================
// CALCULATE WEIGHTED SCORE
// ========================================

function calculateWeightedScore(dimensions) {

    let totalScore = 0;
    let activeWeight = 0;

    for (const [dimension, score]
        of Object.entries(dimensions)) {

        if (score === null) {
            continue;
        }

        const weight = WEIGHTS[dimension];

        totalScore += score * weight;

        activeWeight += weight;
    }

    if (!activeWeight) {
        return 0;
    }

    return clamp(totalScore / activeWeight);
}


// ========================================
// GENERATE RECOMMENDATION REASONS
// ========================================

function generateReasons(movie, profile) {

    const reasons = [];

    const metadata = movie.metadata || {};

    const relatedSources = (movie.sources || [])
        .filter(source =>
            source.type === 'related'
            && profile.referenceMovies.has(Number(source.id))
        )
        .sort((a, b) => b.weight - a.weight);


    // Reference movies

    if (relatedSources.length) {

        reasons.push({
            type: 'related',

            text:
                `Porque te gustó ${relatedSources[0].name}`
        });
    }


    // Directors

    for (const credit of metadata.credits || []) {

        if (credit.role !== 'director') {
            continue;
        }

        const preference =
            profile.directors.get(Number(credit.id));

        if (preference && preference.score >= 0.5) {

            reasons.push({
                type: 'director',

                text:
                    `Dirigida por ${credit.name}, uno de tus directores preferidos`
            });
        }
    }


    // Genres

    const matchingGenres = (metadata.genres || [])
        .map(genre =>
            profile.genres.get(Number(genre.id))
        )
        .filter(genre => genre && genre.score >= 0.5)
        .sort((a, b) => b.score - a.score);

    if (matchingGenres.length) {

        reasons.push({
            type: 'genre',

            text:
                `Coincide con tu gusto por ${matchingGenres[0].name}`
        });
    }


    // Actors

    const matchingActors = (metadata.credits || [])
        .filter(credit => credit.role === 'actor')
        .map(credit =>
            profile.actors.get(Number(credit.id))
        )
        .filter(actor => actor && actor.score >= 0.5)
        .sort((a, b) => b.score - a.score);

    if (matchingActors.length) {

        reasons.push({
            type: 'actor',

            text:
                `Con ${matchingActors[0].name}, de tu reparto preferido`
        });
    }


    // Decade

    const year = Number(movie.year);

    const decade = Math.floor(year / 10) * 10;

    const decadePreference =
        profile.decades.get(decade);

    if (decadePreference?.score >= 0.5) {

        reasons.push({
            type: 'decade',

            text:
                `De una de tus décadas preferidas: ${decade}`
        });
    }

    return reasons.slice(0, 3);
}


// ========================================
// SCORE MOVIE
// ========================================

function scoreMovie(movie, profile) {

    const dimensions = {

        genres:
            calculateGenreAffinity(movie, profile),

        directors:
            calculateDirectorAffinity(movie, profile),

        similarity:
            calculateSimilarity(movie, profile),

        actors:
            calculateActorAffinity(movie, profile),

        decades:
            calculateDecadeAffinity(movie, profile)
    };

    const rawScore =
        calculateWeightedScore(dimensions);

    const affinityScore =
        Math.round((rawScore + 1) * 50);

    return {

        ...movie,

        rawScore,

        affinityScore,

        affinityBreakdown: dimensions,

        reasons:
            generateReasons(movie, profile)
    };
}


// ========================================
// RANK MOVIES
// ========================================

function rankMovies(movies, tasteProfile) {

    const profile =
        prepareTasteProfile(tasteProfile);

    return movies

        .map(movie => scoreMovie(movie, profile))

        .sort((a, b) =>

            b.rawScore - a.rawScore

            || (b.rating ?? 0) - (a.rating ?? 0)

            || (b.voteCount ?? 0) - (a.voteCount ?? 0)

            || a.id - b.id
        );
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    rankMovies
};
