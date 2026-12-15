const { pool } = require('../config/database');


// ========================================
// HISTORICAL LIBRARY SUMMARY
// ========================================

async function getLibrarySummary(userId) {

    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS unique_movies,
            COUNT(personal_rating) AS rated_movies,
            AVG(personal_rating) AS average_rating

         FROM user_movies

         WHERE user_id = ?
           AND status = 'watched'`,
        [userId]
    );

    return rows[0];
}


// ========================================
// DIARY PERIOD FILTER
// ========================================

function buildDiaryFilter(userId, period = {}) {

    const conditions = ['v.user_id = ?'];
    const params = [userId];

    if (period.from) {
        conditions.push('v.viewed_at >= ?');
        params.push(period.from);
    }

    if (period.to) {
        conditions.push('v.viewed_at < ?');
        params.push(period.to);
    }

    return {
        where: conditions.join(' AND '),
        params
    };
}


// ========================================
// DIARY SUMMARY
// ========================================

async function getDiarySummary(userId, period = {}) {

    const { where, params } =
        buildDiaryFilter(userId, period);

    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS total_viewings,

            COUNT(DISTINCT v.movie_id)
                AS unique_movies,

            COUNT(DISTINCT v.viewed_at)
                AS cinema_days,

            COALESCE(SUM(v.is_rewatch), 0)
                AS rewatches,

            COUNT(v.rating)
                AS rated_viewings,

            AVG(v.rating)
                AS average_rating,

            COALESCE(SUM(m.runtime_minutes), 0)
                AS total_minutes,

            COUNT(m.runtime_minutes)
                AS viewings_with_runtime,

            AVG(m.runtime_minutes)
                AS average_runtime

         FROM movie_viewings v

         INNER JOIN movies m
            ON m.id = v.movie_id

         WHERE ${where}`,
        params
    );

    return rows[0];
}


// ========================================
// RATING DISTRIBUTION
// ========================================

async function getRatingDistribution(userId, period = {}) {

    const { where, params } =
        buildDiaryFilter(userId, period);

    const [rows] = await pool.execute(
        `SELECT
            v.rating AS rating,
            COUNT(*) AS total

         FROM movie_viewings v

         WHERE ${where}
           AND v.rating BETWEEN 1 AND 10

         GROUP BY v.rating

         ORDER BY v.rating ASC`,
        params
    );

    return rows;
}


// ========================================
// MONTHLY ACTIVITY
// ========================================

async function getMonthlyActivity(userId, period = {}) {

    const { where, params } =
        buildDiaryFilter(userId, period);

    const [rows] = await pool.execute(
        `SELECT
            DATE_FORMAT(v.viewed_at, '%Y-%m')
                AS month,

            COUNT(*) AS total_viewings,

            COUNT(DISTINCT v.movie_id)
                AS unique_movies,

            COALESCE(SUM(m.runtime_minutes), 0)
                AS total_minutes,

            COUNT(m.runtime_minutes)
                AS viewings_with_runtime

         FROM movie_viewings v

         INNER JOIN movies m
            ON m.id = v.movie_id

         WHERE ${where}

         GROUP BY DATE_FORMAT(v.viewed_at, '%Y-%m')

         ORDER BY month ASC`,
        params
    );

    return rows;
}


// ========================================
// TOP GENRES
// ========================================

async function getTopGenres(userId, period = {}) {

    const { where, params } =
        buildDiaryFilter(userId, period);

    const [rows] = await pool.execute(
        `SELECT
            g.id,
            g.name,

            COUNT(DISTINCT v.movie_id)
                AS unique_movies,

            COUNT(*) AS total_viewings

         FROM movie_viewings v

         INNER JOIN movie_genres mg
            ON mg.movie_id = v.movie_id

         INNER JOIN genres g
            ON g.id = mg.genre_id

         WHERE ${where}

         GROUP BY g.id, g.name

         ORDER BY unique_movies DESC,
                  total_viewings DESC,
                  g.id ASC

         LIMIT 10`,
        params
    );

    return rows;
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    getLibrarySummary,
    getDiarySummary,
    getRatingDistribution,
    getMonthlyActivity,
    getTopGenres
};
