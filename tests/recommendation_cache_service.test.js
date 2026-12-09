const test = require('node:test');

const assert = require('node:assert/strict');

const cache = require(
    '../src/services/recommendation_cache_service'
);


test.beforeEach(() => {

    cache.clear();
});


test('First request generates recommendations', async () => {

    const result = await cache.getOrGenerate(

        1,

        async () => ({ recommendations: [1, 2, 3] })
    );

    assert.equal(result.cache.hit, false);

    assert.deepEqual(
        result.recommendations,
        [1, 2, 3]
    );
});


test('Second request uses cached recommendations', async () => {

    let executions = 0;

    const generator = async () => {

        executions++;

        return { recommendations: [1, 2, 3] };
    };

    await cache.getOrGenerate(1, generator);

    const result =
        await cache.getOrGenerate(1, generator);

    assert.equal(executions, 1);

    assert.equal(result.cache.hit, true);
});


test('Different users have independent caches', async () => {

    const generator = async userId => ({

        recommendations: [userId]
    });

    const first =
        await cache.getOrGenerate(1, generator);

    const second =
        await cache.getOrGenerate(2, generator);

    assert.deepEqual(first.recommendations, [1]);

    assert.deepEqual(second.recommendations, [2]);

    assert.equal(cache.getStats().entries, 2);
});


test('Invalidation forces a new generation', async () => {

    let executions = 0;

    const generator = async () => {

        executions++;

        return { recommendations: [executions] };
    };

    await cache.getOrGenerate(1, generator);

    cache.invalidate(1);

    const result =
        await cache.getOrGenerate(1, generator);

    assert.equal(executions, 2);

    assert.equal(result.cache.hit, false);

    assert.deepEqual(result.recommendations, [2]);
});


test('Concurrent requests share one generation', async () => {

    let executions = 0;

    const generator = async () => {

        executions++;

        return { recommendations: [1, 2, 3] };
    };

    await Promise.all([

        cache.getOrGenerate(1, generator),

        cache.getOrGenerate(1, generator),

        cache.getOrGenerate(1, generator)
    ]);

    assert.equal(executions, 1);
});


test('Failed generations are not cached', async () => {

    await assert.rejects(

        cache.getOrGenerate(1, async () => {

            throw new Error('TMDB unavailable');
        })
    );

    assert.equal(cache.getStats().entries, 0);

    assert.equal(cache.getStats().pendingRequests, 0);
});


test('Invalidated generation cannot refill cache', async () => {

    let finishGeneration;

    const pending = cache.getOrGenerate(

        1,

        () => new Promise(resolve => {

            finishGeneration = resolve;
        })
    );

    await Promise.resolve();

    cache.invalidate(1);

    finishGeneration({

        recommendations: [1, 2, 3]
    });

    await pending;

    assert.equal(cache.getStats().entries, 0);
});


test('Cache expires after TTL', async t => {

    t.mock.method(Date, 'now', () => 1000000);

    let executions = 0;

    const generator = async () => ({

        recommendations: [++executions]
    });

    await cache.getOrGenerate(1, generator);

    Date.now.mock.mockImplementation(
        () => 1000000 + 30 * 60 * 1000 + 1
    );

    const result =
        await cache.getOrGenerate(1, generator);

    assert.equal(executions, 2);

    assert.equal(result.cache.hit, false);
});


test('Cache respects maximum capacity', async () => {

    const generator = async userId => ({

        recommendations: [userId]
    });

    for (let id = 1; id <= 501; id++) {

        await cache.getOrGenerate(id, generator);
    }

    assert.equal(cache.getStats().entries, 500);

    const result =
        await cache.getOrGenerate(1, generator);

    assert.equal(result.cache.hit, false);
});