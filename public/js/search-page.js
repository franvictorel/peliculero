(() => {

    const API_URL = '/api/movies/search';

    const elements = {
        subtitle: document.getElementById('search-page-subtitle'),
        content: document.getElementById('search-content'),
        grid: document.getElementById('search-grid'),
        totalResults: document.getElementById('search-total-results'),
        pageIndicator: document.getElementById('search-page-indicator'),
        pagination: document.getElementById('search-pagination'),
        pageNumbers: document.getElementById('search-page-numbers'),
        previousPage: document.getElementById('search-previous-page'),
        nextPage: document.getElementById('search-next-page'),
        empty: document.getElementById('search-empty'),
        emptyTitle: document.getElementById('search-empty-title'),
        emptyDescription: document.getElementById('search-empty-description'),
        loading: document.getElementById('search-loading'),
        error: document.getElementById('search-error'),
        errorMessage: document.getElementById('search-error-message'),
        retry: document.getElementById('search-retry'),
        searchAgain: document.getElementById('search-again'),
        globalInput: document.getElementById('global-search-input'),
        globalClear: document.getElementById('global-search-clear')
    };

    let currentQuery = '';
    let currentPage = 1;
    let totalPages = 0;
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

    function showState(state) {

        elements.content.hidden = state !== 'content';
        elements.empty.hidden = state !== 'empty';
        elements.loading.hidden = state !== 'loading';
        elements.error.hidden = state !== 'error';
    }

    function showError(message) {

        elements.errorMessage.textContent = message;

        showState('error');
    }

    function showEmpty(title, description) {

        elements.emptyTitle.textContent = title;
        elements.emptyDescription.textContent = description;

        showState('empty');
    }


    // ========================================
    // URL MANAGEMENT
    // ========================================

    function readUrl() {

        const params = new URLSearchParams(
            window.location.search
        );

        currentQuery = (params.get('q') || '').trim();

        const page = Number(params.get('page') || '1');

        currentPage =
            Number.isInteger(page) &&
                page >= 1 &&
                page <= 500
                ? page
                : 1;

        elements.globalInput.value = currentQuery;

        elements.globalClear.hidden =
            currentQuery.length === 0;

        elements.subtitle.textContent = currentQuery
            ? `Películas que coinciden con «${currentQuery}»`
            : 'Encontrá tu próxima película.';

        document.title = currentQuery
            ? `${currentQuery} | Peliculero`
            : 'Resultados de búsqueda | Peliculero';
    }

    function updateUrl() {

        const url = new URL(window.location.href);

        url.searchParams.set('q', currentQuery);
        url.searchParams.set('page', currentPage);

        window.history.pushState({}, '', url);
    }


    // ========================================
    // MOVIE POSTER
    // ========================================

    function createPoster(movie) {

        const wrapper = createElement(
            'div',
            'search-poster-wrapper'
        );

        function showPlaceholder() {

            wrapper.replaceChildren(
                createElement(
                    'span',
                    'search-poster-placeholder',
                    'Póster no disponible'
                )
            );
        }

        if (!movie.poster) {

            showPlaceholder();

            return wrapper;
        }

        const image = createElement(
            'img',
            'search-movie-poster'
        );

        image.alt = `Póster de ${movie.title}`;
        image.loading = 'lazy';

        image.addEventListener(
            'error',
            showPlaceholder,
            { once: true }
        );

        image.src = movie.poster;

        wrapper.appendChild(image);

        return wrapper;
    }


    // ========================================
    // MOVIE CARD
    // ========================================

    function createMovieCard(movie) {

        const card = createElement(
            'a',
            'search-movie-card'
        );

        card.href = `/movie.html?id=${movie.id}`;

        const info = createElement(
            'div',
            'search-card-info'
        );

        const title = createElement(
            'h2',
            'search-card-title',
            movie.title
        );

        const year = createElement(
            'p',
            'search-card-year',
            movie.year || 'Año desconocido'
        );

        info.append(title, year);

        if (movie.voteCount > 0) {

            const rating = createElement(
                'p',
                'search-card-rating',
                `★ ${Number(movie.rating).toFixed(1)}/10`
            );

            info.appendChild(rating);

        } else {

            info.appendChild(
                createElement(
                    'p',
                    'search-card-unrated',
                    'Sin calificaciones'
                )
            );
        }

        card.append(
            createPoster(movie),
            info
        );

        return card;
    }


    // ========================================
    // RENDER MOVIES
    // ========================================

    function renderMovies(movies) {

        elements.grid.replaceChildren();

        const fragment = document.createDocumentFragment();

        movies.forEach(movie => {

            fragment.appendChild(
                createMovieCard(movie)
            );
        });

        elements.grid.appendChild(fragment);
    }


    // ========================================
    // PAGINATION
    // ========================================

    function getVisiblePages() {

        const pages = new Set();

        pages.add(1);
        pages.add(totalPages);

        for (
            let page = currentPage - 1;
            page <= currentPage + 1;
            page++
        ) {

            if (page >= 1 && page <= totalPages) {
                pages.add(page);
            }
        }

        return [...pages].sort((a, b) => a - b);
    }

    function createPageButton(page) {

        const button = createElement(
            'button',
            'pagination-button',
            page
        );

        button.type = 'button';

        button.setAttribute(
            'aria-label',
            `Página ${page}`
        );

        if (page === currentPage) {

            button.classList.add('active');

            button.setAttribute(
                'aria-current',
                'page'
            );
        }

        button.addEventListener('click', () => {
            changePage(page);
        });

        return button;
    }

    function renderPagination() {

        elements.pagination.hidden = totalPages <= 1;

        elements.pageNumbers.replaceChildren();

        elements.previousPage.disabled =
            currentPage <= 1;

        elements.nextPage.disabled =
            currentPage >= totalPages;

        if (totalPages <= 1) {
            return;
        }

        const pages = getVisiblePages();

        let previous = 0;

        pages.forEach(page => {

            if (previous && page - previous > 1) {

                elements.pageNumbers.appendChild(
                    createElement(
                        'span',
                        'pagination-ellipsis',
                        '…'
                    )
                );
            }

            elements.pageNumbers.appendChild(
                createPageButton(page)
            );

            previous = page;
        });
    }

    function changePage(page) {

        if (
            page < 1 ||
            page > totalPages ||
            page === currentPage
        ) {
            return;
        }

        currentPage = page;

        updateUrl();

        loadMovies();

        window.scrollTo({
            top: 0,
            behavior: 'instant'
        });
    }


    // ========================================
    // LOAD SEARCH RESULTS
    // ========================================

    async function loadMovies() {

        if (activeRequest) {

            activeRequest.abort();

            activeRequest = null;
        }

        elements.grid.replaceChildren();

        totalPages = 0;

        if (
            currentQuery.length < 2 ||
            currentQuery.length > 150
        ) {

            showEmpty(
                '¿Qué película estás buscando?',
                'Ingresá un título de entre 2 y 150 caracteres.'
            );

            return;
        }

        const controller = new AbortController();

        activeRequest = controller;

        showState('loading');

        try {

            const params = new URLSearchParams({
                q: currentQuery,
                page: String(currentPage)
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
                    'No pudimos realizar la búsqueda.'
                );
            }

            if (
                controller.signal.aborted ||
                activeRequest !== controller
            ) {
                return;
            }

            const movies = Array.isArray(data.movies)
                ? data.movies
                : [];

            totalPages = Math.min(
                Number(data.totalPages) || 0,
                500
            );

            if (
                totalPages > 0 &&
                currentPage > totalPages
            ) {

                currentPage = totalPages;

                const url = new URL(window.location.href);

                url.searchParams.set('page', currentPage);

                window.history.replaceState({}, '', url);

                return loadMovies();
            }

            if (movies.length === 0) {

                showEmpty(
                    'No encontramos esa película.',
                    'Probá buscando con otro título.'
                );

                return;
            }

            const total = Number(data.totalResults) || 0;

            const formattedTotal =
                new Intl.NumberFormat('es-AR').format(total);

            elements.totalResults.textContent =
                total === 1
                    ? '1 película encontrada'
                    : `${formattedTotal} películas encontradas`;

            elements.pageIndicator.textContent =
                `Página ${currentPage} de ${totalPages}`;

            renderMovies(movies);

            renderPagination();

            showState('content');

        } catch (error) {

            if (
                controller.signal.aborted ||
                activeRequest !== controller
            ) {
                return;
            }

            showError(error.message);

        } finally {

            if (activeRequest === controller) {
                activeRequest = null;
            }
        }
    }


    // ========================================
    // EVENTS
    // ========================================

    elements.previousPage.addEventListener('click', () => {

        changePage(currentPage - 1);
    });

    elements.nextPage.addEventListener('click', () => {

        changePage(currentPage + 1);
    });

    elements.retry.addEventListener('click', loadMovies);

    elements.searchAgain.addEventListener('click', () => {

        elements.globalInput.focus();

        elements.globalInput.select();

        window.scrollTo({
            top: 0,
            behavior: 'instant'
        });
    });

    window.addEventListener('popstate', () => {

        readUrl();

        loadMovies();
    });


    // ========================================
    // INITIALIZATION
    // ========================================

    readUrl();

    loadMovies();

})();