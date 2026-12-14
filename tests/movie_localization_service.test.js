const test = require('node:test');
const assert = require('node:assert/strict');

const {
    getLocalizedTitle,
    getOriginalPoster
} = require('../src/services/movie_localization_service');

const titles = [
    [105, 'Regreso al futuro', 'Volver al futuro'],
    [771, 'Solo en casa', 'Mi pobre angelito'],
    [562, 'Jungla de cristal', 'Duro de matar'],
    [278, 'Cadena perpetua', 'Sueños de libertad'],
    [680, 'Pulp Fiction', 'Tiempos violentos'],
    [18785, 'Resacón en Las Vegas', '¿Qué pasó ayer?']
];

for (const [id, title, expected] of titles) {

    test(`Localiza correctamente: ${expected}`, () => {

        assert.equal(
            getLocalizedTitle({ id, title }),
            expected
        );
    });
}

test('Prioriza la traduccion argentina', () => {

    const movie = {
        id: 999999,
        original_language: 'en',
        original_title: 'Example Movie',
        translations: {
            translations: [
                {
                    iso_639_1: 'es',
                    iso_3166_1: 'MX',
                    data: { title: 'Titulo mexicano' }
                },
                {
                    iso_639_1: 'es',
                    iso_3166_1: 'AR',
                    data: { title: 'Titulo argentino' }
                }
            ]
        }
    };

    assert.equal(
        getLocalizedTitle(movie),
        'Titulo argentino'
    );
});

test('Utiliza una traduccion latinoamericana alternativa', () => {

    const movie = {
        id: 999999,
        original_language: 'en',
        original_title: 'Example Movie',
        alternative_titles: {
            titles: [
                {
                    iso_3166_1: 'MX',
                    title: 'Titulo latinoamericano',
                    type: ''
                }
            ]
        }
    };

    assert.equal(
        getLocalizedTitle(movie),
        'Titulo latinoamericano'
    );
});

test('Conserva el titulo original si no hay traducciones', () => {

    assert.equal(
        getLocalizedTitle({
            id: 999999,
            original_language: 'en',
            original_title: 'Example Movie'
        }),
        'Example Movie'
    );
});

test('Conserva el titulo original de una pelicula argentina', () => {

    assert.equal(
        getLocalizedTitle({
            id: 999999,
            original_language: 'es',
            original_title: 'El secreto de sus ojos'
        }),
        'El secreto de sus ojos'
    );
});

test('Prioriza el poster en el idioma original', () => {

    const movie = {
        original_language: 'ja',
        images: {
            posters: [
                {
                    iso_639_1: 'en',
                    file_path: '/english.jpg',
                    vote_average: 9
                },
                {
                    iso_639_1: 'ja',
                    file_path: '/japanese.jpg',
                    vote_average: 7
                }
            ]
        }
    };

    assert.equal(
        getOriginalPoster(movie),
        '/japanese.jpg'
    );
});

test('Selecciona el poster original mejor valorado', () => {

    const movie = {
        original_language: 'en',
        images: {
            posters: [
                {
                    iso_639_1: 'en',
                    file_path: '/first.jpg',
                    vote_average: 5
                },
                {
                    iso_639_1: 'en',
                    file_path: '/second.jpg',
                    vote_average: 8
                }
            ]
        }
    };

    assert.equal(
        getOriginalPoster(movie),
        '/second.jpg'
    );
});

test('Utiliza el poster ingles como alternativa', () => {

    assert.equal(
        getOriginalPoster({
            original_language: 'ja',
            images: {
                posters: [
                    {
                        iso_639_1: 'en',
                        file_path: '/english.jpg'
                    }
                ]
            }
        }),
        '/english.jpg'
    );
});

test('Utiliza un poster sin idioma como alternativa', () => {

    assert.equal(
        getOriginalPoster({
            original_language: 'ja',
            images: {
                posters: [
                    {
                        iso_639_1: null,
                        file_path: '/neutral.jpg'
                    }
                ]
            }
        }),
        '/neutral.jpg'
    );
});

test('Conserva el poster disponible si no hay alternativas', () => {

    assert.equal(
        getOriginalPoster({
            poster_path: '/fallback.jpg'
        }),
        '/fallback.jpg'
    );
});

test('Devuelve null si no existe ningun poster', () => {

    assert.equal(
        getOriginalPoster({}),
        null
    );
});
