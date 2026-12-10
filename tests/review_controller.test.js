const test = require('node:test');
const assert = require('node:assert/strict');

const controller = require('../src/controllers/review_controller');
const repository = require('../src/repositories/review_repository');
const profileRepository = require('../src/repositories/profile_repository');
const tmdbService = require('../src/services/tmdb_service');
const metadataService = require('../src/services/metadata_service');
const cache = require('../src/services/recommendation_cache_service');


// ========================================
// TEST HELPERS
// ========================================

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

function mockRequest(overrides = {}) {

    return {
        user: { id: 1 },
        params: {
            tmdbId: '278',
            reviewId: '10',
            username: 'cinefilo'
        },
        query: {},
        body: {
            content: 'Una pelicula extraordinaria.',
            containsSpoilers: false
        },
        ...overrides
    };
}

function forbid(t, object, method) {

    t.mock.method(object, method, async () => {
        assert.fail(`Unexpected call: ${method}`);
    });
}


// ========================================
// VALIDATION
// ========================================

test('Rejects invalid movie IDs', async t => {

    forbid(t, repository, 'getUserMovieReview');

    for (const id of ['0', '-1', 'abc', '1.5', '4294967296']) {

        const req = mockRequest({
            params: { tmdbId: id }
        });

        const res = mockResponse();

        await controller.createReview(req, res);

        assert.equal(res.statusCode, 400);
    }
});


test('Rejects invalid review content', async t => {

    forbid(t, repository, 'getUserMovieReview');

    for (const content of [
        undefined,
        null,
        123,
        '',
        '   ',
        'Muy buena',
        'a'.repeat(3001)
    ]) {

        const req = mockRequest({
            body: { content }
        });

        const res = mockResponse();

        await controller.createReview(req, res);

        assert.equal(res.statusCode, 400);
    }
});


test('Rejects non-boolean spoiler values', async t => {

    forbid(t, repository, 'getUserMovieReview');

    for (const containsSpoilers of ['true', 1, null]) {

        const req = mockRequest({
            body: {
                content: 'Una pelicula extraordinaria.',
                containsSpoilers
            }
        });

        const res = mockResponse();

        await controller.createReview(req, res);

        assert.equal(res.statusCode, 400);
    }
});


// ========================================
// CREATE REVIEW
// ========================================

test('Rejects duplicate reviews', async t => {

    t.mock.method(
        repository,
        'getUserMovieReview',
        async () => ({ id: 10 })
    );

    forbid(t, tmdbService, 'getMovieDetails');

    const res = mockResponse();

    await controller.createReview(mockRequest(), res);

    assert.equal(res.statusCode, 409);
});


test('Creates review and invalidates recommendation cache', async t => {

    const movie = { id: 278, title: 'Test movie' };
    const review = { id: 10, user_id: 1 };
    const operations = [];

    t.mock.method(
        repository,
        'getUserMovieReview',
        async () => null
    );

    t.mock.method(
        tmdbService,
        'getMovieDetails',
        async id => {
            assert.equal(id, 278);
            return movie;
        }
    );

    t.mock.method(
        repository,
        'createReview',
        async (userId, receivedMovie, content, spoilers) => {

            assert.equal(userId, 1);
            assert.deepEqual(receivedMovie, movie);
            assert.equal(content, 'Una pelicula extraordinaria.');
            assert.equal(spoilers, false);

            operations.push('create');

            return review;
        }
    );

    t.mock.method(cache, 'invalidate', userId => {

        assert.equal(userId, 1);

        operations.push('invalidate');
    });

    t.mock.method(
        metadataService,
        'synchronizeMovieSafely',
        async receivedMovie => {

            assert.deepEqual(receivedMovie, movie);

            operations.push('sync');

            return true;
        }
    );

    const req = mockRequest({
        body: {
            content: '  Una pelicula extraordinaria.  '
        }
    });

    const res = mockResponse();

    await controller.createReview(req, res);

    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body.review, review);

    assert.deepEqual(operations, [
        'create',
        'invalidate',
        'sync',
        'invalidate'
    ]);
});


