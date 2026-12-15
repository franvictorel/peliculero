const personService = require('../services/person_service');

const VALID_ROLES = [
    'all',
    'actor',
    'director',
    'writer',
    'producer'
];

const VALID_STATUSES = [
    'all',
    'watched',
    'watchlist',
    'unwatched'
];

const VALID_SORTS = [
    'relevance',
    'newest',
    'oldest',
    'rating'
];

function isValidId(id) {

    return typeof id === 'string'
        && /^\d+$/.test(id)
        && Number.isSafeInteger(Number(id))
        && Number(id) > 0
        && Number(id) <= 4294967295;
}

function handleError(error, res) {

    if (error.message === 'TMDB API error: 404') {

        return res.status(404).json({
            error: 'No encontramos ese artista.'
        });
    }

    console.error(error.message);

    return res.status(502).json({
        error: 'No se pudo obtener la información del artista.'
    });
}

async function getPersonDetails(req, res) {

    const { id } = req.params;

    if (!isValidId(id)) {

        return res.status(400).json({
            error: 'El identificador del artista no es válido.'
        });
    }

    try {

        const person =
            await personService.getPersonDetails(
                Number(id)
            );

        return res.status(200).json({ person });

    } catch (error) {

        return handleError(error, res);
    }
}

async function getFilmography(req, res) {

    res.set('Cache-Control', 'private, no-store');

    const { id } = req.params;

    const {
        role = 'all',
        page = '1',
        status = 'all',
        sort = 'relevance'
    } = req.query;

    if (!isValidId(id)) {

        return res.status(400).json({
            error: 'El identificador del artista no es válido.'
        });
    }

    if (!VALID_ROLES.includes(role)) {

        return res.status(400).json({
            error: 'El rol seleccionado no es válido.'
        });
    }

    if (!VALID_STATUSES.includes(status)) {

        return res.status(400).json({
            error: 'El estado seleccionado no es válido.'
        });
    }

    if (!VALID_SORTS.includes(sort)) {

        return res.status(400).json({
            error: 'El orden seleccionado no es válido.'
        });
    }

    if (
        typeof page !== 'string'
        || !/^\d+$/.test(page)
        || !Number.isInteger(Number(page))
        || Number(page) < 1
        || Number(page) > 500
    ) {

        return res.status(400).json({
            error: 'El número de página no es válido.'
        });
    }

    if (status !== 'all' && !req.user) {

        return res.status(401).json({
            error: 'Debés iniciar sesión para utilizar este filtro.'
        });
    }

    try {

        const result =
            await personService.getFilmography(
                Number(id),
                {
                    role,
                    page: Number(page),
                    status,
                    sort,
                    userId: req.user?.id ?? null
                }
            );

        return res.status(200).json(result);

    } catch (error) {

        return handleError(error, res);
    }
}

module.exports = {
    getPersonDetails,
    getFilmography
};
