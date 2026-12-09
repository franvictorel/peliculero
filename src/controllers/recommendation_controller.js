const recommendationService = require(
    '../services/personalized_recommendation_service'
);


// ========================================
// GET PERSONALIZED RECOMMENDATIONS
// ========================================

async function getPersonalizedRecommendations(req, res) {

    try {

        const userId = req.user.id;

        const result =
            await recommendationService
                .getPersonalizedRecommendations(userId);

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json({

            personalized: result.personalized,

            recommendations: result.recommendations,

            profile: result.profile,

            cache: result.cache
        });

    } catch (error) {

        console.error(
            'Personalized recommendations error:',
            error.message
        );

        return res.status(500).json({

            message:
                'No pudimos generar tus recomendaciones.'
        });
    }
}


module.exports = {
    getPersonalizedRecommendations
};