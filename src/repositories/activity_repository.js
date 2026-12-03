const { pool } = require('../config/database');


// ========================================
// REGISTER ACTIVITY
// ========================================

async function createActivity(
    {
        userId,
        activityType,
        movieId = null,
        targetUserId = null,
        rating = null
    },
    connection = pool
) {

    const [result] = await connection.execute(
        `INSERT INTO user_activity (
            user_id,
            activity_type,
            movie_id,
            target_user_id,
            rating
        )
        VALUES (?, ?, ?, ?, ?)`,
        [
            userId,
            activityType,
            movieId,
            targetUserId,
            rating
        ]
    );

    return result.insertId;
}


// ========================================
// PERSONALIZED ACTIVITY FEED
// ========================================

async function getFeed(
    userId,
    limit = 20,
    offset = 0
) {

    const [rows] = await pool.execute(
        `SELECT
            ua.id,
            ua.activity_type,
            ua.rating,
            ua.created_at,

            u.id AS user_id,
            u.username,
            u.display_name,
            u.avatar_url,

            m.tmdb_id,
            m.title AS movie_title,
            m.original_title,
            m.poster_path,
            m.release_year,

            target.id AS target_user_id,
            target.username AS target_username,
            target.display_name AS target_display_name,
            target.avatar_url AS target_avatar_url

        FROM user_activity ua

        INNER JOIN user_follows uf
            ON uf.following_id = ua.user_id

        INNER JOIN users u
            ON u.id = ua.user_id

        LEFT JOIN movies m
            ON m.id = ua.movie_id

        LEFT JOIN users target
            ON target.id = ua.target_user_id

        WHERE uf.follower_id = ?

        ORDER BY
            ua.created_at DESC,
            ua.id DESC

        LIMIT ? OFFSET ?`,
        [
            userId,
            limit,
            offset
        ]
    );

    return rows;
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    createActivity,
    getFeed
};