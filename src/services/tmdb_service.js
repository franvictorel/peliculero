
const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_URL = 'https://image.tmdb.org/t/p/w500';

const MAX_RECOMMENDATIONS = 5;
const MAX_CAST_MEMBERS = 5;

const NICHE_MIN_VOTES = 10;
const NICHE_MAX_VOTES = 500;
const NICHE_MAX_POPULARITY = 10;
const MIN_MOVIE_RUNTIME = 50;

// Translate country codes into Spanish
const countryNames = new Intl.DisplayNames(
    ['es-AR'],
    { type: 'region' }
);

// ========================================
// GENERIC TMDB REQUEST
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
// POPULAR MOVIES
// ========================================

async function getPopularMovies() {
    const data = await request('/movie/popular', {
        page: 1
    });

    return data.results;
}

// ========================================
// SEARCH MOVIES
// ========================================

async function searchMovies(query, page = 1) {

    const data = await request('/search/movie', {
        query,
        page,
        include_adult: false
    });

    const movies = (data.results || []).map(movie => ({
        id: movie.id,

        title: movie.title,

        originalTitle: movie.original_title,

        overview: movie.overview,

        year: movie.release_date?.slice(0, 4) || null,

        rating: movie.vote_average,

        voteCount: movie.vote_count,

        genreIds: movie.genre_ids || [],

        poster: movie.poster_path
            ? `${IMAGE_URL}${movie.poster_path}`
            : null
    }));

    return {
        movies,
        page: data.page,
        totalPages: Math.min(data.total_pages, 500),
        totalResults: data.total_results
    };
}

// ========================================
// DISCOVERY FILTERS
// ========================================


function buildFilters(filters, argentine = false) {
    const today = new Date().toISOString().slice(0, 10);

    const params = {
        include_adult: false,
        include_video: false,
        sort_by: 'popularity.desc',
        'primary_release_date.lte': today,
        'with_runtime.gte': MIN_MOVIE_RUNTIME
    };

    if (argentine) {
        params.with_origin_country = 'AR';
    }

    // Surprise mode ignores regular filters
    // but respects the minimum runtime
    if (filters.surprise) {
        return params;
    }

    params['vote_count.gte'] = argentine ? 10 : 100;

    if (filters.niche) {
        params['vote_count.gte'] = NICHE_MIN_VOTES;
        params['vote_count.lte'] = NICHE_MAX_VOTES;
    }

    if (filters.genre) {
        params.with_genres = filters.genre;
    }

    if (filters.decade) {
        const decade = Number(filters.decade);
        const endDate = `${decade + 9}-12-31`;

        params['primary_release_date.gte'] =
            `${decade}-01-01`;

        params['primary_release_date.lte'] =
            endDate < today ? endDate : today;
    }

    if (filters.duration === 'short') {
        params['with_runtime.gte'] = MIN_MOVIE_RUNTIME;
        params['with_runtime.lte'] = 89;
    }

    if (filters.duration === 'medium') {
        params['with_runtime.gte'] = 90;
        params['with_runtime.lte'] = 120;
    }

    if (filters.duration === 'long') {
        params['with_runtime.gte'] = 121;
    }

    if (filters.rating) {
        params['vote_average.gte'] = filters.rating;
    }

    return params;
}

// ========================================
// DISCOVER MOVIES
// ========================================

async function discoverMovies(filters, argentine = false) {
    const params = buildFilters(filters, argentine);

    const firstPage = await request('/discover/movie', {
        ...params,
        page: 1
    });

    const pageLimit = filters.surprise || filters.niche
        ? 500
        : 20;

    const totalPages = Math.min(
        firstPage.total_pages,
        pageLimit
    );

    if (totalPages === 0) {
        return [];
    }

    const movies = filters.surprise
        ? []
        : [...firstPage.results];

    const pages = new Set();

    const extraPages = filters.surprise
        ? Math.min(totalPages, 5)
        : Math.min(
            totalPages - 1,
            filters.niche ? 5 : 2
        );

    while (pages.size < extraPages) {
        const page = filters.surprise
            ? Math.floor(Math.random() * totalPages) + 1
            : Math.floor(
                Math.random() * (totalPages - 1)
            ) + 2;

        pages.add(page);
    }

    const responses = await Promise.all(
        [...pages].map(page => {
            if (page === 1) {
                return firstPage;
            }

            return request('/discover/movie', {
                ...params,
                page
            });
        })
    );

    for (const response of responses) {
        movies.push(...response.results);
    }

    // Remove duplicates
    let candidates = [...new Map(
        movies.map(movie => [movie.id, movie])
    ).values()];

    // Additional niche popularity filter
    if (filters.niche && !filters.surprise) {
        candidates = candidates.filter(movie =>
            movie.popularity <= NICHE_MAX_POPULARITY
        );
    }

    return candidates;
}

