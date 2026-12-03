const test = require('node:test');

const assert = require('node:assert/strict');

const { rankMovies } = require(
    '../src/services/affinity_service'
);


const profile = {

    genres: [
        { id: 878, name: 'Ciencia ficción', score: 1 },
        { id: 10749, name: 'Romance', score: -1 }
    ],

    directors: [
        { id: 525, name: 'Christopher Nolan', score: 1 }
    ],

    actors: [],

    decades: [
        { id: 2010, name: '2010-2019', score: 1 }
    ],

    referenceMovies: []
};


function createMovie(id, genreId, directorId, year) {

    return {

        id,
        title: `Movie ${id}`,
        year,
        rating: 8,
        voteCount: 1000,
        sources: [],

        metadata: {

            genres: [
                { id: genreId, name: 'Genre' }
            ],

            credits: [
                {
                    id: directorId,
                    name: 'Director',
                    role: 'director'
                }
            ]
        }
    };
}


test('Prioritizes movies matching user preferences', () => {

    const movies = [
        createMovie(1, 10749, 999, 1995),
        createMovie(2, 878, 525, 2014)
    ];

    const result = rankMovies(movies, profile);

    assert.equal(result[0].id, 2);
});


test('Affinity score stays between 0 and 100', () => {

    const movies = [
        createMovie(1, 878, 525, 2014),
        createMovie(2, 10749, 999, 1995)
    ];

    const result = rankMovies(movies, profile);

    for (const movie of result) {

        assert.ok(movie.affinityScore >= 0);
        assert.ok(movie.affinityScore <= 100);
    }
});


test('Disliked genres reduce affinity', () => {

    const movies = [
        createMovie(1, 10749, 999, 1995),
        createMovie(2, 35, 999, 1995)
    ];

    const result = rankMovies(movies, profile);

    assert.equal(result[0].id, 2);
    assert.ok(result[1].affinityScore < 50);
});


test('Missing preferences do not reduce maximum affinity', () => {

    const movies = [
        createMovie(1, 878, 525, 2014)
    ];

    const [result] = rankMovies(movies, profile);

    assert.equal(result.affinityScore, 100);
});


test('Empty profile produces neutral affinity', () => {

    const emptyProfile = {
        genres: [],
        directors: [],
        actors: [],
        decades: [],
        referenceMovies: []
    };

    const [result] = rankMovies(
        [createMovie(1, 878, 525, 2014)],
        emptyProfile
    );

    assert.equal(result.affinityScore, 50);
});


test('Generates recommendation reasons', () => {

    const [result] = rankMovies(
        [createMovie(1, 878, 525, 2014)],
        profile
    );

    assert.ok(result.reasons.length > 0);
    assert.ok(result.reasons.length <= 3);
});


test('Empty candidate list returns empty result', () => {

    assert.deepEqual(
        rankMovies([], profile),
        []
    );
});


test('Related reference increases affinity', () => {

    const referenceProfile = {
        ...profile,

        referenceMovies: [
            { id: 157336, weight: 2.5 }
        ]
    };

    const movie = createMovie(1, 878, 525, 2014);

    const relatedMovie = {
        ...movie,

        id: 2,

        sources: [
            {
                type: 'related',
                id: 157336,
                name: 'Interstellar',
                weight: 2.5
            }
        ]
    };

    const result = rankMovies(
        [movie, relatedMovie],
        referenceProfile
    );

    assert.equal(result[0].id, 2);
    assert.equal(result[0].affinityBreakdown.similarity, 1);
});