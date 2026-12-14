const test = require('node:test');
const assert = require('node:assert/strict');

const controller = require('../src/controllers/diary_controller');
const repository = require('../src/repositories/diary_repository');
const profileRepository = require('../src/repositories/profile_repository');
const tmdbService = require('../src/services/tmdb_service');
const metadataService = require('../src/services/metadata_service');
const recommendationCache = require('../src/services/recommendation_cache_service');

function mockResponse() {
    return {
        statusCode: 200,
        body: null,
        headers: {},

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(body) {
            this.body = body;
            return this;
        },

        set(name, value) {
            this.headers[name] = value;
            return this;
        }
    };
}

function mockRequest(body = {}) {
    return {
        user: { id: 1 },
        params: {
            tmdbId: '157336',
            viewingId: '10',
            username: 'peliculero_test'
        },
        query: {},
        body
    };
}

const validBody = {
    viewedAt: '2025-06-15',
    rating: 9,
    isRewatch: true,
    updatePersonalRating: false
};

const invalidCases = [
    ['future date', { viewedAt: '9999-01-01' }],
    ['invalid calendar date', { viewedAt: '2025-02-30' }],
    ['invalid date format', { viewedAt: '15/06/2025' }],
    ['missing date', { viewedAt: undefined }],
    ['rating above ten', { rating: 11 }],
    ['rating below one', { rating: 0 }],
    ['decimal rating', { rating: 7.5 }],
    ['string rating', { rating: '9' }],
    ['invalid rewatch flag', { isRewatch: 'true' }],
    ['invalid update flag', { updatePersonalRating: 1 }],
    ['invalid timezone', { timeZone: 'Invalid/Timezone' }]
];

for (const [name, invalidBody] of invalidCases) {

    test(`createViewing rejects ${name}`, async t => {

        t.mock.method(
            tmdbService,
            'getMovieDetails',
            async () => assert.fail('TMDB should not be called')
        );

        t.mock.method(
            repository,
            'createViewing',
            async () => assert.fail('Repository should not be called')
        );

        const req = mockRequest({
            ...validBody,
            ...invalidBody
        });

        const res = mockResponse();

        await controller.createViewing(req, res);

        assert.equal(res.statusCode, 400);
    });
}

test('createViewing rejects invalid movie ID', async t => {

    t.mock.method(
        tmdbService,
        'getMovieDetails',
        async () => assert.fail('Unexpected TMDB request')
    );

    const req = mockRequest(validBody);
    req.params.tmdbId = '-1';

    const res = mockResponse();

    await controller.createViewing(req, res);

    assert.equal(res.statusCode, 400);
});

test('createViewing creates entry and invalidates cache', async t => {

    const operations = [];

    const movie = {
        id: 157336,
        title: 'Interstellar'
    };

    const viewing = {
        id: 10,
        user_id: 1,
        rating: 9
    };

    t.mock.method(tmdbService, 'getMovieDetails', async id => {
        assert.equal(id, 157336);
        return movie;
    });

    t.mock.method(repository, 'createViewing', async (userId, data, payload) => {
        assert.equal(userId, 1);
        assert.deepEqual(data, movie);
        assert.deepEqual(payload, validBody);

        operations.push('create');

        return viewing;
    });

    t.mock.method(recommendationCache, 'invalidate', userId => {
        assert.equal(userId, 1);
        operations.push('invalidate');
    });

    t.mock.method(metadataService, 'synchronizeMovieSafely', async data => {
        assert.deepEqual(data, movie);
        operations.push('sync');
        return true;
    });

    const res = mockResponse();

    await controller.createViewing(
        mockRequest(validBody),
        res
    );

    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body.viewing, viewing);

    assert.deepEqual(operations, [
        'create',
        'invalidate',
        'sync',
        'invalidate'
    ]);
});

test('createViewing accepts null rating without changing personal rating', async t => {

    t.mock.method(tmdbService, 'getMovieDetails', async () => ({
        id: 157336,
        title: 'Interstellar'
    }));

    t.mock.method(repository, 'createViewing', async (userId, movie, payload) => {

        assert.equal(payload.rating, null);
        assert.equal(payload.updatePersonalRating, false);

        return { id: 10 };
    });

    t.mock.method(recommendationCache, 'invalidate', () => {});
    t.mock.method(metadataService, 'synchronizeMovieSafely', async () => true);

    const res = mockResponse();

    await controller.createViewing(
        mockRequest({
            ...validBody,
            rating: null,
            updatePersonalRating: true
        }),
        res
    );

    assert.equal(res.statusCode, 201);
});

test('createViewing returns 404 when TMDB movie is missing', async t => {

    t.mock.method(tmdbService, 'getMovieDetails', async () => {
        throw new Error('TMDB API error: 404');
    });

    t.mock.method(repository, 'createViewing', async () => {
        assert.fail('Unexpected database write');
    });

    const res = mockResponse();

    await controller.createViewing(
        mockRequest(validBody),
        res
    );

    assert.equal(res.statusCode, 404);
});

test('createViewing rejects mismatched TMDB movie', async t => {

    t.mock.method(tmdbService, 'getMovieDetails', async () => ({
        id: 999
    }));

    t.mock.method(repository, 'createViewing', async () => {
        assert.fail('Unexpected database write');
    });

    const res = mockResponse();

    await controller.createViewing(
        mockRequest(validBody),
        res
    );

    assert.equal(res.statusCode, 502);
});

