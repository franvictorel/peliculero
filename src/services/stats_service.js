const statsRepository = require(
    '../repositories/stats_repository'
);


// ========================================
// NUMERIC HELPERS
// ========================================

function toNumber(value) {
    return Number(value ?? 0);
}

function roundAverage(value) {
    return value == null
        ? null
        : Math.round(Number(value) * 10) / 10;
}


// ========================================
// PERIODS
// ========================================

function resolvePeriod(
    period = 'all',
    timeZone = 'UTC',
    now = new Date()
) {

    if (!['all', 'year', 'month'].includes(period)) {
        throw new Error('Periodo no valido.');
    }

    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit'
    }).formatToParts(now);

    const year = Number(
        parts.find(part => part.type === 'year').value
    );

    const month = Number(
        parts.find(part => part.type === 'month').value
    );

    if (period === 'all') {
        return {};
    }

    if (period === 'year') {
        return {
            from: `${year}-01-01`,
            to: `${year + 1}-01-01`
        };
    }

    const nextYear = month === 12
        ? year + 1
        : year;

    const nextMonth = month === 12
        ? 1
        : month + 1;

    return {
        from: `${year}-${String(month).padStart(2, '0')}-01`,
        to: `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`
    };
}


// ========================================
// LIBRARY SUMMARY
// ========================================

function normalizeLibrary(row) {
    return {
        uniqueMovies: toNumber(row.unique_movies),
        ratedMovies: toNumber(row.rated_movies),
        averageRating: roundAverage(row.average_rating)
    };
}


// ========================================
// DIARY SUMMARY
// ========================================

function normalizeDiary(row) {

    const totalViewings = toNumber(row.total_viewings);

    const viewingsWithRuntime =
        toNumber(row.viewings_with_runtime);

    return {
        totalViewings,
        uniqueMovies: toNumber(row.unique_movies),
        cinemaDays: toNumber(row.cinema_days),
        rewatches: toNumber(row.rewatches),
        ratedViewings: toNumber(row.rated_viewings),
        averageRating: roundAverage(row.average_rating),
        totalMinutes: toNumber(row.total_minutes),
        averageRuntime: roundAverage(row.average_runtime),

        viewingsWithRuntime,

        viewingsWithoutRuntime:
            totalViewings - viewingsWithRuntime,

        runtimeCoverage: totalViewings > 0
            ? Math.round(
                viewingsWithRuntime / totalViewings * 1000
            ) / 10
            : null
    };
}


// ========================================
// RATING DISTRIBUTION
// ========================================

function normalizeDistribution(rows) {

    const distribution = Array.from(
        { length: 10 },
        (_, index) => ({
            rating: index + 1,
            total: 0,
            percentage: 0
        })
    );

    for (const row of rows) {

        const rating = Number(row.rating);

        if (Number.isInteger(rating)
            && rating >= 1
            && rating <= 10) {

            distribution[rating - 1].total +=
                toNumber(row.total);
        }
    }

    const total = distribution.reduce(
        (sum, item) => sum + item.total,
        0
    );

    for (const item of distribution) {
        item.percentage = total > 0
            ? Math.round(item.total / total * 1000) / 10
            : 0;
    }

    return distribution;
}


// ========================================
// MONTHLY ACTIVITY
// ========================================

function normalizeMonthlyActivity(rows, period = {}) {

    const activity = new Map(
        rows.map(row => [
            row.month,
            {
                month: row.month,
                totalViewings: toNumber(row.total_viewings),
                uniqueMovies: toNumber(row.unique_movies),
                totalMinutes: toNumber(row.total_minutes),
                viewingsWithRuntime:
                    toNumber(row.viewings_with_runtime)
            }
        ])
    );

    const firstMonth = period.from?.slice(0, 7)
        || rows[0]?.month;

    const lastMonth = period.to?.slice(0, 7);

    if (!firstMonth) {
        return [];
    }

    const cursor = new Date(`${firstMonth}-01T00:00:00Z`);

    const end = lastMonth
        ? new Date(`${lastMonth}-01T00:00:00Z`)
        : new Date(
            `${rows[rows.length - 1].month}-01T00:00:00Z`
        );

    if (!lastMonth) {
        end.setUTCMonth(end.getUTCMonth() + 1);
    }

    const result = [];

    while (cursor < end) {

        const month = cursor.toISOString().slice(0, 7);

        result.push(
            activity.get(month) || {
                month,
                totalViewings: 0,
                uniqueMovies: 0,
                totalMinutes: 0,
                viewingsWithRuntime: 0
            }
        );

        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }

    return result;
}


// ========================================
// TOP GENRES
// ========================================

function normalizeGenres(rows) {

    return rows.map(row => ({
        id: toNumber(row.id),
        name: row.name,
        uniqueMovies: toNumber(row.unique_movies),
        totalViewings: toNumber(row.total_viewings)
    }));
}


// ========================================
// COMPLETE PERSONAL STATISTICS
// ========================================

async function getPersonalStats(
    userId,
    {
        period = 'all',
        timeZone = 'UTC'
    } = {}
) {

    const range = resolvePeriod(period, timeZone);

    const [
        library,
        diary,
        distribution,
        monthlyActivity,
        genres
    ] = await Promise.all([
        statsRepository.getLibrarySummary(userId),
        statsRepository.getDiarySummary(userId, range),
        statsRepository.getRatingDistribution(userId, range),
        statsRepository.getMonthlyActivity(userId, range),
        statsRepository.getTopGenres(userId, range)
    ]);

    return {
        period,
        timeZone,

        range: {
            from: range.from || null,
            to: range.to || null
        },

        library: normalizeLibrary(library),
        diary: normalizeDiary(diary),

        ratingDistribution:
            normalizeDistribution(distribution),

        monthlyActivity:
            normalizeMonthlyActivity(monthlyActivity, range),

        topGenres:
            normalizeGenres(genres)
    };
}


module.exports = {
    resolvePeriod,
    normalizeLibrary,
    normalizeDiary,
    normalizeDistribution,
    normalizeMonthlyActivity,
    normalizeGenres,
    getPersonalStats
};
