const { pool } = require('../config/database');
const activityRepository = require('./activity_repository');


// ========================================
// REVIEW SELECT
// ========================================

const REVIEW_SELECT = `
    SELECT
        r.id,
        r.user_id,
        r.movie_id,
        r.content,
        r.contains_spoilers,
        r.created_at,
        r.updated_at,

        u.username,
        u.display_name,
        u.avatar_url,

        m.tmdb_id,
        m.title AS movie_title,
        m.poster_path,
        m.release_year,

        um.personal_rating,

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

    FROM reviews r

    INNER JOIN users u
        ON r.user_id = u.id

    INNER JOIN movies m
        ON r.movie_id = m.id

    LEFT JOIN user_movies um
        ON um.user_id = r.user_id
        AND um.movie_id = r.movie_id
`;


// ========================================
// CREATE REVIEW
// ========================================

async function createReview(
    userId,
    movie,
    content,
    containsSpoilers = false
) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [movieResult] = await connection.execute(
            `INSERT INTO movies (
                tmdb_id,
                title,
                original_title,
                poster_path,
                release_year
            )
            VALUES (?, ?, ?, ?, ?)

            ON DUPLICATE KEY UPDATE
                id = LAST_INSERT_ID(id)`,

            [
                movie.id,
                movie.title,
                movie.originalTitle ?? null,
                movie.poster ?? null,
                movie.year ?? null
            ]
        );

        const movieId = movieResult.insertId;

        const [reviewResult] = await connection.execute(
            `INSERT INTO reviews (
                user_id,
                movie_id,
                content,
                contains_spoilers
            )
            VALUES (?, ?, ?, ?)`,

            [
                userId,
                movieId,
                content,
                containsSpoilers ? 1 : 0
            ]
        );

        // Mark the movie as watched
        // without removing an existing rating

        await connection.execute(
            `INSERT INTO user_movies (
                user_id,
                movie_id,
                status,
                watched_at
            )
            VALUES (?, ?, 'watched', NOW())

            ON DUPLICATE KEY UPDATE
                status = 'watched',
                watched_at = COALESCE(
                    watched_at,
                    NOW()
                )`,

            [userId, movieId]
        );

        const [rows] = await connection.execute(
            `${REVIEW_SELECT}
             WHERE r.id = ?`,

            [userId, reviewResult.insertId]
        );

        await activityRepository.createActivity(
            {
                userId,
                activityType: 'review_created',
                movieId,
                reviewId: reviewResult.insertId
            },
            connection
        );

        await connection.commit();

        return rows[0];

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}


// ========================================
// GET REVIEW BY ID
// ========================================

async function getReviewById(
    reviewId,
    viewerId = null
) {

    const [rows] = await pool.execute(
        `${REVIEW_SELECT}
         WHERE r.id = ?`,

        [viewerId, reviewId]
    );

    return rows[0] || null;
}


// ========================================
// GET USER MOVIE REVIEW
// ========================================

async function getUserMovieReview(
    userId,
    tmdbId,
    viewerId = null
) {

    const [rows] = await pool.execute(
        `${REVIEW_SELECT}

         WHERE r.user_id = ?
         AND m.tmdb_id = ?`,

        [viewerId, userId, tmdbId]
    );

    return rows[0] || null;
}


// ========================================
// GET MOVIE REVIEWS
// ========================================

async function getMovieReviews(
    tmdbId,
    viewerId = null,
    limit = 20,
    offset = 0
) {

    const [rows] = await pool.execute(
        `${REVIEW_SELECT}

         WHERE m.tmdb_id = ?

         ORDER BY
            r.created_at DESC,
            r.id DESC

         LIMIT ? OFFSET ?`,

        [viewerId, tmdbId, limit, offset]
    );

    return rows;
}


// ========================================
// GET USER REVIEWS
// ========================================

async function getUserReviews(
    userId,
    viewerId = null,
    limit = 20,
    offset = 0
) {

    const [rows] = await pool.execute(
        `${REVIEW_SELECT}

         WHERE r.user_id = ?

         ORDER BY
            r.created_at DESC,
            r.id DESC

         LIMIT ? OFFSET ?`,

        [viewerId, userId, limit, offset]
    );

    return rows;
}


// ========================================
// UPDATE REVIEW
// ========================================

async function updateReview(
    reviewId,
    userId,
    content,
    containsSpoilers
) {

    await pool.execute(
        `UPDATE reviews

         SET
            content = ?,
            contains_spoilers = ?

         WHERE id = ?
         AND user_id = ?`,

        [
            content,
            containsSpoilers ? 1 : 0,
            reviewId,
            userId
        ]
    );

    const [rows] = await pool.execute(
        `${REVIEW_SELECT}

         WHERE r.id = ?
         AND r.user_id = ?`,

        [userId, reviewId, userId]
    );

    return rows[0] || null;
}


// ========================================
// DELETE REVIEW
// ========================================

async function deleteReview(
    reviewId,
    userId
) {

    const [result] = await pool.execute(
        `DELETE FROM reviews

         WHERE id = ?
         AND user_id = ?`,

        [reviewId, userId]
    );

    return result.affectedRows > 0;
}


// ========================================
// LIKE REVIEW
// ========================================

async function likeReview(
    reviewId,
    userId
) {

    try {

        await pool.execute(
            `INSERT INTO review_likes (
                review_id,
                user_id
            )
            VALUES (?, ?)`,

            [reviewId, userId]
        );

        return true;

    } catch (error) {

        if (error.code === 'ER_DUP_ENTRY') {
            return false;
        }

        throw error;
    }
}


// ========================================
// UNLIKE REVIEW
// ========================================

async function unlikeReview(
    reviewId,
    userId
) {

    const [result] = await pool.execute(
        `DELETE FROM review_likes

         WHERE review_id = ?
         AND user_id = ?`,

        [reviewId, userId]
    );

    return result.affectedRows > 0;
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    createReview,
    getReviewById,
    getUserMovieReview,
    getMovieReviews,
    getUserReviews,
    updateReview,
    deleteReview,
    likeReview,
    unlikeReview
};
