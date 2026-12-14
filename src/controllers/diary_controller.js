const diaryRepository = require('../repositories/diary_repository');
const profileRepository = require('../repositories/profile_repository');
const tmdbService = require('../services/tmdb_service');
const metadataService = require('../services/metadata_service');
const recommendationCache = require('../services/recommendation_cache_service');

const PAGE_SIZE = 20;

function isValidId(id) {
    return Number.isSafeInteger(id)
        && id > 0
        && id <= 4294967295;
}

function isValidDate(value) {
    if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value < '1000-01-01'
    ) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(date.getTime())
        && date.toISOString().slice(0, 10) === value;
}

function getToday(timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());

    const year = parts.find(p => p.type === 'year').value;
    const month = parts.find(p => p.type === 'month').value;
    const day = parts.find(p => p.type === 'day').value;

    return `${year}-${month}-${day}`;
}

function validateViewing(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { error: 'Datos invalidos.' };
    }

    const {
        viewedAt,
        rating = null,
        isRewatch = false,
        updatePersonalRating = false,
        timeZone = 'UTC'
    } = body;

    if (!isValidDate(viewedAt)) {
        return { error: 'Fecha de visualizacion invalida.' };
    }

    if (typeof timeZone !== 'string' || timeZone.length > 100) {
        return { error: 'Zona horaria invalida.' };
    }

    let today;

    try {
        today = getToday(timeZone);
    } catch {
        return { error: 'Zona horaria invalida.' };
    }

    if (viewedAt > today) {
        return { error: 'No se permiten fechas futuras.' };
    }

    if (
        rating !== null &&
        (!Number.isInteger(rating) || rating < 1 || rating > 10)
    ) {
        return { error: 'La calificacion debe estar entre 1 y 10.' };
    }

    if (typeof isRewatch !== 'boolean') {
        return { error: 'isRewatch debe ser booleano.' };
    }

    if (typeof updatePersonalRating !== 'boolean') {
        return { error: 'updatePersonalRating debe ser booleano.' };
    }

    return {
        viewedAt,
        rating,
        isRewatch,
        updatePersonalRating: rating !== null && updatePersonalRating
    };
}

function getPagination(req) {
    const page = Number(req.query.page ?? 1);

    if (!Number.isSafeInteger(page) || page < 1 || page > 500) {
        return null;
    }

    return {
        page,
        limit: PAGE_SIZE + 1,
        offset: (page - 1) * PAGE_SIZE
    };
}

function paginatedResponse(viewings, page) {
    return {
        viewings: viewings.slice(0, PAGE_SIZE),
        pagination: {
            page,
            pageSize: PAGE_SIZE,
            hasMore: viewings.length > PAGE_SIZE && page < 500
        }
    };
}

function handleError(res, error) {
    console.error('Diary error:', error.message);

    return res.status(500).json({
        message: 'Ocurrio un error al procesar el Diario.'
    });
}

async function createViewing(req, res) {
    const userId = req.user.id;
    const tmdbId = Number(req.params.tmdbId);

    if (!isValidId(tmdbId)) {
        return res.status(400).json({
            message: 'ID de pelicula invalido.'
        });
    }

    const validation = validateViewing(req.body);

    if (validation.error) {
        return res.status(400).json({
            message: validation.error
        });
    }

    try {
        let movie;

        try {
            movie = await tmdbService.getMovieDetails(tmdbId);
        } catch (error) {
            if (error.message === 'TMDB API error: 404') {
                return res.status(404).json({
                    message: 'Pelicula no encontrada.'
                });
            }

            console.error('TMDB error:', error.message);

            return res.status(502).json({
                message: 'No pudimos obtener los datos de la pelicula.'
            });
        }

        if (!movie || Number(movie.id) !== tmdbId) {
            return res.status(502).json({
                message: 'No pudimos verificar la pelicula.'
            });
        }

        const viewing = await diaryRepository.createViewing(
            userId,
            movie,
            validation
        );

        recommendationCache.invalidate(userId);

        await metadataService.synchronizeMovieSafely(movie);

        recommendationCache.invalidate(userId);

        return res.status(201).json({
            message: 'Visualizacion registrada correctamente.',
            viewing
        });

    } catch (error) {
        return handleError(res, error);
    }
}

