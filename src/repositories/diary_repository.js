
const { pool } = require('../config/database');
const activityRepository = require('./activity_repository');


// ========================================
// BASE SELECT
// ========================================

const VIEWING_SELECT = `
    SELECT
        v.id,
        v.user_id,
        v.movie_id,
        DATE_FORMAT(v.viewed_at, '%Y-%m-%d') AS viewed_at,
        v.rating,
        v.is_rewatch,
        v.created_at,
        v.updated_at,

        u.username,
        u.display_name,
        u.avatar_url,

        m.tmdb_id,
        m.title AS movie_title,
        m.original_title,
        m.poster_path,
        m.release_year

    FROM movie_viewings v

    INNER JOIN users u
        ON u.id = v.user_id

    INNER JOIN movies m
        ON m.id = v.movie_id
`;


// ========================================
// UPDATE LIBRARY
// ========================================

async function markMovieAsWatched(
    connection,
    userId,
    movieId,
    personalRating = null
) {

    await connection.execute(
        `INSERT INTO user_movies (
            user_id,
            movie_id,
            status,
            personal_rating,
            watched_at
        )
        VALUES (?, ?, 'watched', ?, NOW())

        ON DUPLICATE KEY UPDATE

            status = 'watched',

            watched_at = COALESCE(
                watched_at,
                NOW()
            ),

            personal_rating = COALESCE(
                ?,
                personal_rating
            )`,
        [
            userId,
            movieId,
            personalRating,
            personalRating
        ]
    );
}


// ========================================
// CREATE VIEWING
// ========================================

async function createViewing(
    userId,
    movie,
    {
        viewedAt,
        rating = null,
        isRewatch = false,
        updatePersonalRating = false
    }
) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // Insert or retrieve the movie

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
                movie.originalTitle || null,
                movie.poster || null,
                movie.year || null
            ]
        );

        const movieId = movieResult.insertId;

        // Create diary entry

        const [viewingResult] = await connection.execute(
            `INSERT INTO movie_viewings (
                user_id,
                movie_id,
                viewed_at,
                rating,
                is_rewatch
            )
            VALUES (?, ?, ?, ?, ?)`,
            [
                userId,
                movieId,
                viewedAt,
                rating,
                isRewatch ? 1 : 0
            ]
        );

        const viewingId = viewingResult.insertId;

        // Update library

        await markMovieAsWatched(
            connection,
            userId,
            movieId,
            updatePersonalRating ? rating : null
        );

        // Register community activity

        await activityRepository.createActivity(
            {
                userId,
                activityType: 'movie_viewed',
                movieId,
                viewingId
            },
            connection
        );

        // Retrieve created viewing

        const [rows] = await connection.execute(
            `${VIEWING_SELECT}
             WHERE v.id = ?`,
            [viewingId]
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
// GET VIEWING BY ID
// ========================================

async function getViewingById(viewingId) {

    const [rows] = await pool.execute(
        `${VIEWING_SELECT}
         WHERE v.id = ?`,
        [viewingId]
    );

    return rows[0] || null;
}


// ========================================
// GET USER DIARY
// ========================================

async function getUserViewings(
    userId,
    limit = 20,
    offset = 0
) {

    const [rows] = await pool.execute(
        `${VIEWING_SELECT}

         WHERE v.user_id = ?

         ORDER BY
            v.viewed_at DESC,
            v.id DESC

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
// GET USER MOVIE HISTORY
// ========================================

async function getMovieViewings(
    userId,
    tmdbId,
    limit = 20,
    offset = 0
) {

    const [rows] = await pool.execute(
        `${VIEWING_SELECT}

         WHERE v.user_id = ?
         AND m.tmdb_id = ?

         ORDER BY
            v.viewed_at DESC,
            v.id DESC

         LIMIT ? OFFSET ?`,
        [
            userId,
            tmdbId,
            limit,
            offset
        ]
    );

    return rows;
}


// ========================================
// UPDATE VIEWING
// ========================================

async function updateViewing(
    viewingId,
    userId,
    {
        viewedAt,
        rating = null,
        isRewatch = false,
        updatePersonalRating = false
    }
) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [existingRows] = await connection.execute(
            `SELECT id, movie_id
             FROM movie_viewings

             WHERE id = ?
             AND user_id = ?

             FOR UPDATE`,
            [
                viewingId,
                userId
            ]
        );

        const existing = existingRows[0];

        if (!existing) {

            await connection.rollback();

            return null;
        }

        await connection.execute(
            `UPDATE movie_viewings

             SET
                viewed_at = ?,
                rating = ?,
                is_rewatch = ?

             WHERE id = ?
             AND user_id = ?`,
            [
                viewedAt,
                rating,
                isRewatch ? 1 : 0,
                viewingId,
                userId
            ]
        );

        if (updatePersonalRating && rating !== null) {

            await markMovieAsWatched(
                connection,
                userId,
                existing.movie_id,
                rating
            );
        }

        const [rows] = await connection.execute(
            `${VIEWING_SELECT}

             WHERE v.id = ?
             AND v.user_id = ?`,
            [
                viewingId,
                userId
            ]
        );

        await connection.commit();

        return rows[0] || null;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}


// ========================================
// DELETE VIEWING
// ========================================

async function deleteViewing(
    viewingId,
    userId
) {

    const [result] = await pool.execute(
        `DELETE FROM movie_viewings

         WHERE id = ?
         AND user_id = ?`,
        [
            viewingId,
            userId
        ]
    );

    return result.affectedRows > 0;
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    createViewing,
    getViewingById,
    getUserViewings,
    getMovieViewings,
    updateViewing,
    deleteViewing
};
