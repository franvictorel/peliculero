const { pool } = require('../config/database');


// ========================================
// GET USER TASTE MOVIES
// ========================================

async function getTasteMovies(userId) {

    const [rows] = await pool.execute(
        `SELECT
            m.id,
            m.tmdb_id,
            m.title,
            m.release_year,
            m.metadata_updated_at,
            um.status,
            um.personal_rating,

            CASE
                WHEN uf.movie_id IS NOT NULL
                THEN 1
                ELSE 0
            END AS is_favorite

         FROM movies m

         LEFT JOIN user_movies um
            ON m.id = um.movie_id
            AND um.user_id = ?

         LEFT JOIN user_favorites uf
            ON m.id = uf.movie_id
            AND uf.user_id = ?

         WHERE
            um.status = 'watched'
            OR uf.movie_id IS NOT NULL`,

        [userId, userId]
    );

    return rows;
}


// ========================================
// GET MOVIE GENRES
// ========================================

async function getMovieGenres(movieIds) {

    if (!movieIds.length) {
        return [];
    }

    const placeholders = movieIds
        .map(() => '?')
        .join(', ');

    const [rows] = await pool.execute(
        `SELECT
            mg.movie_id,
            g.id AS genre_id,
            g.name AS genre_name

         FROM movie_genres mg

         INNER JOIN genres g
            ON mg.genre_id = g.id

         WHERE mg.movie_id IN (${placeholders})`,

        movieIds
    );

    return rows;
}


// ========================================
// GET MOVIE CREDITS
// ========================================

async function getMovieCredits(movieIds) {

    if (!movieIds.length) {
        return [];
    }

    const placeholders = movieIds
        .map(() => '?')
        .join(', ');

    const [rows] = await pool.execute(
        `SELECT
            mc.movie_id,
            p.id AS person_id,
            p.name AS person_name,
            mc.role,
            mc.credit_order

         FROM movie_credits mc

         INNER JOIN people p
            ON mc.person_id = p.id

         WHERE mc.movie_id IN (${placeholders})`,

        movieIds
    );

    return rows;
}


// ========================================
// GET KNOWN MOVIE IDS
// ========================================

async function getKnownMovieIds(userId) {

    const [rows] = await pool.execute(
        `SELECT m.tmdb_id

         FROM user_movies um

         INNER JOIN movies m
            ON um.movie_id = m.id

         WHERE um.user_id = ?

         UNION

         SELECT m.tmdb_id

         FROM user_favorites uf

         INNER JOIN movies m
            ON uf.movie_id = m.id

         WHERE uf.user_id = ?`,

        [userId, userId]
    );

    return rows.map(row => row.tmdb_id);
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    getTasteMovies,
    getMovieGenres,
    getMovieCredits,
    getKnownMovieIds
};