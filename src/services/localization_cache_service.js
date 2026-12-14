const TTL = 60 * 60 * 1000;
const MAX_ENTRIES = 1000;

const cache = new Map();
const pending = new Map();

async function getLocalizedMovie(id, loader) {

    const key = Number(id);
    const cached = cache.get(key);

    if (cached && cached.expiresAt > Date.now()) {
        return cached.movie;
    }

    cache.delete(key);

    if (pending.has(key)) {
        return pending.get(key);
    }

    const promise = Promise.resolve()
        .then(() => loader(key))
        .then(movie => {

            if (cache.size >= MAX_ENTRIES) {
                cache.delete(cache.keys().next().value);
            }

            cache.set(key, {
                movie,
                expiresAt: Date.now() + TTL
            });

            return movie;
        })
        .finally(() => pending.delete(key));

    pending.set(key, promise);

    return promise;
}

module.exports = { getLocalizedMovie };