// ========================================
// FISHER-YATES SHUFFLE
// ========================================

function shuffleMovies(movies) {
    const shuffled = [...movies];

    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [shuffled[i], shuffled[j]] =
            [shuffled[j], shuffled[i]];
    }

    return shuffled;
}

// ========================================
// MOVIE DETAILS AND CREDITS
// ========================================

async function getMovieDetails(id) {
    const movie = await request(`/movie/${id}`, {
        append_to_response: 'credits'
    });

    const productionCountries =
        movie.production_countries || [];

    const countries = productionCountries.map(country =>
        countryNames.of(country.iso_3166_1)
        || country.name
    );

    const cast = [...(movie.credits?.cast || [])]
        .sort((a, b) => a.order - b.order)
        .slice(0, MAX_CAST_MEMBERS)
        .map(actor => actor.name);

    const directors = [
        ...new Set(
            (movie.credits?.crew || [])
                .filter(person => person.job === 'Director')
                .map(person => person.name)
        )
    ];

    return {
        id: movie.id,

        title: movie.title,

        originalTitle: movie.original_title,

        overview: movie.overview,

        year: movie.release_date?.slice(0, 4) || null,

        runtime: movie.runtime,

        rating: movie.vote_average,

        voteCount: movie.vote_count,

        genres: (movie.genres || []).map(
            genre => genre.name
        ),

        countries,

        cast,

        directors,

        poster: movie.poster_path
            ? `${IMAGE_URL}${movie.poster_path}`
            : null,

        isArgentine:
            movie.origin_country?.includes('AR')
            || productionCountries.some(
                country => country.iso_3166_1 === 'AR'
            )
    };
}

function isValidMovie(movie) {
    return Number.isFinite(movie.runtime)
        && movie.runtime >= MIN_MOVIE_RUNTIME;
}

// ========================================
// RECOMMENDATION ENGINE
// ========================================


async function getRecommendations(filters = {}) {
    const [generalMovies, argentineMovies] =
        await Promise.all([
            discoverMovies(filters),
            discoverMovies(filters, true)
        ]);

    const recommendations = [];
    const checkedIds = new Set();

    async function addValidMovies(candidates, limit) {
        for (const candidate of candidates) {
            if (recommendations.length >= limit) {
                break;
            }

            if (checkedIds.has(candidate.id)) {
                continue;
            }

            checkedIds.add(candidate.id);

            const movie = await getMovieDetails(candidate.id);

            if (isValidMovie(movie)) {
                recommendations.push(movie);
            }
        }
    }

    // Try to include an Argentine movie first
    await addValidMovies(
        shuffleMovies(argentineMovies),
        1
    );

    // Complete with general recommendations
    await addValidMovies(
        shuffleMovies(generalMovies),
        MAX_RECOMMENDATIONS
    );

    // Complete with additional Argentine movies
    await addValidMovies(
        shuffleMovies(argentineMovies),
        MAX_RECOMMENDATIONS
    );

    // Additional Argentine recommendation
    let argentineSuggestion = null;

    if (!recommendations.some(movie => movie.isArgentine)) {
        const fallbackFilters = filters.surprise
            ? { surprise: true }
            : filters.niche
                ? { niche: true }
                : {};

        const fallback = await discoverMovies(
            fallbackFilters,
            true
        );

        for (const candidate of shuffleMovies(fallback)) {
            if (checkedIds.has(candidate.id)) {
                continue;
            }

            checkedIds.add(candidate.id);

            const movie = await getMovieDetails(candidate.id);

            if (isValidMovie(movie) && movie.isArgentine) {
                argentineSuggestion = movie;
                break;
            }
        }
    }

    return {
        recommendations: shuffleMovies(recommendations),
        argentineSuggestion
    };
}


module.exports = {
    getPopularMovies,
    getRecommendations,
    getMovieDetails,
    searchMovies
};