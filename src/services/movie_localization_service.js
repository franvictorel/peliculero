const ARGENTINE_TITLES = Object.freeze({
    771: 'Mi pobre angelito',
    772: 'Mi pobre angelito 2: Perdido en Nueva York',
    562: 'Duro de matar',
    18785: '¿Qué pasó ayer?',
    278: 'Sueños de libertad',
    105: 'Volver al futuro',
    680: 'Tiempos violentos'
});

function getLocalizedTitle(movie) {

    if (ARGENTINE_TITLES[movie.id]) {
        return ARGENTINE_TITLES[movie.id];
    }

    if (movie.original_language === 'es') {
        return movie.original_title || movie.title;
    }

    const translations =
        movie.translations?.translations || [];

    const alternatives =
        movie.alternative_titles?.titles || [];

    const countries = [
        'AR', 'MX', 'CO', 'CL', 'UY',
        'PE', 'VE', 'EC', 'BO', 'PY'
    ];

    for (const country of countries) {

        const translation = translations.find(item =>
            item.iso_639_1 === 'es' &&
            item.iso_3166_1 === country &&
            item.data?.title?.trim()
        );

        if (translation) {
            return translation.data.title.trim();
        }

        const alternative = alternatives.find(item =>
            item.iso_3166_1 === country &&
            item.title?.trim() &&
            !item.type?.trim()
        );

        if (alternative) {
            return alternative.title.trim();
        }
    }

    return movie.original_title || movie.title;
}

function getOriginalPoster(movie) {

    const posters = movie.images?.posters || [];

    const validPosters = posters.filter(poster =>
        poster.file_path
    );

    const languages = [
        ...new Set([
            movie.original_language,
            'en',
            null
        ])
    ].filter(language => language !== undefined);

    for (const language of languages) {

        const candidates = validPosters
            .filter(poster => poster.iso_639_1 === language)
            .sort((a, b) =>
                (b.vote_average || 0) - (a.vote_average || 0) ||
                (b.vote_count || 0) - (a.vote_count || 0)
            );

        if (candidates.length) {
            return candidates[0].file_path;
        }
    }

    return movie.poster_path || null;
}

module.exports = {
    getLocalizedTitle,
    getOriginalPoster
};
