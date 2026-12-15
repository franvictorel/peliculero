const { pool } = require('../config/database');


// ========================================
// GET MOVIES PENDING SYNCHRONIZATION
// ========================================

async function getPendingMovies(limit = 50) {

    const [rows] = await pool.execute(
        `SELECT
            id,
            tmdb_id,
            title
         FROM movies
         WHERE metadata_updated_at IS NULL
            OR extended_metadata_updated_at IS NULL
         ORDER BY id ASC
         LIMIT ?`,
        [limit]
    );

    return rows;
}


// ========================================
// GET METADATA STATUS
// ========================================

async function getMetadataStatus(tmdbId) {

    const [rows] = await pool.execute(
        `SELECT
            id,
            tmdb_id,
            metadata_updated_at,
            extended_metadata_updated_at
         FROM movies
         WHERE tmdb_id = ?`,
        [tmdbId]
    );

    return rows[0] || null;
}


// ========================================
// SAVE MOVIE METADATA
// ========================================

async function saveMovieMetadata(movieId, metadata) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // Lock the movie during synchronization

        const [movies] = await connection.execute(
            `SELECT id
             FROM movies
             WHERE id = ?
             FOR UPDATE`,
            [movieId]
        );

        if (!movies.length) {
            throw new Error('La película no existe.');
        }

        // Remove previous genre associations

        await connection.execute(
            `DELETE FROM movie_genres
             WHERE movie_id = ?`,
            [movieId]
        );

        // Remove previous credit associations

        await connection.execute(
            `DELETE FROM movie_credits
             WHERE movie_id = ?`,
            [movieId]
        );

        // Save genres

        for (const genre of metadata.genres) {

            await connection.execute(
                `INSERT INTO genres (id, name)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE
                    name = ?`,
                [
                    genre.id,
                    genre.name,
                    genre.name
                ]
            );

            await connection.execute(
                `INSERT INTO movie_genres (
                    movie_id,
                    genre_id
                )
                VALUES (?, ?)`,
                [movieId, genre.id]
            );
        }

        // Save actors and directors

        for (const credit of metadata.credits) {

            await connection.execute(
                `INSERT INTO people (id, name)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE
                    name = ?`,
                [
                    credit.id,
                    credit.name,
                    credit.name
                ]
            );

            await connection.execute(
                `INSERT INTO movie_credits (
                    movie_id,
                    person_id,
                    role,
                    credit_order
                )
                VALUES (?, ?, ?, ?)`,
                [
                    movieId,
                    credit.id,
                    credit.role,
                    credit.order ?? null
                ]
            );
        }

        // Mark metadata as synchronized

        await connection.execute(
            `UPDATE movies
             SET metadata_updated_at = NOW()
             WHERE id = ?`,
            [movieId]
        );

        await connection.commit();

        return true;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}


// ========================================
// METADATA STATISTICS
// ========================================

async function getMetadataStats() {

    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS total_movies,

            COUNT(metadata_updated_at)
                AS synchronized_movies,

            COUNT(*) - COUNT(metadata_updated_at)
                AS pending_movies

         FROM movies`
    );

    return rows[0];
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    getPendingMovies,
    getMetadataStatus,
    saveMovieMetadata,
    getMetadataStats
};