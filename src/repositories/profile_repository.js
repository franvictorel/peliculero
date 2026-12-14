const { pool } = require('../config/database');
const { createActivity } = require('./activity_repository');

async function findProfileByUsername(username) {
    const [rows] = await pool.execute(`SELECT id, username, display_name, bio, avatar_url, created_at FROM users WHERE username = ?`, [username]);
    return rows[0] || null;
}

async function updateProfile(userId, profile) {
    const { displayName, bio } = profile;
    await pool.execute(`UPDATE users SET display_name = ?, bio = ? WHERE id = ?`, [displayName, bio, userId]);
    const [rows] = await pool.execute(`SELECT id, username, display_name, bio, avatar_url, created_at FROM users WHERE id = ?`, [userId]);
    return rows[0] || null;
}

async function getProfileStats(userId) {
    const [rows] = await pool.execute(`SELECT
        COUNT(CASE WHEN status = 'watched' THEN 1 END) AS watched_count,
        COUNT(CASE WHEN status = 'watchlist' THEN 1 END) AS watchlist_count,
        COUNT(personal_rating) AS rated_count, ROUND(AVG(personal_rating), 1) AS average_rating,
        (SELECT COUNT(*) FROM user_follows WHERE following_id = ?) AS followers_count,
        (SELECT COUNT(*) FROM user_follows WHERE follower_id = ?) AS following_count
        FROM user_movies WHERE user_id = ?`, [userId, userId, userId]);
    return rows[0];
}

async function getFavoriteMovies(userId, connection = pool) {
    const [rows] = await connection.execute(`SELECT m.tmdb_id, m.title, m.original_title, m.poster_path, m.release_year, uf.position
        FROM user_favorites uf INNER JOIN movies m ON uf.movie_id = m.id
        WHERE uf.user_id = ? ORDER BY uf.position ASC`, [userId]);
    return rows;
}

async function getRecentActivity(userId) {
    const [rows] = await pool.execute(`
        WITH ranked_viewings AS (
            SELECT
                v.id,
                v.movie_id,
                v.viewed_at,
                v.rating,
                v.is_rewatch,
                v.updated_at,
                ROW_NUMBER() OVER (
                    PARTITION BY v.movie_id
                    ORDER BY v.viewed_at DESC, v.id DESC
                ) AS row_num
            FROM movie_viewings v
            WHERE v.user_id = ?
        )
        SELECT
            m.tmdb_id,
            m.title,
            m.original_title,
            m.poster_path,
            m.release_year,
            rv.rating AS viewing_rating,
            DATE_FORMAT(rv.viewed_at, '%Y-%m-%d') AS viewed_at,
            rv.is_rewatch,
            rv.updated_at
        FROM ranked_viewings rv
        INNER JOIN movies m ON rv.movie_id = m.id
        WHERE rv.row_num = 1
        ORDER BY rv.viewed_at DESC, rv.id DESC
        LIMIT 10
    `, [userId]);

    return rows;
}


async function replaceFavorites(userId, movies) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [users] = await connection.execute(`SELECT id FROM users WHERE id = ? FOR UPDATE`, [userId]);
        if (!users.length) throw new Error('El usuario no existe.');
        const previous = await getFavoriteMovies(userId, connection);
        // Order matters: moving a favorite is a real change.
        const changed = previous.length !== movies.length || previous.some((movie, index) => Number(movie.tmdb_id) !== Number(movies[index].id));
        if (!changed) {
            await connection.commit();
            return previous;
        }
        await connection.execute(`DELETE FROM user_favorites WHERE user_id = ?`, [userId]);
        for (let index = 0; index < movies.length; index++) {
            const movie = movies[index];
            const [result] = await connection.execute(`INSERT INTO movies (tmdb_id, title, original_title, poster_path, release_year)
                VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
                [movie.id, movie.title, movie.originalTitle || null, movie.poster || null, movie.year || null]);
            await connection.execute(`INSERT INTO user_favorites (user_id, movie_id, position) VALUES (?, ?, ?)`, [userId, result.insertId, index + 1]);
        }
        const favorites = await getFavoriteMovies(userId, connection);
        await createActivity({ userId, activityType: 'favorites_updated' }, connection);
        await connection.commit();
        return favorites;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = { findProfileByUsername, updateProfile, getProfileStats, getFavoriteMovies, getRecentActivity, replaceFavorites };

