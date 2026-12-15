const communityRatingService = require(
    '../services/community_rating_service'
);

async function getCommunityRating(req, res) {

    res.set('Cache-Control', 'no-store');

    const { id } = req.params;
    const tmdbId = Number(id);

    if (
        typeof id !== 'string' ||
        !/^\d+$/.test(id) ||
        !Number.isSafeInteger(tmdbId) ||
        tmdbId <= 0 ||
        tmdbId > 4294967295
    ) {

        return res.status(400).json({
            error: 'El identificador de la pelicula no es valido.'
        });
    }

    try {

        const rating =
            await communityRatingService
                .getCommunityRating(tmdbId);

        return res.status(200).json({
            tmdbId,
            ...rating
        });

    } catch (error) {

        console.error(
            'Community rating error:',
            error.message
        );

        return res.status(500).json({
            error: 'No se pudieron obtener las calificaciones de la comunidad.'
        });
    }
}

module.exports = {
    getCommunityRating
};
