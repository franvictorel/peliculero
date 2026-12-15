const { pool } = require('../config/database');

async function requirePremium(req, res, next) {

    res.set('Cache-Control', 'private, no-store');

    if (!req.user?.id) {
        return res.status(401).json({
            error: 'Debes iniciar sesion.'
        });
    }

    try {

        const [rows] = await pool.execute(
            `SELECT id
             FROM users
             WHERE id = ?
               AND premium_until > UTC_TIMESTAMP()`,
            [req.user.id]
        );

        if (rows.length === 0) {
            return res.status(403).json({
                error: 'Esta funcionalidad requiere Peliculero+.',
                code: 'PREMIUM_REQUIRED'
            });
        }

        return next();

    } catch (error) {

        console.error('Premium authorization error:', error);

        return res.status(500).json({
            error: 'No se pudo verificar la suscripcion.'
        });
    }
}

module.exports = {
    requirePremium
};
