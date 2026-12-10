const test = require('node:test');
const assert = require('node:assert/strict');

const { pool } = require('../src/config/database');

const repository = require(
    '../src/repositories/review_repository'
);

const activityRepository = require(
    '../src/repositories/activity_repository'
);


// ========================================
// TEST HELPERS
// ========================================

const movie = {
    id: 278,
    title: 'The Shawshank Redemption',
    originalTitle: 'The Shawshank Redemption',
    poster: '/poster.jpg',
    year: 1994
};

const review = {
    id: 100,
    user_id: 1,
    movie_id: 50,
    content: 'Una pelicula extraordinaria.',
    contains_spoilers: 0
};

function mockConnection(t, failAt = null) {

    const operations = [];
    let queryNumber = 0;

    const connection = {

        async beginTransaction() {
            operations.push('begin');
        },

        async execute(sql, params) {

            queryNumber++;

            operations.push(`query-${queryNumber}`);

            if (queryNumber === failAt) {
                throw new Error('Database failure');
            }

            switch (queryNumber) {

                case 1:
                    assert.match(sql, /INSERT INTO movies/);

                    assert.deepEqual(params, [
                        278,
                        movie.title,
                        movie.originalTitle,
                        movie.poster,
                        1994
                    ]);

                    return [{ insertId: 50 }];

                case 2:
                    assert.match(sql, /INSERT INTO reviews/);

                    assert.deepEqual(params, [
                        1,
                        50,
                        review.content,
                        0
                    ]);

                    return [{ insertId: 100 }];

                case 3:
                    assert.match(sql, /INSERT INTO user_movies/);

                    assert.deepEqual(params, [1, 50]);

                    return [{ affectedRows: 1 }];

                case 4:
                    assert.match(sql, /SELECT/);

                    assert.deepEqual(params, [1, 100]);

                    return [[review]];

                default:
                    assert.fail('Unexpected database query');
            }
        },

        async commit() {
            operations.push('commit');
        },

        async rollback() {
            operations.push('rollback');
        },

        release() {
            operations.push('release');
        }
    };

    t.mock.method(
        pool,
        'getConnection',
        async () => connection
    );

    return { connection, operations };
}


// ========================================
// TEST 1: SUCCESSFUL TRANSACTION
// ========================================

test('Creates review and activity in the same transaction', async t => {

    const { connection, operations } = mockConnection(t);

    t.mock.method(
        activityRepository,
        'createActivity',
        async (activity, receivedConnection) => {

            assert.equal(receivedConnection, connection);

            assert.deepEqual(activity, {
                userId: 1,
                activityType: 'review_created',
                movieId: 50,
                reviewId: 100
            });

            operations.push('activity');

            return 200;
        }
    );

    const result = await repository.createReview(
        1,
        movie,
        review.content
    );

    assert.deepEqual(result, review);

    assert.deepEqual(operations, [
        'begin',
        'query-1',
        'query-2',
        'query-3',
        'query-4',
        'activity',
        'commit',
        'release'
    ]);
});


// ========================================
// TEST 2: REVIEW INSERTION FAILURE
// ========================================

test('Rolls back when review insertion fails', async t => {

    const { operations } = mockConnection(t, 2);

    const activityMock = t.mock.method(
        activityRepository,
        'createActivity',
        async () => {
            assert.fail('Activity should not be created');
        }
    );

    await assert.rejects(
        repository.createReview(1, movie, review.content),
        /Database failure/
    );

    assert.equal(activityMock.mock.callCount(), 0);

    assert.deepEqual(operations, [
        'begin',
        'query-1',
        'query-2',
        'rollback',
        'release'
    ]);
});


// ========================================
// TEST 3: LIBRARY FAILURE
// ========================================

test('Rolls back when updating the library fails', async t => {

    const { operations } = mockConnection(t, 3);

    const activityMock = t.mock.method(
        activityRepository,
        'createActivity',
        async () => {
            assert.fail('Activity should not be created');
        }
    );

    await assert.rejects(
        repository.createReview(1, movie, review.content),
        /Database failure/
    );

    assert.equal(activityMock.mock.callCount(), 0);

    assert.deepEqual(operations, [
        'begin',
        'query-1',
        'query-2',
        'query-3',
        'rollback',
        'release'
    ]);
});


// ========================================
// TEST 4: ACTIVITY FAILURE
// ========================================

test('Rolls back review when activity creation fails', async t => {

    const { operations } = mockConnection(t);

    t.mock.method(
        activityRepository,
        'createActivity',
        async () => {

            operations.push('activity');

            throw new Error('Activity failure');
        }
    );

    await assert.rejects(
        repository.createReview(1, movie, review.content),
        /Activity failure/
    );

    assert.deepEqual(operations, [
        'begin',
        'query-1',
        'query-2',
        'query-3',
        'query-4',
        'activity',
        'rollback',
        'release'
    ]);
});


// ========================================
// TEST 5: LIKE REVIEW
// ========================================

test('Registers a review like', async t => {

    t.mock.method(pool, 'execute', async (sql, params) => {

        assert.match(sql, /INSERT INTO review_likes/);
        assert.deepEqual(params, [100, 2]);

        return [{ affectedRows: 1 }];
    });

    const result = await repository.likeReview(100, 2);

    assert.equal(result, true);
});


// ========================================
// TEST 6: DUPLICATE LIKE
// ========================================

test('Duplicate likes are handled without throwing', async t => {

    t.mock.method(pool, 'execute', async () => {

        throw Object.assign(new Error('Duplicate like'), {
            code: 'ER_DUP_ENTRY'
        });
    });

    const result = await repository.likeReview(100, 2);

    assert.equal(result, false);
});


// ========================================
// TEST 7: UNEXPECTED LIKE ERROR
// ========================================

test('Unexpected like errors are propagated', async t => {

    t.mock.method(pool, 'execute', async () => {

        throw Object.assign(new Error('Database unavailable'), {
            code: 'ECONNREFUSED'
        });
    });

    await assert.rejects(
        repository.likeReview(100, 2),
        /Database unavailable/
    );
});


// ========================================
// TEST 8: UNLIKE REVIEW
// ========================================

test('Removes an existing like', async t => {

    t.mock.method(pool, 'execute', async (sql, params) => {

        assert.match(sql, /DELETE FROM review_likes/);
        assert.deepEqual(params, [100, 2]);

        return [{ affectedRows: 1 }];
    });

    assert.equal(
        await repository.unlikeReview(100, 2),
        true
    );
});


// ========================================
// TEST 9: REPEATED UNLIKE
// ========================================

test('Removing a nonexistent like is harmless', async t => {

    t.mock.method(pool, 'execute', async () => {

        return [{ affectedRows: 0 }];
    });

    assert.equal(
        await repository.unlikeReview(100, 2),
        false
    );
});


// ========================================
// TEST 10: DELETE REVIEW
// ========================================

test('Deletes review using both review ID and author ID', async t => {

    t.mock.method(pool, 'execute', async (sql, params) => {

        assert.match(sql, /DELETE FROM reviews/);
        assert.match(sql, /AND user_id = \?/);
        assert.deepEqual(params, [100, 1]);

        return [{ affectedRows: 1 }];
    });

    assert.equal(
        await repository.deleteReview(100, 1),
        true
    );
});


// ========================================
// TEST 11: DELETE NONEXISTENT REVIEW
// ========================================

test('Returns false when no review was deleted', async t => {

    t.mock.method(pool, 'execute', async () => {

        return [{ affectedRows: 0 }];
    });

    assert.equal(
        await repository.deleteReview(100, 1),
        false
    );
});
