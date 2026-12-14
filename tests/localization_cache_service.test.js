const test = require('node:test');
const assert = require('node:assert/strict');

const {
    getLocalizedMovie
} = require('../src/services/localization_cache_service');

test('Almacena y reutiliza una pelicula', async () => {

    let calls = 0;

    const loader = async id => {
        calls++;
        return { id, title: 'Volver al futuro' };
    };

    const first = await getLocalizedMovie(10001, loader);
    const second = await getLocalizedMovie(10001, loader);

    assert.deepEqual(first, second);
    assert.equal(calls, 1);
});

test('Evita solicitudes simultaneas duplicadas', async () => {

    let calls = 0;

    const loader = async id => {

        calls++;

        await new Promise(resolve =>
            setTimeout(resolve, 20)
        );

        return { id };
    };

    const results = await Promise.all([
        getLocalizedMovie(10002, loader),
        getLocalizedMovie(10002, loader),
        getLocalizedMovie(10002, loader)
    ]);

    assert.equal(calls, 1);
    assert.equal(results.length, 3);

    assert.deepEqual(results[0], results[1]);
    assert.deepEqual(results[1], results[2]);
});

test('Distingue peliculas con diferentes identificadores', async () => {

    let calls = 0;

    const loader = async id => {
        calls++;
        return { id };
    };

    const first = await getLocalizedMovie(10003, loader);
    const second = await getLocalizedMovie(10004, loader);

    assert.notEqual(first.id, second.id);
    assert.equal(calls, 2);
});

test('No almacena solicitudes fallidas', async () => {

    let calls = 0;

    const loader = async id => {

        calls++;

        if (calls === 1) {
            throw new Error('TMDB unavailable');
        }

        return { id };
    };

    await assert.rejects(
        getLocalizedMovie(10005, loader),
        /TMDB unavailable/
    );

    const result = await getLocalizedMovie(10005, loader);

    assert.equal(result.id, 10005);
    assert.equal(calls, 2);
});

test('Normaliza identificadores numericos y strings', async () => {

    let calls = 0;

    const loader = async id => {
        calls++;
        return { id };
    };

    await getLocalizedMovie(10006, loader);
    await getLocalizedMovie('10006', loader);

    assert.equal(calls, 1);
});
