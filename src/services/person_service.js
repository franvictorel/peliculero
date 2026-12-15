const personRepository = require('../repositories/person_repository');
const progressService = require('./person_progress_service');

const BASE_URL = 'https://api.themoviedb.org/3';
const PROFILE_URL = 'https://image.tmdb.org/t/p/w500';
const POSTER_URL = 'https://image.tmdb.org/t/p/w500';

const tmdbService = require('./tmdb_service');

const {
    getLocalizedMovie
} = require('./localization_cache_service');

const {
    getLocalizedTitle
} = require('./movie_localization_service');


// ========================================
// TMDB REQUEST
// ========================================

async function request(endpoint, params = {}) {

    const url = new URL(`${BASE_URL}${endpoint}`);

    url.searchParams.set(
        'api_key',
        process.env.TMDB_API_KEY
    );

    url.searchParams.set('language', 'es-AR');

    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }

    const response = await fetch(url, {
        signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
        throw new Error(
            `TMDB API error: ${response.status}`
        );
    }

    return response.json();
}


// ========================================
// PERSON DETAILS
// ========================================

async function getPersonDetails(id) {

    const person = await request(`/person/${id}`);

    let biography = person.biography || '';
    let biographyLanguage = biography ? 'es' : null;

    // English biography as fallback

    if (!biography.trim()) {

        try {

            const english = await request(
                `/person/${id}`,
                { language: 'en-US' }
            );

            biography = english.biography || '';

            biographyLanguage = biography
                ? 'en'
                : null;

        } catch (error) {

            biography = '';
            biographyLanguage = null;
        }
    }

    return {
        id: person.id,
        name: person.name,
        biography,
        biographyLanguage,

        birthday: person.birthday || null,
        deathday: person.deathday || null,
        birthplace: person.place_of_birth || null,

        department: person.known_for_department || null,

        photo: person.profile_path
            ? `${PROFILE_URL}${person.profile_path}`
            : null,

        imdbId: person.imdb_id || null
    };
}


// ========================================
// NORMALIZE FILMOGRAPHY
// ========================================

function normalizeFilmography(credits) {

    const movies = new Map();

    function addMovie(credit, role, character = null) {

        if (
            !Number.isSafeInteger(credit.id)
            || credit.id <= 0
            || credit.adult === true
        ) {
            return;
        }

        if (!movies.has(credit.id)) {

            movies.set(credit.id, {
                id: credit.id,
                title: getLocalizedTitle(credit),
                originalTitle: credit.original_title,
                releaseDate: credit.release_date || null,
                year: credit.release_date?.slice(0, 4) || null,
                rating: credit.vote_average || 0,
                voteCount: credit.vote_count || 0,
                popularity: credit.popularity || 0,

                poster: credit.poster_path
                    ? `${POSTER_URL}${credit.poster_path}`
                    : null,

                roles: [],
                characters: []
            });
        }

        const movie = movies.get(credit.id);

        if (!movie.roles.includes(role)) {
            movie.roles.push(role);
        }

        if (
            character
            && !movie.characters.includes(character)
        ) {
            movie.characters.push(character);
        }
    }

    for (const credit of credits.cast || []) {

        addMovie(
            credit,
            'actor',
            credit.character
        );
    }

    for (const credit of credits.crew || []) {

        if (credit.job === 'Director') {
            addMovie(credit, 'director');
        }

        if (
            credit.department === 'Writing'
        ) {
            addMovie(credit, 'writer');
        }

        if (
            credit.job === 'Producer'
            || credit.job === 'Executive Producer'
        ) {
            addMovie(credit, 'producer');
        }
    }

    const today = new Date().toISOString().slice(0, 10);

    function isReleased(movie) {
        return Boolean(
            movie.releaseDate &&
            movie.releaseDate <= today
        );
    }

    function relevance(movie) {
        return (
            Math.log1p(movie.voteCount || 0) * 0.75
            + Math.log1p(movie.popularity || 0) * 0.25
        );
    }

    return [...movies.values()].sort((a, b) =>
        Number(isReleased(b)) - Number(isReleased(a))
        || relevance(b) - relevance(a)
        || b.voteCount - a.voteCount
        || a.id - b.id
    );
}


// ========================================
// LOCALIZE FILMOGRAPHY PAGE
// ========================================

async function localizeMovies(movies) {

    const result = [];

    for (let i = 0; i < movies.length; i += 5) {

        const batch = movies.slice(i, i + 5);

        const localized = await Promise.all(
            batch.map(async movie => {

                try {

                    const details = await getLocalizedMovie(
                        movie.id,
                        tmdbService.getMovieDetails
                    );

                    return {
                        ...movie,
                        title: details.title,
                        poster: details.poster || movie.poster
                    };

                } catch (error) {

                    return movie;
                }
            })
        );

        result.push(...localized);
    }

    return result;
}


// ========================================
// GET FILMOGRAPHY
// ========================================

async function getFilmography(
    id,
    {
        role = 'all',
        page = 1,
        pageSize = 20,
        userId = null,
        status = 'all',
        sort = 'relevance'
    } = {}
) {

    const credits = await request(
        `/person/${id}/movie_credits`
    );

    const filmography = normalizeFilmography(credits);

    let filtered = role === 'all'
        ? filmography
        : filmography.filter(movie =>
            movie.roles.includes(role)
        );

    let progress = null;

    if (userId !== null) {

        const statuses =
            await personRepository.getUserMovieStatuses(
                userId,
                filtered.map(movie => movie.id)
            );

        filtered = progressService.attachUserStatuses(
            filtered,
            statuses
        );

        progress = progressService.calculateProgress(
            filtered
        );

        filtered = progressService.filterByStatus(
            filtered,
            status
        );
    }

    filtered = progressService.sortMovies(
        filtered,
        sort
    );

    const offset = (page - 1) * pageSize;

    const movies = await localizeMovies(
        filtered.slice(offset, offset + pageSize)
    );

    return {
        movies,
        progress,

        counts: {
            all: filmography.length,

            actor: filmography.filter(movie =>
                movie.roles.includes('actor')
            ).length,

            director: filmography.filter(movie =>
                movie.roles.includes('director')
            ).length,

            writer: filmography.filter(movie =>
                movie.roles.includes('writer')
            ).length,

            producer: filmography.filter(movie =>
                movie.roles.includes('producer')
            ).length
        },

        pagination: {
            page,
            pageSize,
            totalResults: filtered.length,
            totalPages: Math.ceil(
                filtered.length / pageSize
            ),
            hasMore: offset + pageSize < filtered.length
        }
    };
}

module.exports = {
    getPersonDetails,
    getFilmography,
    normalizeFilmography
};


