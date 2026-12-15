require('dotenv').config();

const { pool } = require('../src/config/database');

const metadataService = require(
    '../src/services/metadata_service'
);

const metadataRepository = require(
    '../src/repositories/metadata_repository'
);

const extendedMetadataRepository = require(
    '../src/repositories/extended_metadata_repository'
);

async function main() {
    try {
        if (!process.env.TMDB_API_KEY) {
            throw new Error('Falta TMDB_API_KEY.');
        }

        console.log(
            'Metadatos originales:',
            await metadataRepository.getMetadataStats()
        );

        console.log(
            'Metadatos extendidos antes:',
            await extendedMetadataRepository
                .getExtendedMetadataStats()
        );

        const result =
            await metadataService.synchronizePendingMovies(50);

        console.log(
            'Resultado:',
            JSON.stringify(result, null, 2)
        );

        console.log(
            'Metadatos extendidos después:',
            await extendedMetadataRepository
                .getExtendedMetadataStats()
        );

        if (result.failed.length) {
            process.exitCode = 1;
        }

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
