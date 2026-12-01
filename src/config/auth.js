
const COOKIE_NAME = 'peliculero_session';

const COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
};

module.exports = {
    COOKIE_NAME,
    COOKIE_OPTIONS
};
