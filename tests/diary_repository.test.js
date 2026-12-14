const test = require('node:test');
const assert = require('node:assert/strict');

const { pool } = require('../src/config/database');
const repository = require('../src/repositories/diary_repository');
const activityRepository = require('../src/repositories/activity_repository');

const movie = {
    id: 157336,
    title: 'Interstellar',
    originalTitle: 'Interstellar',
    poster: null,
    year: 2014
};

const payload = {
    viewedAt: '2025-06-15',
    rating: 9,
    isRewatch: true,
    updatePersonalRating: false
};

const savedViewing = {
    id: 100,
    user_id: 1,
    movie_id: 50,
    viewed_at: '2025-06-15',
    rating: 9,
    is_rewatch: 1
};

function mockConnection(t, responses, failAt = null) {

    const operations = [];
    const queries = [];

    let queryNumber = 0;

    const connection = {

        async beginTransaction() {
            operations.push('begin');
        },

        async execute(sql, params) {

            queryNumber++;

            operations.push(`query${queryNumber}`);

            queries.push({
                sql,
                params
            });

            if (queryNumber === failAt) {
                throw new Error('Simulated database failure');
            }

            assert.ok(
                queryNumber <= responses.length,
                'Unexpected SQL query'
            );

            return responses[queryNumber - 1];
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

    t.mock.method(pool, 'getConnection', async () => connection);

    return {
        connection,
        operations,
        queries
    };
}

function createResponses() {
    return [
        [{ insertId: 50 }],
        [{ insertId: 100 }],
        [{ affectedRows: 1 }],
        [[savedViewing]]
    ];
}

test('createViewing commits diary, library and activity together', async t => {

    const { connection, operations, queries } =
        mockConnection(t, createResponses());

    t.mock.method(
        activityRepository,
        'createActivity',
        async (activity, receivedConnection) => {

            assert.equal(receivedConnection, connection);

            assert.deepEqual(activity, {
                userId: 1,
                activityType: 'movie_viewed',
                movieId: 50,
                viewingId: 100
            });

            operations.push('activity');

            return 200;
        }
    );

    const result = await repository.createViewing(
        1,
        movie,
        payload
    );

    assert.deepEqual(result, savedViewing);

    assert.match(queries[0].sql, /INSERT INTO movies/i);

    assert.deepEqual(queries[1].params, [
        1,
        50,
        '2025-06-15',
        9,
        1
    ]);

    assert.match(queries[2].sql, /INSERT INTO user_movies/i);

    assert.deepEqual(queries[2].params, [
        1,
        50,
        null,
        null
    ]);

    assert.deepEqual(operations, [
        'begin',
        'query1',
        'query2',
        'query3',
        'activity',
        'query4',
        'commit',
        'release'
    ]);
});

test('createViewing updates personal rating when requested', async t => {

    const { queries } = mockConnection(t, createResponses());

    t.mock.method(activityRepository, 'createActivity', async () => 200);

    await repository.createViewing(1, movie, {
        ...payload,
        updatePersonalRating: true
    });

    assert.deepEqual(queries[2].params, [
        1,
        50,
        9,
        9
    ]);
});

test('createViewing supports unrated first viewing', async t => {

    const { queries } = mockConnection(t, createResponses());

    t.mock.method(activityRepository, 'createActivity', async () => 200);

    await repository.createViewing(1, movie, {
        viewedAt: '2025-06-15'
    });

    assert.deepEqual(queries[1].params, [
        1,
        50,
        '2025-06-15',
        null,
        0
    ]);

    assert.deepEqual(queries[2].params, [
        1,
        50,
        null,
        null
    ]);
});

for (const failure of [1, 2, 3, 4]) {

    test(`createViewing rolls back on query ${failure} failure`, async t => {

        const { operations } = mockConnection(
            t,
            createResponses(),
            failure
        );

        t.mock.method(
            activityRepository,
            'createActivity',
            async () => 200
        );

        await assert.rejects(
            repository.createViewing(1, movie, payload),
            /Simulated database failure/
        );

        assert.ok(operations.includes('rollback'));
        assert.ok(!operations.includes('commit'));
        assert.equal(operations.at(-1), 'release');
    });
}

test('createViewing rolls back when activity creation fails', async t => {

    const { operations } = mockConnection(t, createResponses());

    t.mock.method(activityRepository, 'createActivity', async () => {
        throw new Error('Activity failure');
    });

    await assert.rejects(
        repository.createViewing(1, movie, payload),
        /Activity failure/
    );

    assert.deepEqual(operations, [
        'begin',
        'query1',
        'query2',
        'query3',
        'rollback',
        'release'
    ]);
});

test('updateViewing edits history without touching library', async t => {

    const { operations, queries } = mockConnection(t, [
        [[{ id: 100, movie_id: 50 }]],
        [{ affectedRows: 1 }],
        [[savedViewing]]
    ]);

    t.mock.method(activityRepository, 'createActivity', async () => {
        assert.fail('Editing must not create another activity');
    });

    const result = await repository.updateViewing(
        100,
        1,
        payload
    );

    assert.deepEqual(result, savedViewing);

    assert.match(queries[0].sql, /FOR UPDATE/i);
    assert.deepEqual(queries[0].params, [100, 1]);

    assert.deepEqual(queries[1].params, [
        '2025-06-15',
        9,
        1,
        100,
        1
    ]);

    assert.deepEqual(operations, [
        'begin',
        'query1',
        'query2',
        'query3',
        'commit',
        'release'
    ]);
});

test('updateViewing updates library when explicitly requested', async t => {

    const { queries, operations } = mockConnection(t, [
        [[{ id: 100, movie_id: 50 }]],
        [{ affectedRows: 1 }],
        [{ affectedRows: 1 }],
        [[savedViewing]]
    ]);

    await repository.updateViewing(100, 1, {
        ...payload,
        updatePersonalRating: true
    });

    assert.match(queries[2].sql, /INSERT INTO user_movies/i);

    assert.deepEqual(queries[2].params, [
        1,
        50,
        9,
        9
    ]);

    assert.ok(operations.includes('commit'));
});

test('updateViewing returns null when owner entry is missing', async t => {

    const { operations } = mockConnection(t, [
        [[]]
    ]);

    const result = await repository.updateViewing(
        100,
        2,
        payload
    );

    assert.equal(result, null);

    assert.deepEqual(operations, [
        'begin',
        'query1',
        'rollback',
        'release'
    ]);
});

test('updateViewing rolls back if library update fails', async t => {

    const { operations } = mockConnection(t, [
        [[{ id: 100, movie_id: 50 }]],
        [{ affectedRows: 1 }]
    ], 3);

    await assert.rejects(
        repository.updateViewing(100, 1, {
            ...payload,
            updatePersonalRating: true
        }),
        /Simulated database failure/
    );

    assert.ok(operations.includes('rollback'));
    assert.ok(!operations.includes('commit'));
    assert.equal(operations.at(-1), 'release');
});

test('deleteViewing restricts deletion to owner', async t => {

    t.mock.method(pool, 'execute', async (sql, params) => {

        assert.match(sql, /DELETE FROM movie_viewings/i);
        assert.match(sql, /AND user_id = \?/i);
        assert.deepEqual(params, [100, 1]);

        return [{ affectedRows: 1 }];
    });

    assert.equal(
        await repository.deleteViewing(100, 1),
        true
    );
});

test('deleteViewing returns false when no owned entry is deleted', async t => {

    t.mock.method(pool, 'execute', async () => [
        { affectedRows: 0 }
    ]);

    assert.equal(
        await repository.deleteViewing(100, 2),
        false
    );
});

test('getUserViewings orders entries by viewing date and ID', async t => {

    t.mock.method(pool, 'execute', async (sql, params) => {

        assert.match(sql, /v\.viewed_at DESC,\s*v\.id DESC/i);
        assert.deepEqual(params, [1, 21, 20]);

        return [[savedViewing]];
    });

    assert.deepEqual(
        await repository.getUserViewings(1, 21, 20),
        [savedViewing]
    );
});

test('getMovieViewings filters by user and TMDB movie ID', async t => {

    t.mock.method(pool, 'execute', async (sql, params) => {

        assert.match(sql, /v\.user_id = \?/i);
        assert.match(sql, /m\.tmdb_id = \?/i);
        assert.deepEqual(params, [1, 157336, 21, 0]);

        return [[savedViewing]];
    });

    assert.deepEqual(
        await repository.getMovieViewings(1, 157336, 21, 0),
        [savedViewing]
    );
});
