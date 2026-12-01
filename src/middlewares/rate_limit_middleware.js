
const { rateLimit } = require('express-rate-limit');

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,

    message: {
        message: 'Demasiados intentos de inicio de sesión. Intentá nuevamente en 15 minutos.'
    }
});

const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,

    message: {
        message: 'Demasiados intentos de registro. Intentá nuevamente más tarde.'
    }
});

module.exports = {
    loginLimiter,
    registerLimiter
};
