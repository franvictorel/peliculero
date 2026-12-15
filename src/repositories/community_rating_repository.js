const { pool } = require('../config/database');

async function getRatingDistribution(tmdbId) {

    const [rows] = await pool.execute(
        `SELECT
            um.personal_rating AS rating,
            COUNT(*) AS votes

         FROM movies m

         INNER JOIN user_movies um
            ON um.movie_id = m.id

         WHERE m.tmdb_id = ?
            AND um.status = 'watched'
            AND um.personal_rating BETWEEN 1 AND 10

         GROUP BY um.personal_rating

         ORDER BY um.personal_rating ASC`,

        [tmdbId]
    );

    return rows;
}

module.exports = {
    getRatingDistribution
};