test('Returns 404 when movie does not exist', async t => {

    t.mock.method(
        repository,
        'getUserMovieReview',
        async () => null
    );

    t.mock.method(
        tmdbService,
        'getMovieDetails',
        async () => {
            throw new Error('TMDB API error: 404');
        }
    );

    forbid(t, repository, 'createReview');

    const res = mockResponse();

    await controller.createReview(mockRequest(), res);

    assert.equal(res.statusCode, 404);
});


test('Rejects mismatched TMDB movie IDs', async t => {

    t.mock.method(
        repository,
        'getUserMovieReview',
        async () => null
    );

    t.mock.method(
        tmdbService,
        'getMovieDetails',
        async () => ({ id: 999 })
    );

    forbid(t, repository, 'createReview');

    const res = mockResponse();

    await controller.createReview(mockRequest(), res);

    assert.equal(res.statusCode, 502);
});


test('Handles concurrent duplicate review insertion', async t => {

    t.mock.method(
        repository,
        'getUserMovieReview',
        async () => null
    );

    t.mock.method(
        tmdbService,
        'getMovieDetails',
        async () => ({ id: 278 })
    );

    t.mock.method(
        repository,
        'createReview',
        async () => {
            throw Object.assign(new Error('Duplicate'), {
                code: 'ER_DUP_ENTRY'
            });
        }
    );

    forbid(t, cache, 'invalidate');
    forbid(t, metadataService, 'synchronizeMovieSafely');

    const res = mockResponse();

    await controller.createReview(mockRequest(), res);

    assert.equal(res.statusCode, 409);
});


// ========================================
// PUBLIC REVIEWS AND PAGINATION
// ========================================

test('Guests can read movie reviews', async t => {

    const reviews = [{ id: 10 }];

    t.mock.method(
        repository,
        'getMovieReviews',
        async (...args) => {

            assert.deepEqual(args, [278, null, 21, 0]);

            return reviews;
        }
    );

    forbid(t, repository, 'getUserMovieReview');

    const res = mockResponse();

    await controller.getMovieReviews(
        mockRequest({ user: undefined }),
        res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.reviews, reviews);
    assert.equal(res.body.myReview, null);
    assert.equal(res.headers['Cache-Control'], 'private, no-store');
});


test('Rejects invalid review pages', async t => {

    forbid(t, repository, 'getMovieReviews');

    for (const page of ['0', '-1', '501', '1.5', 'abc']) {

        const res = mockResponse();

        await controller.getMovieReviews(
            mockRequest({ query: { page } }),
            res
        );

        assert.equal(res.statusCode, 400);
    }
});


test('Returns paginated reviews and current user review', async t => {

    const reviews = Array.from(
        { length: 21 },
        (_, i) => ({ id: i + 1 })
    );

    const mine = { id: 100, user_id: 1 };

    t.mock.method(
        repository,
        'getMovieReviews',
        async (...args) => {

            assert.deepEqual(args, [278, 1, 21, 20]);

            return reviews;
        }
    );

    t.mock.method(
        repository,
        'getUserMovieReview',
        async (...args) => {

            assert.deepEqual(args, [1, 278, 1]);

            return mine;
        }
    );

    const res = mockResponse();

    await controller.getMovieReviews(
        mockRequest({ query: { page: '2' } }),
        res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.reviews.length, 20);
    assert.deepEqual(res.body.myReview, mine);

    assert.deepEqual(res.body.pagination, {
        page: 2,
        pageSize: 20,
        hasMore: true
    });
});


test('Last allowed page cannot offer another page', async t => {

    t.mock.method(
        repository,
        'getMovieReviews',
        async () => Array.from(
            { length: 21 },
            (_, i) => ({ id: i + 1 })
        )
    );

    const res = mockResponse();

    await controller.getMovieReviews(
        mockRequest({
            user: undefined,
            query: { page: '500' }
        }),
        res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.pagination.hasMore, false);
});


