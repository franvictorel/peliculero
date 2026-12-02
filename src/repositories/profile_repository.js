const { pool } = require('../config/database');


// ========================================
// FIND PUBLIC PROFILE
// ========================================

async function findProfileByUsername(username) {

    const [rows] = await pool.execute(
        `SELECT
            id,
            username,
            display_name,
            bio,
            avatar_url,
            created_at
         FROM users
         WHERE username = ?`,
        [username]
    );

    return rows[0] || null;
}


// ========================================
// UPDATE PROFILE
// ========================================

async function updateProfile(userId, profile) {

    const { displayName, bio } = profile;

    await pool.execute(
        `UPDATE users
         SET display_name = ?,
             bio = ?
         WHERE id = ?`,
        [displayName, bio, userId]
    );

    const [rows] = await pool.execute(
        `SELECT
            id,
            username,
            display_name,
            bio,
            avatar_url,
            created_at
         FROM users
         WHERE id = ?`,
        [userId]
    );

    return rows[0] || null;
}


// ========================================
// PROFILE STATISTICS
// ========================================

async function getProfileStats(userId) {

    const [rows] = await pool.execute(
        `SELECT

            COUNT(
                CASE
                    WHEN status = 'watched'
                    THEN 1
                END
            ) AS watched_count,

            COUNT(
                CASE
                    WHEN status = 'watchlist'
                    THEN 1
                END
            ) AS watchlist_count,

            COUNT(personal_rating) AS rated_count,

            ROUND(
                AVG(personal_rating),
                1
            ) AS average_rating

         FROM user_movies

         WHERE user_id = ?`,
        [userId]
    );

    return rows[0];
}


// ========================================
// FAVORITE MOVIES
// ========================================

async function getFavoriteMovies(userId) {

    const [rows] = await pool.execute(
        `SELECT
            m.tmdb_id,
            m.title,
            m.original_title,
            m.poster_path,
            m.release_year,
            uf.position

         FROM user_favorites uf

         INNER JOIN movies m
            ON uf.movie_id = m.id

         WHERE uf.user_id = ?

         ORDER BY uf.position ASC`,
        [userId]
    );

    return rows;
}


// ========================================
// RECENT WATCHED MOVIES
// ========================================

async function getRecentActivity(userId) {

    const [rows] = await pool.execute(
        `SELECT
            m.tmdb_id,
            m.title,
            m.original_title,
            m.poster_path,
            m.release_year,
            um.personal_rating,
            um.watched_at,
            um.updated_at

         FROM user_movies um

         INNER JOIN movies m
            ON um.movie_id = m.id

         WHERE um.user_id = ?
           AND um.status = 'watched'

         ORDER BY
            COALESCE(
                um.watched_at,
                um.created_at
            ) DESC,
            m.id DESC

         LIMIT 10`,
        [userId]
    );

    return rows;
}


// ========================================
// REPLACE FAVORITE MOVIES
// ========================================

async function replaceFavorites(userId, movies) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // Serialize favorite updates for this user

        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
             FOR UPDATE`,
            [userId]
        );

        if (!users.length) {
            throw new Error('El usuario no existe.');
        }

        // Remove previous favorite selection

        await connection.execute(
            `DELETE FROM user_favorites
             WHERE user_id = ?`,
            [userId]
        );

        // Insert the new selection

        for (let index = 0; index < movies.length; index++) {

            const movie = movies[index];

            const position = index + 1;

            // Save movie if it does not exist

            const [result] = await connection.execute(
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

            const movieId = result.insertId;

            // Associate movie with the user

            await connection.execute(
                `INSERT INTO user_favorites (
                    user_id,
                    movie_id,
                    position
                )
                VALUES (?, ?, ?)`,
                [userId, movieId, position]
            );
        }

        // Read the saved selection

        const [favorites] = await connection.execute(
            `SELECT
                m.tmdb_id,
                m.title,
                m.original_title,
                m.poster_path,
                m.release_year,
                uf.position

             FROM user_favorites uf

             INNER JOIN movies m
                ON uf.movie_id = m.id

             WHERE uf.user_id = ?

             ORDER BY uf.position ASC`,
            [userId]
        );

        await connection.commit();

        return favorites;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}


module.exports = {
    findProfileByUsername,
    updateProfile,
    getProfileStats,
    getFavoriteMovies,
    getRecentActivity,
    replaceFavorites
};