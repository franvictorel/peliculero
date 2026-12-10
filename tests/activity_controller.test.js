const test = require('node:test');
const assert = require('node:assert/strict');

const controller = require(
    '../src/controllers/activity_controller'
);

const repository = require(
    '../src/repositories/activity_repository'
);

function mockResponse() {

    return {
        statusCode: null,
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

function mockRequest(query = {}) {

    return {
        user: { id: 1 },
        query
    };
}


// ========================================
// TEST 1: INVALID PAGINATION
// ========================================

test('Rejects invalid feed pages', async t => {

    const mock = t.mock.method(
        repository,
        'getFeed',
        async () => {
            assert.fail('Repository should not be called');
        }
    );

    for (const page of ['0', '-1', '501', '1.5', 'abc']) {

        const res = mockResponse();

        await controller.getFeed(
            mockRequest({ page }),
            res
        );

        assert.equal(res.statusCode, 400);
    }

    assert.equal(mock.mock.callCount(), 0);
});


// ========================================
// TEST 2: DEFAULT PAGE
// ========================================

test('Returns first feed page by default', async t => {

    const activities = [
        { id: 1, activity_type: 'movie_rated' },
        { id: 2, activity_type: 'review_created' }
    ];

    t.mock.method(
        repository,
        'getFeed',
        async (...args) => {

            assert.deepEqual(args, [1, 21, 0]);

            return activities;
        }
    );

    const res = mockResponse();

    await controller.getFeed(mockRequest(), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.activities, activities);

    assert.deepEqual(res.body.pagination, {
        page: 1,
        pageSize: 20,
        hasMore: false
    });
});


// ========================================
// TEST 3: PAGINATION
// ========================================

test('Returns twenty activities and indicates more results', async t => {

    t.mock.method(
        repository,
        'getFeed',
        async (...args) => {

            assert.deepEqual(args, [1, 21, 20]);

            return Array.from(
                { length: 21 },
                (_, i) => ({ id: i + 1 })
            );
        }
    );

    const res = mockResponse();

    await controller.getFeed(
        mockRequest({ page: '2' }),
        res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.activities.length, 20);

    assert.deepEqual(res.body.pagination, {
        page: 2,
        pageSize: 20,
        hasMore: true
    });
});


// ========================================
// TEST 4: LAST PAGE
// ========================================

test('Does not offer pages beyond the maximum', async t => {

    t.mock.method(
        repository,
        'getFeed',
        async (...args) => {

            assert.deepEqual(args, [1, 21, 9980]);

            return Array.from(
                { length: 21 },
                (_, i) => ({ id: i + 1 })
            );
        }
    );

    const res = mockResponse();

    await controller.getFeed(
        mockRequest({ page: '500' }),
        res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.pagination.hasMore, false);
});


// ========================================
// TEST 5: EMPTY FEED
// ========================================

test('Returns an empty feed correctly', async t => {

    t.mock.method(
        repository,
        'getFeed',
        async () => []
    );

    const res = mockResponse();

    await controller.getFeed(mockRequest(), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.activities, []);
    assert.equal(res.body.pagination.hasMore, false);
});


// ========================================
// TEST 6: PRIVATE CACHE
// ========================================

test('Personalized feed cannot be cached', async t => {

    t.mock.method(
        repository,
        'getFeed',
        async () => []
    );

    const res = mockResponse();

    await controller.getFeed(mockRequest(), res);

    assert.equal(
        res.headers['Cache-Control'],
        'private, no-store'
    );
});


// ========================================
// TEST 7: DATABASE ERROR
// ========================================

test('Returns 500 when feed repository fails', async t => {

    t.mock.method(console, 'error', () => {});

    t.mock.method(
        repository,
        'getFeed',
        async () => {
            throw new Error('Database failure');
        }
    );

    const res = mockResponse();

    await controller.getFeed(mockRequest(), res);

    assert.equal(res.statusCode, 500);
    assert.equal(
        res.body.message,
        'No se pudo obtener la actividad.'
    );
});


// ========================================
// TEST 8: REVIEW ACTIVITY PAYLOAD
// ========================================

test('Preserves review information in feed response', async t => {

    const activity = {
        id: 200,
        activity_type: 'review_created',
        review_id: 100,
        review_content: 'Una pelicula extraordinaria.',
        contains_spoilers: 1,
        personal_rating: 10,
        likes_count: 3,
        liked_by_me: 1
    };

    t.mock.method(
        repository,
        'getFeed',
        async () => [activity]
    );

    const res = mockResponse();

    await controller.getFeed(mockRequest(), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.activities[0], activity);
});
