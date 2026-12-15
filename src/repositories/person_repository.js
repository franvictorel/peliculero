const { pool } = require('../config/database');

async function getUserMovieStatuses(userId, movieIds) {

    if (!movieIds.length) {
        return [];
    }

    const placeholders = movieIds
        .map(() => '?')
        .join(', ');

    const [rows] = await pool.execute(
        `SELECT
            m.tmdb_id,
            um.status,
            um.personal_rating

         FROM user_movies um

         INNER JOIN movies m
            ON m.id = um.movie_id

         WHERE um.user_id = ?
            AND m.tmdb_id IN (${placeholders})`,

        [userId, ...movieIds]
    );

    return rows;
}

module.exports = {
    getUserMovieStatuses
};
