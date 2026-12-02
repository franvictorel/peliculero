(() => {

    const API_URL = '/api/movies/search';

    const DEBOUNCE_DELAY = 350;
    const MIN_QUERY_LENGTH = 2;
    const MAX_SUGGESTIONS = 5;

    const container = document.getElementById('global-search');
    const form = document.getElementById('global-search-form');
    const input = document.getElementById('global-search-input');
    const results = document.getElementById('global-search-results');
    const clearButton = document.getElementById('global-search-clear');

    if (!container || !form || !input || !results || !clearButton) {
        return;
    }

    let debounceTimer = null;
    let activeRequest = null;


    // ========================================
    // DOM HELPERS
    // ========================================

    function createElement(tag, className, text) {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;
    }

    function openResults() {

        results.hidden = false;

        input.setAttribute('aria-expanded', 'true');
    }

    function closeResults() {

        results.hidden = true;

        input.setAttribute('aria-expanded', 'false');
    }

    function showMessage(message) {

        results.replaceChildren(
            createElement(
                'p',
                'search-result-message',
                message
            )
        );

        openResults();
    }


    // ========================================
    // REQUEST MANAGEMENT
    // ========================================

    function cancelPendingSearch() {

        clearTimeout(debounceTimer);

        debounceTimer = null;

        if (activeRequest) {

            activeRequest.abort();

            activeRequest = null;
        }
    }

    function getQuery() {

        return input.value.trim();
    }


    // ========================================
    // MOVIE POSTER
    // ========================================

    function createPoster(movie) {

        function createPlaceholder() {

            return createElement(
                'div',
                'search-result-poster search-result-placeholder',
                '🎬'
            );
        }

        if (!movie.poster) {
            return createPlaceholder();
        }

        const image = createElement(
            'img',
            'search-result-poster'
        );

        image.src = movie.poster;
        image.alt = `Póster de ${movie.title}`;
        image.loading = 'lazy';

        image.addEventListener('error', () => {

            image.replaceWith(createPlaceholder());

        }, { once: true });

        return image;
    }


    // ========================================
    // SEARCH RESULT ITEM
    // ========================================

    function createMovieResult(movie) {

        const link = createElement(
            'a',
            'search-result-item'
        );

        link.href = `/movie.html?id=${movie.id}`;

        const poster = createPoster(movie);

        const info = createElement(
            'div',
            'search-result-info'
        );

        const title = createElement(
            'p',
            'search-result-title',
            movie.title
        );

        const year = createElement(
            'p',
            'search-result-year',
            movie.year || 'Año desconocido'
        );

        info.append(title, year);

        if (movie.voteCount > 0) {

            const rating = createElement(
                'p',
                'search-result-rating',
                `★ ${Number(movie.rating).toFixed(1)}`
            );

            info.appendChild(rating);
        }

        const arrow = createElement(
            'span',
            'search-result-arrow',
            '›'
        );

        arrow.setAttribute('aria-hidden', 'true');

        link.append(
            poster,
            info,
            arrow
        );

        return link;
    }


    // ========================================
    // RENDER SEARCH RESULTS
    // ========================================

    function renderResults(data, query) {

        results.replaceChildren();

        const movies = Array.isArray(data.movies)
            ? data.movies
            : [];

        if (movies.length === 0) {

            showMessage(
                'No encontramos películas con ese título.'
            );

            return;
        }

        const heading = createElement(
            'p',
            'search-result-heading',
            'PELÍCULAS'
        );

        results.appendChild(heading);

        const suggestions = movies.slice(
            0,
            MAX_SUGGESTIONS
        );

        suggestions.forEach(movie => {

            results.appendChild(
                createMovieResult(movie)
            );
        });

        const viewAll = createElement(
            'a',
            'search-view-all',
            `Ver todos los resultados (${data.totalResults}) →`
        );

        viewAll.href =
            `/search.html?q=${encodeURIComponent(query)}`;

        results.appendChild(viewAll);

        openResults();
    }


    // ========================================
    // SEARCH REQUEST
    // ========================================

    async function searchMovies(query) {

        if (query !== getQuery()) {
            return;
        }

        if (activeRequest) {
            activeRequest.abort();
        }

        const controller = new AbortController();

        activeRequest = controller;

        showMessage('Buscando películas...');

        try {

            const params = new URLSearchParams({
                q: query,
                page: '1'
            });

            const response = await fetch(
                `${API_URL}?${params}`,
                {
                    signal: controller.signal
                }
            );

            const data = await response.json();

            if (!response.ok) {

                throw new Error(
                    data.error ||
                    'No se pudo realizar la búsqueda.'
                );
            }

            if (
                controller.signal.aborted ||
                activeRequest !== controller ||
                query !== getQuery()
            ) {
                return;
            }

            renderResults(data, query);

        } catch (error) {

            if (
                controller.signal.aborted ||
                activeRequest !== controller
            ) {
                return;
            }

            showMessage(
                'No pudimos realizar la búsqueda. Intentá nuevamente.'
            );

        } finally {

            if (activeRequest === controller) {
                activeRequest = null;
            }
        }
    }


    // ========================================
    // DEBOUNCE
    // ========================================

    function handleInput() {

        cancelPendingSearch();

        const query = getQuery();

        clearButton.hidden = input.value.length === 0;

        if (query.length < MIN_QUERY_LENGTH) {

            results.replaceChildren();

            closeResults();

            return;
        }

        showMessage('Buscando películas...');

        debounceTimer = setTimeout(() => {

            debounceTimer = null;

            searchMovies(query);

        }, DEBOUNCE_DELAY);
    }


    // ========================================
    // EVENTS
    // ========================================

    input.addEventListener('input', handleInput);

    input.addEventListener('focus', () => {

        if (
            results.hidden &&
            getQuery().length >= MIN_QUERY_LENGTH
        ) {
            handleInput();
        }
    });

    form.addEventListener('submit', event => {

        event.preventDefault();

        const query = getQuery();

        if (query.length < MIN_QUERY_LENGTH) {
            return;
        }

        cancelPendingSearch();

        window.location.href =
            `/search.html?q=${encodeURIComponent(query)}`;
    });

    clearButton.addEventListener('click', () => {

        cancelPendingSearch();

        input.value = '';

        clearButton.hidden = true;

        results.replaceChildren();

        closeResults();

        input.focus();
    });

    document.addEventListener('click', event => {

        if (!container.contains(event.target)) {

            cancelPendingSearch();

            closeResults();
        }
    });

    container.addEventListener('keydown', event => {

        if (event.key === 'Escape') {

            event.preventDefault();

            cancelPendingSearch();

            closeResults();

            input.focus();
        }

        if (
            event.key === 'ArrowDown' &&
            event.target === input &&
            !results.hidden
        ) {

            const firstResult = results.querySelector('a');

            if (firstResult) {

                event.preventDefault();

                firstResult.focus();
            }
        }
    });

})();