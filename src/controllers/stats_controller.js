const statsService = require('../services/stats_service');

async function getMyStats(req, res) {

    res.set('Cache-Control', 'private, no-store');

    const period = req.query.period ?? 'all';
    const timeZone = req.query.timeZone ?? 'UTC';

    if (
        typeof period !== 'string' ||
        !['all', 'year', 'month'].includes(period)
    ) {
        return res.status(400).json({
            error: 'Periodo no valido.'
        });
    }

    if (
        typeof timeZone !== 'string' ||
        timeZone.length === 0 ||
        timeZone.length > 100
    ) {
        return res.status(400).json({
            error: 'Zona horaria no valida.'
        });
    }

    try {
        new Intl.DateTimeFormat('en-US', {
            timeZone
        });
    } catch {
        return res.status(400).json({
            error: 'Zona horaria no valida.'
        });
    }

    try {

        const stats = await statsService.getPersonalStats(
            req.user.id,
            {
                period,
                timeZone
            }
        );

        return res.status(200).json(stats);

    } catch (error) {

        console.error('Personal statistics error:', error);

        return res.status(500).json({
            error: 'No se pudieron obtener las estadisticas.'
        });
    }
}

module.exports = {
    getMyStats
};
