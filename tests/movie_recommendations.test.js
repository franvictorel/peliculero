const test = require('node:test');
const assert = require('node:assert/strict');

const tmdbService = require(
    '../src/services/tmdb_service'
);

function mockMovie(id, argentine = false) {
    return {
        id,
        title: `Película ${id}`,
        original_title: `Película ${id}`,
        release_date: '2020-01-01',
        runtime: 110,
        popularity: 5,
        vote_average: 8,
        vote_count: 200,
        genres: [],
        credits: {
            cast: [],
            crew: []
        },
        production_countries: argentine
            ? [{ iso_3166_1: 'AR', name: 'Argentina' }]
            : [],
        origin_country: argentine ? ['AR'] : []
    };
}

function mockTMDB(t, generalIds, argentineIds) {

    const requestedDetails = [];

    t.mock.method(globalThis, 'fetch', async url => {

        const parsedUrl = new URL(url);

        if (parsedUrl.pathname.endsWith('/discover/movie')) {

            const isArgentine =
                parsedUrl.searchParams.get(
                    'with_origin_country'
                ) === 'AR';

            const ids = isArgentine
                ? argentineIds
                : generalIds;

            return {
                ok: true,
                json: async () => ({
                    total_pages: 1,
                    results: ids.map(id =>
                        mockMovie(id, isArgentine)
                    )
                })
            };
        }

        const match = parsedUrl.pathname.match(
            /\/movie\/(\d+)$/
        );

        if (match) {

            const id = Number(match[1]);

            requestedDetails.push(id);

            return {
                ok: true,
                json: async () =>
                    mockMovie(
                        id,
                        argentineIds.includes(id)
                    )
            };
        }

        throw new Error('Solicitud inesperada a TMDB.');
    });

    return requestedDetails;
}


// ========================================
// TEST 1: GUEST RECOMMENDATIONS
// ========================================

test('Guests receive recommendations', async t => {

    mockTMDB(t, [1, 2, 3, 4, 5, 6], [7]);

    const result =
        await tmdbService.getRecommendations();

    assert.equal(result.recommendations.length, 5);

    assert.ok(
        result.recommendations.some(
            movie => movie.isArgentine
        )
    );
});


// ========================================
// TEST 2: WATCHED MOVIES ARE EXCLUDED
// ========================================

test('Watched movies are excluded', async t => {

    mockTMDB(t, [1, 2, 3, 4, 5, 6], [7]);

    const excludedIds = [1, 2];

    const result =
        await tmdbService.getRecommendations(
            {},
            excludedIds
        );

    assert.equal(result.recommendations.length, 5);

    assert.ok(
        result.recommendations.every(
            movie => !excludedIds.includes(movie.id)
        )
    );
});


// ========================================
// TEST 3: ARGENTINE MOVIES ARE EXCLUDED
// ========================================

test('Watched Argentine movies are excluded', async t => {

    mockTMDB(t, [1, 2, 3, 4, 5], [6, 7]);

    const result =
        await tmdbService.getRecommendations(
            {},
            [6]
        );

    assert.ok(
        result.recommendations.every(
            movie => movie.id !== 6
        )
    );

    assert.ok(
        result.recommendations.some(
            movie => movie.id === 7
        )
    );
});


// ========================================
// TEST 4: SURPRISE MODE
// ========================================

test('Surprise mode respects exclusions', async t => {

    mockTMDB(t, [1, 2, 3, 4, 5], [6]);

    const result =
        await tmdbService.getRecommendations(
            { surprise: true },
            [1, 6]
        );

    assert.ok(
        result.recommendations.every(
            movie => ![1, 6].includes(movie.id)
        )
    );

    assert.equal(result.argentineSuggestion, null);
});


// ========================================
// TEST 5: NICHE MODE
// ========================================

test('Niche mode respects exclusions', async t => {

    mockTMDB(t, [1, 2, 3, 4, 5], [6]);

    const result =
        await tmdbService.getRecommendations(
            { niche: true },
            [1, 6]
        );

    assert.ok(
        result.recommendations.every(
            movie => ![1, 6].includes(movie.id)
        )
    );

    assert.equal(result.argentineSuggestion, null);
});


// ========================================
// TEST 6: ALL MOVIES ALREADY WATCHED
// ========================================

test('Returns empty results when all movies are excluded', async t => {

    mockTMDB(t, [1, 2, 3], [4]);

    const result =
        await tmdbService.getRecommendations(
            {},
            [1, 2, 3, 4]
        );

    assert.deepEqual(result.recommendations, []);

    assert.equal(result.argentineSuggestion, null);
});


// ========================================
// TEST 7: AVOID UNNECESSARY API REQUESTS
// ========================================

test('Excluded movies do not require detail requests', async t => {

    const requestedDetails = mockTMDB(
        t,
        [1, 2, 3, 4, 5],
        [6]
    );

    await tmdbService.getRecommendations(
        {},
        [1, 2, 6]
    );

    assert.ok(
        requestedDetails.every(
            id => ![1, 2, 6].includes(id)
        )
    );
});