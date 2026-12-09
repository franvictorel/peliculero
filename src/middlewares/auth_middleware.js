
const jwt = require('jsonwebtoken');
const { COOKIE_NAME } = require('../config/auth');

function authenticateToken(req, res, next) {
    const token = req.cookies?.[COOKIE_NAME];

    if (!token) {
        return res.status(401).json({
            message: 'Debés iniciar sesión.'
        });
    }

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256']
            }
        );

        if (
            !decoded ||
            !Number.isSafeInteger(decoded.id) ||
            decoded.id <= 0
        ) {
            return res.status(401).json({
                message: 'Token inválido.'
            });
        }

        req.user = {
            id: decoded.id
        };

        return next();

    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                message: 'Tu sesión expiró. Volvé a iniciar sesión.'
            });
        }

        return res.status(401).json({
            message: 'Token inválido.'
        });
    }
}

// ========================================
// OPTIONAL AUTHENTICATION
// ========================================

function optionalAuthentication(req, res, next) {

    const token = req.cookies?.[COOKIE_NAME];

    if (token) {

        try {

            const decoded = jwt.verify(
                token,
                process.env.JWT_SECRET,
                {
                    algorithms: ['HS256']
                }
            );

            if (
                decoded &&
                Number.isSafeInteger(decoded.id) &&
                decoded.id > 0
            ) {
                req.user = {
                    id: decoded.id
                };
            }

        } catch (error) {
            // Continue as a guest
        }
    }

    return next();
}

module.exports = {
    authenticateToken,
    optionalAuthentication
};
