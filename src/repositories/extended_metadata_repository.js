const { pool } = require('../config/database');

async function saveExtendedMetadata(movieId, metadata) {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [movies] = await connection.execute(
            `SELECT id, extended_metadata_updated_at
             FROM movies
             WHERE id = ?
             FOR UPDATE`,
            [movieId]
        );

        if (!movies.length) {
            throw new Error('La película no existe.');
        }

        if (movies[0].extended_metadata_updated_at) {
            await connection.commit();
            return false;
        }

        await connection.execute(
            `UPDATE movies
             SET runtime_minutes = ?,
                 original_language = ?
             WHERE id = ?`,
            [
                metadata.runtimeMinutes,
                metadata.originalLanguage,
                movieId
            ]
        );

        await connection.execute(
            `DELETE FROM movie_countries
             WHERE movie_id = ?`,
            [movieId]
        );

        const countries = [...metadata.countries]
            .sort((a, b) => a.code.localeCompare(b.code));

        for (const country of countries) {
            await connection.execute(
                `INSERT INTO countries (code, name)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE name = ?`,
                [country.code, country.name, country.name]
            );

            await connection.execute(
                `INSERT INTO movie_countries (
                    movie_id,
                    country_code
                )
                VALUES (?, ?)`,
                [movieId, country.code]
            );
        }

        await connection.execute(
            `UPDATE movies
             SET extended_metadata_updated_at = NOW()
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

async function getExtendedMetadataStats() {
    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS total_movies,
            COUNT(extended_metadata_updated_at)
                AS synchronized_movies,
            COUNT(*) - COUNT(extended_metadata_updated_at)
                AS pending_movies,
            COUNT(runtime_minutes)
                AS movies_with_runtime,
            COUNT(original_language)
                AS movies_with_language
         FROM movies`
    );

    return rows[0];
}

module.exports = {
    saveExtendedMetadata,
    getExtendedMetadataStats
};
