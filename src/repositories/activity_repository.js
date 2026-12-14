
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
        rating = null,
        reviewId = null,
        viewingId = null
    },
    connection = pool
) {

    const [result] = await connection.execute(
        `INSERT INTO user_activity (
            user_id,
            activity_type,
            movie_id,
            target_user_id,
            rating,
            review_id,
            viewing_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
            userId,
            activityType,
            movieId,
            targetUserId,
            rating,
            reviewId,
            viewingId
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
            target.avatar_url AS target_avatar_url,

            r.id AS review_id,
            r.content AS review_content,
            r.contains_spoilers,
            r.updated_at AS review_updated_at,

            um.personal_rating,

            v.id AS viewing_id,

            DATE_FORMAT(
                v.viewed_at,
                '%Y-%m-%d'
            ) AS viewed_at,

            v.rating AS viewing_rating,
            v.is_rewatch,
            v.updated_at AS viewing_updated_at,

            (
                SELECT COUNT(*)
                FROM review_likes rl
                WHERE rl.review_id = r.id
            ) AS likes_count,

            EXISTS (
                SELECT 1
                FROM review_likes rl
                WHERE rl.review_id = r.id
                AND rl.user_id = ?
            ) AS liked_by_me

        FROM user_activity ua

        INNER JOIN user_follows uf
            ON uf.following_id = ua.user_id

        INNER JOIN users u
            ON u.id = ua.user_id

        LEFT JOIN movies m
            ON m.id = ua.movie_id

        LEFT JOIN users target
            ON target.id = ua.target_user_id

        LEFT JOIN reviews r
            ON r.id = ua.review_id

        LEFT JOIN movie_viewings v
            ON v.id = ua.viewing_id

        LEFT JOIN user_movies um
            ON um.user_id = r.user_id
            AND um.movie_id = r.movie_id

        WHERE uf.follower_id = ?

        ORDER BY
            ua.created_at DESC,
            ua.id DESC

        LIMIT ? OFFSET ?`,
        [
            userId,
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
