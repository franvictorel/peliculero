// ========================================
// CONFIGURATION
// ========================================

const CACHE_TTL_MS = 30 * 60 * 1000;

const MAX_CACHE_ENTRIES = 500;


// ========================================
// CACHE STORAGE
// ========================================

const cache = new Map();

const pendingRequests = new Map();


// ========================================
// REMOVE EXPIRED ENTRIES
// ========================================

function removeExpiredEntries() {

    const now = Date.now();

    for (const [userId, entry] of cache) {

        if (entry.expiresAt <= now) {

            cache.delete(userId);
        }
    }
}


// ========================================
// GET CACHED RECOMMENDATIONS
// ========================================

function get(userId) {

    const key = Number(userId);

    const entry = cache.get(key);

    if (!entry) {
        return null;
    }

    if (entry.expiresAt <= Date.now()) {

        cache.delete(key);

        return null;
    }

    // Move entry to the end (LRU)

    cache.delete(key);

    cache.set(key, entry);

    return entry;
}


// ========================================
// STORE RECOMMENDATIONS
// ========================================

function set(userId, data) {

    const key = Number(userId);

    removeExpiredEntries();

    cache.delete(key);

    while (cache.size >= MAX_CACHE_ENTRIES) {

        const oldestKey =
            cache.keys().next().value;

        cache.delete(oldestKey);
    }

    const now = Date.now();

    const entry = {

        data,

        createdAt: now,

        expiresAt: now + CACHE_TTL_MS
    };

    cache.set(key, entry);

    return entry;
}


// ========================================
// INVALIDATE USER CACHE
// ========================================

function invalidate(userId) {

    const key = Number(userId);

    cache.delete(key);

    pendingRequests.delete(key);
}


// ========================================
// FORMAT CACHE RESPONSE
// ========================================

function formatResponse(entry, hit) {

    return {

        ...entry.data,

        cache: {

            hit,

            createdAt:
                new Date(entry.createdAt).toISOString(),

            expiresAt:
                new Date(entry.expiresAt).toISOString()
        }
    };
}


// ========================================
// GET OR GENERATE RECOMMENDATIONS
// ========================================

async function getOrGenerate(userId, generator) {

    const key = Number(userId);

    const cached = get(key);

    if (cached) {

        return formatResponse(cached, true);
    }


    // Reuse an active generation

    if (pendingRequests.has(key)) {

        return pendingRequests.get(key);
    }


    // Unique identity for this generation

    let request;

    request = Promise.resolve()

        .then(() => generator(key))

        .then(data => {

            // Do not cache invalidated results

            if (pendingRequests.get(key) !== request) {

                return {

                    ...data,

                    cache: {
                        hit: false,
                        createdAt: null,
                        expiresAt: null
                    }
                };
            }

            const entry = set(key, data);

            return formatResponse(entry, false);
        })

        .finally(() => {

            if (pendingRequests.get(key) === request) {

                pendingRequests.delete(key);
            }
        });

    pendingRequests.set(key, request);

    return request;
}


// ========================================
// CACHE STATISTICS
// ========================================

function getStats() {

    removeExpiredEntries();

    return {

        entries: cache.size,

        pendingRequests: pendingRequests.size,

        maxEntries: MAX_CACHE_ENTRIES,

        ttlMs: CACHE_TTL_MS
    };
}


// ========================================
// CLEAR CACHE
// ========================================

function clear() {

    cache.clear();

    pendingRequests.clear();
}


// ========================================
// EXPORTS
// ========================================

module.exports = {
    getOrGenerate,
    invalidate,
    getStats,
    clear
};