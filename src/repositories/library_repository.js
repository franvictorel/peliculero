const { pool } = require('../config/database');
const { createActivity } = require('./activity_repository');

async function saveUserMovie(userId, movie, status, rating = null) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        if (rating !== null) status = 'watched';
        const [movieResult] = await connection.execute(
            `INSERT INTO movies (tmdb_id, title, original_title, poster_path, release_year)
             VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
            [movie.id, movie.title, movie.originalTitle || null, movie.poster || null, movie.year || null]
        );
        const movieId = movieResult.insertId;
        // The movie upsert locks the movie row; read the previous association before updating.
        const [previousRows] = await connection.execute(
            `SELECT status, personal_rating FROM user_movies
             WHERE user_id = ? AND movie_id = ? FOR UPDATE`, [userId, movieId]
        );
        const previous = previousRows[0];
        await connection.execute(
            `INSERT INTO user_movies (user_id, movie_id, status, personal_rating, watched_at)
             VALUES (?, ?, ?, ?, CASE WHEN ? = 'watched' THEN NOW() ELSE NULL END)
             ON DUPLICATE KEY UPDATE
                watched_at = CASE WHEN ? = 'watched' THEN COALESCE(watched_at, NOW()) ELSE NULL END,
                personal_rating = CASE WHEN ? = 'watchlist' THEN NULL ELSE COALESCE(?, personal_rating) END,
                status = ?`,
            [userId, movieId, status, rating, status, status, status, rating, status]
        );
        const [rows] = await connection.execute(
            `SELECT * FROM user_movies WHERE user_id = ? AND movie_id = ?`, [userId, movieId]
        );
        const saved = rows[0];
        let activityType = null;
        if (rating !== null && (previous?.personal_rating == null || Number(previous.personal_rating) !== Number(saved.personal_rating))) {
            activityType = 'movie_rated';
        } else if (previous?.status !== saved.status) {
            activityType = saved.status === 'watched' ? 'movie_watched' : 'watchlist_added';
        }
        if (activityType) {
            await createActivity({ userId, activityType, movieId,
                rating: activityType === 'movie_rated' ? saved.personal_rating : null }, connection);
        }
        await connection.commit();
        return saved;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function getUserMovies(userId, status = null) {
    let sql = `SELECT m.id, m.tmdb_id, m.title, m.original_title, m.poster_path, m.release_year,
        um.status, um.personal_rating, um.created_at, um.watched_at, um.updated_at
        FROM user_movies um INNER JOIN movies m ON um.movie_id = m.id WHERE um.user_id = ?`;
    const params = [userId];
    if (status) { sql += ' AND um.status = ?'; params.push(status); }
    sql += ' ORDER BY um.updated_at DESC';
    const [rows] = await pool.execute(sql, params);
    return rows;
}

async function getUserMovie(userId, tmdbId) {
    const [rows] = await pool.execute(`SELECT m.tmdb_id, um.status, um.personal_rating, um.watched_at
        FROM user_movies um INNER JOIN movies m ON um.movie_id = m.id
        WHERE um.user_id = ? AND m.tmdb_id = ?`, [userId, tmdbId]);
    return rows[0] || null;
}

async function removeRating(userId, tmdbId) {
    const [result] = await pool.execute(`UPDATE user_movies um INNER JOIN movies m ON um.movie_id = m.id
        SET um.personal_rating = NULL WHERE um.user_id = ? AND m.tmdb_id = ? AND um.status = 'watched'`, [userId, tmdbId]);
    return result.affectedRows > 0;
}

async function removeUserMovie(userId, tmdbId) {
    const [result] = await pool.execute(`DELETE um FROM user_movies um INNER JOIN movies m ON um.movie_id = m.id
        WHERE um.user_id = ? AND m.tmdb_id = ?`, [userId, tmdbId]);
    return result.affectedRows > 0;
}

module.exports = { saveUserMovie, getUserMovies, getUserMovie, removeRating, removeUserMovie };
