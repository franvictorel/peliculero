const activityRepository = require('../repositories/activity_repository');

const PAGE_SIZE = 20;
const MAX_PAGE = 500;


// ========================================
// GET PERSONALIZED FEED
// ========================================

async function getFeed(req, res) {

    const userId = req.user.id;

    const page = Number(req.query.page ?? 1);

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > MAX_PAGE
    ) {
        return res.status(400).json({
            message: 'Número de página inválido.'
        });
    }

    const offset = (page - 1) * PAGE_SIZE;

    try {

        const rows = await activityRepository.getFeed(
            userId,
            PAGE_SIZE + 1,
            offset
        );

        const hasMore = rows.length > PAGE_SIZE;

        const activities = rows.slice(0, PAGE_SIZE);

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json({
            activities,
            pagination: {
                page,
                pageSize: PAGE_SIZE,
                hasMore: hasMore && page < MAX_PAGE
            }
        });

    } catch (error) {

        console.error('Error al obtener el feed:', error);

        return res.status(500).json({
            message: 'No se pudo obtener la actividad.'
        });
    }
}


module.exports = {
    getFeed
};
