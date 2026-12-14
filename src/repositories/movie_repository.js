async function upsertMovie(connection, movie) {

    const [result] = await connection.execute(
        `INSERT INTO movies (
            tmdb_id,
            title,
            original_title,
            poster_path,
            release_year
        )
        VALUES (?, ?, ?, ?, ?) AS incoming

        ON DUPLICATE KEY UPDATE
            id = LAST_INSERT_ID(id),
            title = incoming.title,
            original_title = COALESCE(incoming.original_title, movies.original_title),
            poster_path = COALESCE(incoming.poster_path, movies.poster_path),
            release_year = COALESCE(incoming.release_year, movies.release_year)`,

        [
            movie.id,
            movie.title,
            movie.originalTitle || null,
            movie.poster || null,
            movie.year || null
        ]
    );

    return result.insertId;
}

module.exports = { upsertMovie };
