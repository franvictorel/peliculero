
const BASE_URL = 'https://api.themoviedb.org/3';

async function getPopularMovies() {
    const url = new URL(`${BASE_URL}/movie/popular`);

    url.searchParams.set('api_key', process.env.TMDB_API_KEY);
    url.searchParams.set('language', 'es-AR');
    url.searchParams.set('page', '1');

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`TMDB API error: ${response.status}`);
    }

    const data = await response.json();

    return data.results;
}

module.exports = {
    getPopularMovies
};
