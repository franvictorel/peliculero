const { pool } = require('../config/database');

async function getMoviesForLocalization() {

    const [rows] = await pool.execute(
        `SELECT id, tmdb_id, title, poster_path
         FROM movies
         ORDER BY id ASC`
    );

    return rows;
}

async function updateMovieLocalization(movieId, movie) {

    const [result] = await pool.execute(
        `UPDATE movies
         SET title = ?,
             original_title = COALESCE(?, original_title),
             poster_path = COALESCE(?, poster_path)
         WHERE id = ?
         AND tmdb_id = ?`,
        [
            movie.title,
            movie.originalTitle || null,
            movie.poster || null,
            movieId,
            movie.id
        ]
    );

    return result.affectedRows > 0;
}

module.exports = {
    getMoviesForLocalization,
    updateMovieLocalization
};
