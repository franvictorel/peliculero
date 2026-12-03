const preferenceRepository = require(
    '../repositories/preference_repository'
);


// ========================================
// CONFIGURATION
// ========================================

const UNRATED_MOVIE_WEIGHT = 0.2;
const FAVORITE_BONUS = 1.5;
const MAX_REFERENCE_MOVIES = 5;


// ========================================
// CALCULATE MOVIE WEIGHT
// ========================================

function calculateMovieWeight(movie) {

    let weight = 0;

    if (movie.personal_rating !== null
        && movie.personal_rating !== undefined) {

        weight = (Number(movie.personal_rating) - 5) / 5;

    } else if (movie.status === 'watched') {

        weight = UNRATED_MOVIE_WEIGHT;
    }

    if (Number(movie.is_favorite) === 1) {

        weight += FAVORITE_BONUS;
    }

    return weight;
}


// ========================================
// ADD PREFERENCE
// ========================================

function addPreference(map, id, name, weight) {

    if (weight === 0) {
        return;
    }

    if (!map.has(id)) {

        map.set(id, {
            id,
            name,
            weight: 0,
            occurrences: 0
        });
    }

    const preference = map.get(id);

    preference.weight += weight;
    preference.occurrences++;
}


// ========================================
// NORMALIZE PREFERENCES
// ========================================

function normalizePreferences(map) {

    const preferences = [...map.values()];

    if (!preferences.length) {
        return [];
    }

    const maxWeight = preferences.reduce(
        (max, preference) =>
            Math.max(max, Math.abs(preference.weight)),
        0
    );

    if (maxWeight === 0) {
        return [];
    }

    return preferences
        .map(preference => ({
            ...preference,
            score: preference.weight / maxWeight
        }))
        .sort((a, b) => b.score - a.score);
}


// ========================================
// GROUP METADATA BY MOVIE
// ========================================

function groupByMovie(rows) {

    const grouped = new Map();

    for (const row of rows) {

        if (!grouped.has(row.movie_id)) {

            grouped.set(row.movie_id, []);
        }

        grouped.get(row.movie_id).push(row);
    }

    return grouped;
}


// ========================================
// CALCULATE ACTOR IMPORTANCE
// ========================================

function calculateActorImportance(order) {

    const position = Number(order ?? 0);

    return 1 / (1 + position * 0.15);
}


// ========================================
// BUILD TASTE PROFILE
// ========================================

async function buildTasteProfile(userId) {

    const [movies, knownMovieIds] =
        await Promise.all([

            preferenceRepository.getTasteMovies(userId),

            preferenceRepository.getKnownMovieIds(userId)
        ]);

    const movieIds = movies.map(movie => movie.id);

    const [genres, credits] =
        await Promise.all([

            preferenceRepository.getMovieGenres(movieIds),

            preferenceRepository.getMovieCredits(movieIds)
        ]);

    const genresByMovie = groupByMovie(genres);
    const creditsByMovie = groupByMovie(credits);

    const genrePreferences = new Map();
    const directorPreferences = new Map();
    const actorPreferences = new Map();
    const decadePreferences = new Map();

    const referenceMovies = [];

    let synchronizedMovies = 0;


    // Analyze each movie

    for (const movie of movies) {

        const weight = calculateMovieWeight(movie);

        if (movie.metadata_updated_at) {
            synchronizedMovies++;
        }

        if (weight === 0) {
            continue;
        }


        // Genres

        const movieGenres =
            genresByMovie.get(movie.id) || [];

        for (const genre of movieGenres) {

            addPreference(
                genrePreferences,
                genre.genre_id,
                genre.genre_name,
                weight
            );
        }


        // Actors and directors

        const movieCredits =
            creditsByMovie.get(movie.id) || [];

        for (const credit of movieCredits) {

            if (credit.role === 'director') {

                addPreference(
                    directorPreferences,
                    credit.person_id,
                    credit.person_name,
                    weight
                );
            }

            if (credit.role === 'actor') {

                const importance =
                    calculateActorImportance(
                        credit.credit_order
                    );

                addPreference(
                    actorPreferences,
                    credit.person_id,
                    credit.person_name,
                    weight * importance
                );
            }
        }


        // Decades

        const year = Number(movie.release_year);

        if (year > 0) {

            const decade = Math.floor(year / 10) * 10;

            addPreference(
                decadePreferences,
                decade,
                `${decade}-${decade + 9}`,
                weight
            );
        }


        // Reference movies

        if (
            Number(movie.is_favorite) === 1
            || Number(movie.personal_rating) >= 8
        ) {

            referenceMovies.push({
                id: movie.tmdb_id,
                title: movie.title,
                rating: movie.personal_rating,
                isFavorite: Boolean(Number(movie.is_favorite)),
                weight
            });
        }
    }


    // Select strongest reference movies

    referenceMovies.sort(
        (a, b) => b.weight - a.weight || a.id - b.id
    );


    // Return normalized profile

    return {

        userId,

        totalTasteMovies: movies.length,

        synchronizedMovies,

        pendingMovies:
            movies.length - synchronizedMovies,

        genres:
            normalizePreferences(genrePreferences),

        directors:
            normalizePreferences(directorPreferences),

        actors:
            normalizePreferences(actorPreferences),

        decades:
            normalizePreferences(decadePreferences),

        referenceMovies:
            referenceMovies.slice(0, MAX_REFERENCE_MOVIES),

        knownMovieIds
    };
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    buildTasteProfile
};