test('getViewingById returns public viewing', async t => {

    const viewing = { id: 10, user_id: 1 };

    t.mock.method(repository, 'getViewingById', async id => {
        assert.equal(id, 10);
        return viewing;
    });

    const req = mockRequest();
    delete req.user;

    const res = mockResponse();

    await controller.getViewingById(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.viewing, viewing);
    assert.equal(res.headers['Cache-Control'], 'private, no-store');
});

test('getViewingById returns 404 for missing viewing', async t => {

    t.mock.method(repository, 'getViewingById', async () => null);

    const res = mockResponse();

    await controller.getViewingById(mockRequest(), res);

    assert.equal(res.statusCode, 404);
});

test('getUserViewings returns paginated public diary', async t => {

    const rows = Array.from(
        { length: 21 },
        (_, index) => ({ id: index + 1 })
    );

    t.mock.method(profileRepository, 'findProfileByUsername', async username => {
        assert.equal(username, 'peliculero_test');
        return { id: 1 };
    });

    t.mock.method(repository, 'getUserViewings', async (id, limit, offset) => {
        assert.equal(id, 1);
        assert.equal(limit, 21);
        assert.equal(offset, 20);
        return rows;
    });

    const req = mockRequest();
    req.query.page = '2';
    delete req.user;

    const res = mockResponse();

    await controller.getUserViewings(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.viewings.length, 20);

    assert.deepEqual(res.body.pagination, {
        page: 2,
        pageSize: 20,
        hasMore: true
    });
});

test('getUserViewings returns 404 for missing user', async t => {

    t.mock.method(
        profileRepository,
        'findProfileByUsername',
        async () => null
    );

    const res = mockResponse();

    await controller.getUserViewings(mockRequest(), res);

    assert.equal(res.statusCode, 404);
});

test('getMovieViewings uses authenticated user ID', async t => {

    t.mock.method(repository, 'getMovieViewings', async (userId, movieId, limit, offset) => {

        assert.equal(userId, 1);
        assert.equal(movieId, 157336);
        assert.equal(limit, 21);
        assert.equal(offset, 0);

        return [];
    });

    const res = mockResponse();

    await controller.getMovieViewings(mockRequest(), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.viewings, []);
    assert.equal(res.body.pagination.hasMore, false);
});

test('getMovieViewings rejects invalid pagination', async t => {

    t.mock.method(repository, 'getMovieViewings', async () => {
        assert.fail('Unexpected database request');
    });

    const req = mockRequest();
    req.query.page = '501';

    const res = mockResponse();

    await controller.getMovieViewings(req, res);

    assert.equal(res.statusCode, 400);
});

test('updateViewing rejects non-owner', async t => {

    t.mock.method(repository, 'getViewingById', async () => ({
        id: 10,
        user_id: 2
    }));

    t.mock.method(repository, 'updateViewing', async () => {
        assert.fail('Unauthorized update');
    });

    const res = mockResponse();

    await controller.updateViewing(mockRequest(validBody), res);

    assert.equal(res.statusCode, 403);
});

test('updateViewing updates historical rating without invalidating cache', async t => {

    t.mock.method(repository, 'getViewingById', async () => ({
        id: 10,
        user_id: 1
    }));

    t.mock.method(repository, 'updateViewing', async (id, userId, payload) => {
        assert.equal(id, 10);
        assert.equal(userId, 1);
        assert.deepEqual(payload, validBody);

        return { id: 10, rating: 9 };
    });

    t.mock.method(recommendationCache, 'invalidate', () => {
        assert.fail('Cache should remain unchanged');
    });

    const res = mockResponse();

    await controller.updateViewing(mockRequest(validBody), res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.viewing.rating, 9);
});

test('updateViewing invalidates cache when personal rating changes', async t => {

    t.mock.method(repository, 'getViewingById', async () => ({
        id: 10,
        user_id: 1
    }));

    t.mock.method(repository, 'updateViewing', async (id, userId, payload) => {
        assert.equal(payload.updatePersonalRating, true);
        return { id: 10, rating: 9 };
    });

    const invalidate = t.mock.method(
        recommendationCache,
        'invalidate',
        userId => assert.equal(userId, 1)
    );

    const res = mockResponse();

    await controller.updateViewing(
        mockRequest({
            ...validBody,
            updatePersonalRating: true
        }),
        res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(invalidate.mock.callCount(), 1);
});

test('deleteViewing rejects non-owner', async t => {

    t.mock.method(repository, 'getViewingById', async () => ({
        id: 10,
        user_id: 2
    }));

    t.mock.method(repository, 'deleteViewing', async () => {
        assert.fail('Unauthorized deletion');
    });

    const res = mockResponse();

    await controller.deleteViewing(mockRequest(), res);

    assert.equal(res.statusCode, 403);
});

test('deleteViewing allows owner without invalidating cache', async t => {

    t.mock.method(repository, 'getViewingById', async () => ({
        id: 10,
        user_id: 1
    }));

    t.mock.method(repository, 'deleteViewing', async (id, userId) => {
        assert.equal(id, 10);
        assert.equal(userId, 1);
        return true;
    });

    t.mock.method(recommendationCache, 'invalidate', () => {
        assert.fail('Cache should remain unchanged');
    });

    const res = mockResponse();

    await controller.deleteViewing(mockRequest(), res);

    assert.equal(res.statusCode, 200);
});
