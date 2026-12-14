const test = require('node:test');
const assert = require('node:assert/strict');

const {
    upsertMovie
} = require('../src/repositories/movie_repository');

test('Devuelve el identificador interno de la pelicula', async () => {

    const connection = {
        execute: async () => [{ insertId: 42 }]
    };

    const id = await upsertMovie(connection, {
        id: 105,
        title: 'Volver al futuro'
    });

    assert.equal(id, 42);
});

test('Persiste los datos localizados', async () => {

    let receivedParams;

    const connection = {
        execute: async (sql, params) => {
            receivedParams = params;
            return [{ insertId: 42 }];
        }
    };

    await upsertMovie(connection, {
        id: 105,
        title: 'Volver al futuro',
        originalTitle: 'Back to the Future',
        poster: '/original.jpg',
        year: '1985'
    });

    assert.deepEqual(receivedParams, [
        105,
        'Volver al futuro',
        'Back to the Future',
        '/original.jpg',
        '1985'
    ]);
});

test('Actualiza el catalogo conservando el identificador', async () => {

    let receivedSql;

    const connection = {
        execute: async sql => {
            receivedSql = sql;
            return [{ insertId: 42 }];
        }
    };

    await upsertMovie(connection, {
        id: 105,
        title: 'Volver al futuro'
    });

    assert.match(receivedSql, /ON DUPLICATE KEY UPDATE/i);
    assert.match(receivedSql, /LAST_INSERT_ID\(id\)/i);
    assert.match(receivedSql, /title = incoming.title/i);
    assert.match(receivedSql, /poster_path = COALESCE/i);
});

test('Acepta campos opcionales ausentes', async () => {

    let receivedParams;

    const connection = {
        execute: async (sql, params) => {
            receivedParams = params;
            return [{ insertId: 42 }];
        }
    };

    await upsertMovie(connection, {
        id: 105,
        title: 'Volver al futuro'
    });

    assert.deepEqual(receivedParams, [
        105,
        'Volver al futuro',
        null,
        null,
        null
    ]);
});

test('Propaga los errores de persistencia', async () => {

    const connection = {
        execute: async () => {
            throw new Error('Database error');
        }
    };

    await assert.rejects(
        upsertMovie(connection, {
            id: 105,
            title: 'Volver al futuro'
        }),
        /Database error/
    );
});