async function getViewingById(req, res) {
    const viewingId = Number(req.params.viewingId);

    if (!isValidId(viewingId)) {
        return res.status(400).json({
            message: 'ID de visualizacion invalido.'
        });
    }

    try {
        const viewing = await diaryRepository.getViewingById(viewingId);

        if (!viewing) {
            return res.status(404).json({
                message: 'Visualizacion no encontrada.'
            });
        }

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json({ viewing });

    } catch (error) {
        return handleError(res, error);
    }
}

async function getUserViewings(req, res) {
    const username = req.params.username;

    if (
        typeof username !== 'string' ||
        !/^[a-zA-Z0-9_]{3,30}$/.test(username)
    ) {
        return res.status(400).json({
            message: 'Nombre de usuario invalido.'
        });
    }

    const pagination = getPagination(req);

    if (!pagination) {
        return res.status(400).json({
            message: 'Pagina invalida.'
        });
    }

    try {
        const profile = await profileRepository.findProfileByUsername(
            username
        );

        if (!profile) {
            return res.status(404).json({
                message: 'Usuario no encontrado.'
            });
        }

        const viewings = await diaryRepository.getUserViewings(
            profile.id,
            pagination.limit,
            pagination.offset
        );

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json(
            paginatedResponse(viewings, pagination.page)
        );

    } catch (error) {
        return handleError(res, error);
    }
}

async function getMovieViewings(req, res) {
    const userId = req.user.id;
    const tmdbId = Number(req.params.tmdbId);

    if (!isValidId(tmdbId)) {
        return res.status(400).json({
            message: 'ID de pelicula invalido.'
        });
    }

    const pagination = getPagination(req);

    if (!pagination) {
        return res.status(400).json({
            message: 'Pagina invalida.'
        });
    }

    try {
        const viewings = await diaryRepository.getMovieViewings(
            userId,
            tmdbId,
            pagination.limit,
            pagination.offset
        );

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json(
            paginatedResponse(viewings, pagination.page)
        );

    } catch (error) {
        return handleError(res, error);
    }
}

async function updateViewing(req, res) {
    const userId = req.user.id;
    const viewingId = Number(req.params.viewingId);

    if (!isValidId(viewingId)) {
        return res.status(400).json({
            message: 'ID de visualizacion invalido.'
        });
    }

    const validation = validateViewing(req.body);

    if (validation.error) {
        return res.status(400).json({
            message: validation.error
        });
    }

    try {
        const existing = await diaryRepository.getViewingById(viewingId);

        if (!existing) {
            return res.status(404).json({
                message: 'Visualizacion no encontrada.'
            });
        }

        if (Number(existing.user_id) !== userId) {
            return res.status(403).json({
                message: 'No podes editar esta visualizacion.'
            });
        }

        const viewing = await diaryRepository.updateViewing(
            viewingId,
            userId,
            validation
        );

        if (!viewing) {
            return res.status(404).json({
                message: 'Visualizacion no encontrada.'
            });
        }

        if (validation.updatePersonalRating) {
            recommendationCache.invalidate(userId);
        }

        return res.status(200).json({
            message: 'Visualizacion actualizada correctamente.',
            viewing
        });

    } catch (error) {
        return handleError(res, error);
    }
}

async function deleteViewing(req, res) {
    const userId = req.user.id;
    const viewingId = Number(req.params.viewingId);

    if (!isValidId(viewingId)) {
        return res.status(400).json({
            message: 'ID de visualizacion invalido.'
        });
    }

    try {
        const viewing = await diaryRepository.getViewingById(viewingId);

        if (!viewing) {
            return res.status(404).json({
                message: 'Visualizacion no encontrada.'
            });
        }

        if (Number(viewing.user_id) !== userId) {
            return res.status(403).json({
                message: 'No podes eliminar esta visualizacion.'
            });
        }

        const deleted = await diaryRepository.deleteViewing(
            viewingId,
            userId
        );

        if (!deleted) {
            return res.status(404).json({
                message: 'Visualizacion no encontrada.'
            });
        }

        return res.status(200).json({
            message: 'Visualizacion eliminada correctamente.'
        });

    } catch (error) {
        return handleError(res, error);
    }
}

module.exports = {
    createViewing,
    getViewingById,
    getUserViewings,
    getMovieViewings,
    updateViewing,
    deleteViewing
};
