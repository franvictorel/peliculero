require('dotenv').config();

const { pool } = require('../src/config/database');

const tmdbService = require(
    '../src/services/tmdb_service'
);

const repository = require(
    '../src/repositories/movie_localization_repository'
);

async function main() {

    const movies = await repository.getMoviesForLocalization();

    let updated = 0;
    let unchanged = 0;
    let failed = 0;

    console.log(`Peliculas encontradas: ${movies.length}`);

    for (const movie of movies) {

        try {

            const details =
                await tmdbService.getMovieDetails(movie.tmdb_id);

            if (Number(details.id) !== Number(movie.tmdb_id)) {
                throw new Error('Identificador incorrecto.');
            }

            if (!details.title?.trim()) {
                throw new Error('Titulo invalido.');
            }

            const changed =
                await repository.updateMovieLocalization(
                    movie.id,
                    details
                );

            if (changed) {
                updated++;
            } else {
                unchanged++;
            }

            console.log(
                `[OK] ${movie.title} -> ${details.title}`
            );

        } catch (error) {

            failed++;

            console.error(
                `[ERROR] ${movie.title}: ${error.message}`
            );
        }

        await new Promise(resolve => setTimeout(resolve, 250));
    }

    console.table({
        total: movies.length,
        updated,
        unchanged,
        failed
    });

    if (failed) process.exitCode = 1;
}

main()
    .catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
