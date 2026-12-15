const communityRatingRepository = require(
    '../repositories/community_rating_repository'
);

const MINIMUM_VOTES = 100;

function calculateRatingSummary(rows) {

    const distribution = Array.from(
        { length: 10 },
        (_, index) => ({
            rating: index + 1,
            votes: 0,
            percentage: 0
        })
    );

    for (const row of rows) {

        const rating = Number(row.rating);
        const votes = Number(row.votes);

        if (
            !Number.isInteger(rating) ||
            rating < 1 ||
            rating > 10 ||
            !Number.isSafeInteger(votes) ||
            votes < 0
        ) {
            throw new Error('Invalid rating distribution');
        }

        distribution[rating - 1].votes += votes;
    }

    const totalVotes = distribution.reduce(
        (total, item) => total + item.votes,
        0
    );

    const weightedSum = distribution.reduce(
        (total, item) =>
            total + item.rating * item.votes,
        0
    );

    const isOfficial = totalVotes >= MINIMUM_VOTES;

    const average = isOfficial
        ? Math.round(weightedSum / totalVotes * 10) / 10
        : null;

    for (const item of distribution) {

        item.percentage = totalVotes > 0
            ? Math.round(
                item.votes / totalVotes * 1000
            ) / 10
            : 0;
    }

    return {
        average,
        totalVotes,
        isOfficial,
        minimumVotes: MINIMUM_VOTES,

        votesUntilOfficial: Math.max(
            0,
            MINIMUM_VOTES - totalVotes
        ),

        distribution
    };
}

async function getCommunityRating(tmdbId) {

    const rows =
        await communityRatingRepository
            .getRatingDistribution(tmdbId);

    return calculateRatingSummary(rows);
}

module.exports = {
    getCommunityRating,
    calculateRatingSummary
};