test('Returns 404 for nonexistent user profile', async t => {

    t.mock.method(
        profileRepository,
        'findProfileByUsername',
        async () => null
    );

    forbid(t, repository, 'getUserReviews');

    const res = mockResponse();

    await controller.getUserReviews(mockRequest(), res);

    assert.equal(res.statusCode, 404);
});


test('Returns 404 for nonexistent review', async t => {

    t.mock.method(
        repository,
        'getReviewById',
        async () => null
    );

    const res = mockResponse();

    await controller.getReviewById(mockRequest(), res);

    assert.equal(res.statusCode, 404);
});


// ========================================
// OWNERSHIP
// ========================================

test('Users cannot edit another user review', async t => {

    t.mock.method(
        repository,
        'getReviewById',
        async () => ({ id: 10, user_id: 2 })
    );

    forbid(t, repository, 'updateReview');

    const res = mockResponse();

    await controller.updateReview(mockRequest(), res);

    assert.equal(res.statusCode, 403);
});


test('Users cannot delete another user review', async t => {

    t.mock.method(
        repository,
        'getReviewById',
        async () => ({ id: 10, user_id: 2 })
    );

    forbid(t, repository, 'deleteReview');

    const res = mockResponse();

    await controller.deleteReview(mockRequest(), res);

    assert.equal(res.statusCode, 403);
});


test('Authors can edit their own review', async t => {

    const review = {
        id: 10,
        user_id: 1,
        content: 'Una pelicula extraordinaria.'
    };

    t.mock.method(
        repository,
        'getReviewById',
        async () => review
    );

    t.mock.method(
        repository,
        'updateReview',
        async (...args) => {

            assert.deepEqual(args, [
                10,
                1,
                'Una pelicula extraordinaria.',
                false
            ]);

            return review;
        }
    );

    const res = mockResponse();

    await controller.updateReview(mockRequest(), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.review, review);
});


test('Authors can delete their own review', async t => {

    t.mock.method(
        repository,
        'getReviewById',
        async () => ({ id: 10, user_id: 1 })
    );

    t.mock.method(
        repository,
        'deleteReview',
        async (...args) => {

            assert.deepEqual(args, [10, 1]);

            return true;
        }
    );

    const res = mockResponse();

    await controller.deleteReview(mockRequest(), res);

    assert.equal(res.statusCode, 200);
});


// ========================================
// LIKES
// ========================================

test('Like returns updated count and viewer status', async t => {

    let liked = false;

    t.mock.method(
        repository,
        'getReviewById',
        async () => ({
            id: 10,
            liked_by_me: liked ? 1 : 0,
            likes_count: liked ? 1 : 0
        })
    );

    t.mock.method(
        repository,
        'likeReview',
        async (...args) => {

            assert.deepEqual(args, [10, 1]);

            liked = true;
        }
    );

    const res = mockResponse();

    await controller.likeReview(mockRequest(), res);

    assert.equal(res.statusCode, 200);

    assert.deepEqual(res.body, {
        reviewId: 10,
        likedByMe: true,
        likesCount: 1
    });
});


test('Unlike returns updated count and viewer status', async t => {

    let liked = true;

    t.mock.method(
        repository,
        'getReviewById',
        async () => ({
            id: 10,
            liked_by_me: liked ? 1 : 0,
            likes_count: liked ? 1 : 0
        })
    );

    t.mock.method(
        repository,
        'unlikeReview',
        async (...args) => {

            assert.deepEqual(args, [10, 1]);

            liked = false;
        }
    );

    const res = mockResponse();

    await controller.unlikeReview(mockRequest(), res);

    assert.equal(res.statusCode, 200);

    assert.deepEqual(res.body, {
        reviewId: 10,
        likedByMe: false,
        likesCount: 0
    });
});


test('Cannot like a nonexistent review', async t => {

    t.mock.method(
        repository,
        'getReviewById',
        async () => null
    );

    forbid(t, repository, 'likeReview');

    const res = mockResponse();

    await controller.likeReview(mockRequest(), res);

    assert.equal(res.statusCode, 404);
});
