function isReleased(movie) {

    const today = new Date()
        .toISOString()
        .slice(0, 10);

    return Boolean(
        movie.releaseDate &&
        movie.releaseDate <= today
    );
}

function attachUserStatuses(movies, statuses) {

    const statusMap = new Map(
        statuses.map(row => [
            Number(row.tmdb_id),
            row
        ])
    );

    return movies.map(movie => {

        const personal = statusMap.get(movie.id);

        return {
            ...movie,
            userStatus: personal?.status || null,
            personalRating: personal?.personal_rating ?? null,
            isReleased: isReleased(movie)
        };
    });
}

function calculateProgress(movies) {

    const released = movies.filter(isReleased);

    const watched = released.filter(
        movie => movie.userStatus === 'watched'
    ).length;

    const watchlist = released.filter(
        movie => movie.userStatus === 'watchlist'
    ).length;

    const total = released.length;

    return {
        total,
        watched,
        watchlist,
        remaining: total - watched,

        percentage: total > 0
            ? Math.round(watched / total * 100)
            : 0
    };
}

function filterByStatus(movies, status) {

    switch (status) {

        case 'watched':
            return movies.filter(movie =>
                movie.userStatus === 'watched'
            );

        case 'watchlist':
            return movies.filter(movie =>
                movie.userStatus === 'watchlist'
            );

        case 'unwatched':
            return movies.filter(movie =>
                isReleased(movie) &&
                movie.userStatus !== 'watched'
            );

        default:
            return movies;
    }
}

function sortMovies(movies, sort) {

    const result = [...movies];

    const releasedFirst = (a, b) =>
        Number(isReleased(b)) -
        Number(isReleased(a));

    switch (sort) {

        case 'newest':

            return result.sort((a, b) =>
                releasedFirst(a, b)
                || (b.releaseDate || '').localeCompare(
                    a.releaseDate || ''
                )
                || a.id - b.id
            );

        case 'oldest':

            return result.sort((a, b) =>
                releasedFirst(a, b)
                || Number(!a.releaseDate) - Number(!b.releaseDate)
                || (a.releaseDate || '').localeCompare(
                    b.releaseDate || ''
                )
                || a.id - b.id
            );

        case 'rating':

            return result.sort((a, b) =>
                releasedFirst(a, b)
                || Number(b.voteCount >= 100)
                    - Number(a.voteCount >= 100)
                || b.rating - a.rating
                || b.voteCount - a.voteCount
                || a.id - b.id
            );

        default:
            return result;
    }
}

module.exports = {
    isReleased,
    attachUserStatuses,
    calculateProgress,
    filterByStatus,
    sortMovies
};

