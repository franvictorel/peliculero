
(() => {

    const API_URL = '/api/library';

    const panels = new Map();
    const pendingMovies = new Set();

    let sessionVersion = 0;

    // ========================================
    // API REQUESTS
    // ========================================

    async function libraryRequest(
        path = '',
        method = 'GET',
        body = null
    ) {
        const options = {
            method,
            credentials: 'same-origin'
        };

        if (body !== null) {
            options.headers = {
                'Content-Type': 'application/json'
            };

            options.body = JSON.stringify(body);
        }

        const response = await fetch(
            `${API_URL}${path}`,
            options
        );

        const data = await response.json();

        if (!response.ok) {
            const error = new Error(
                data.message || 'Error en la biblioteca.'
            );

            error.status = response.status;

            throw error;
        }

        return data;
    }

    // ========================================
    // HTML HELPERS
    // ========================================

    function element(tag, className, text) {
        const node = document.createElement(tag);

        if (className) {
            node.className = className;
        }

        if (text !== undefined) {
            node.textContent = text;
        }

        return node;
    }

    function button(className, text, action) {
        const node = element(
            'button',
            className,
            text
        );

        node.type = 'button';

        node.addEventListener('click', action);

        return node;
    }

    function isAuthenticated() {
        return Boolean(
            window.PeliculeroAuth?.isAuthenticated()
        );
    }

    function requireAuthentication() {
        if (isAuthenticated()) {
            return true;
        }

        window.PeliculeroAuth?.openLogin();

        return false;
    }

    // ========================================
    // PANEL MANAGEMENT
    // ========================================

    function cleanPanels() {
        for (const [panel] of panels) {
            if (!panel.isConnected) {
                panels.delete(panel);
            }
        }
    }

    function updateMoviePanels(movieId, state) {
        cleanPanels();

        for (const context of panels.values()) {
            if (context.movie.id === movieId) {
                context.state = state;
                context.loading = false;
                context.message = '';

                renderPanel(context);
            }
        }
    }

    function renderMoviePanels(movieId) {
        cleanPanels();

        for (const context of panels.values()) {
            if (context.movie.id === movieId) {
                renderPanel(context);
            }
        }
    }

    // ========================================
    // LOAD MOVIE STATUS
    // ========================================

    async function loadMovieStatus(context) {
        const version = sessionVersion;

        const requestId = ++context.requestId;

        context.message = '';

        if (!isAuthenticated()) {
            context.state = null;
            context.loading = false;

            renderPanel(context);

            return;
        }

        context.loading = true;

        renderPanel(context);

        try {
            const data = await libraryRequest(
                `/${context.movie.id}`
            );

            if (
                version !== sessionVersion ||
                requestId !== context.requestId
            ) {
                return;
            }

            context.state = data.movie;

        } catch (error) {
            if (
                version !== sessionVersion ||
                requestId !== context.requestId
            ) {
                return;
            }

            context.message = error.message;

        } finally {
            if (
                version === sessionVersion &&
                requestId === context.requestId
            ) {
                context.loading = false;

                renderPanel(context);
            }
        }
    }

    // ========================================
    // SAVE OR REMOVE MOVIE
    // ========================================

    async function performAction(
        context,
        method,
        suffix = '',
        body = null
    ) {
        if (!requireAuthentication()) {
            return;
        }

        const movieId = context.movie.id;

        if (pendingMovies.has(movieId)) {
            return;
        }

        const version = sessionVersion;

        pendingMovies.add(movieId);

        context.message = '';

        // Invalidate older status requests
        for (const item of panels.values()) {
            if (item.movie.id === movieId) {
                item.requestId++;
            }
        }

        renderMoviePanels(movieId);

        try {
            const data = await libraryRequest(
                `/${movieId}${suffix}`,
                method,
                body
            );

            if (version !== sessionVersion) {
                return;
            }

            if (method === 'PUT') {
                updateMoviePanels(
                    movieId,
                    data.movie
                );

            } else if (suffix === '/rating') {
                updateMoviePanels(movieId, {
                    ...context.state,
                    personal_rating: null
                });

            } else {
                updateMoviePanels(movieId, null);
            }

        } catch (error) {
            if (version !== sessionVersion) {
                return;
            }

            context.message = error.message;

            if (error.status === 401) {
                await window.PeliculeroAuth
                    ?.refreshSession();

                window.PeliculeroAuth?.openLogin();
            }

        } finally {
            pendingMovies.delete(movieId);

            renderMoviePanels(movieId);
        }
    }

    // ========================================
    // RENDER LIBRARY ACTIONS
    // ========================================

    function renderPanel(context) {
        const { panel, state, movie } = context;

        const isSaved =
            state?.status === 'watchlist';

        const isWatched =
            state?.status === 'watched';

        const rating =
            Number(state?.personal_rating) || 0;

        const busy =
            context.loading ||
            pendingMovies.has(movie.id);

        panel.replaceChildren();

        panel.setAttribute(
            'aria-busy',
            String(busy)
        );

        panel.appendChild(element(
            'p',
            'library-heading',
            'MI BIBLIOTECA'
        ));

        const actions = element(
            'div',
            'library-actions'
        );

        // Watchlist button
        const watchlistButton = button(
            `library-action ${isSaved ? 'active' : ''}`,
            isSaved
                ? '✓ En mi watchlist'
                : '+ Watchlist',
            () => {
                if (isSaved) {
                    performAction(context, 'DELETE');
                } else {
                    performAction(
                        context,
                        'PUT',
                        '',
                        { status: 'watchlist' }
                    );
                }
            }
        );

        // Avoid accidentally moving a watched movie
        // back to the watchlist
        watchlistButton.disabled = busy || isWatched;

        watchlistButton.setAttribute(
            'aria-pressed',
            String(isSaved)
        );

        // Watched button
        const watchedButton = button(
            `library-action ${isWatched ? 'active' : ''}`,
            isWatched
                ? '✓ Vista'
                : 'Marcar como vista',
            () => {
                performAction(
                    context,
                    'PUT',
                    '',
                    { status: 'watched' }
                );
            }
        );

        watchedButton.disabled = busy || isWatched;

        watchedButton.setAttribute(
            'aria-pressed',
            String(isWatched)
        );

        actions.append(
            watchlistButton,
            watchedButton
        );

        panel.appendChild(actions);

        // ========================================
        // PERSONAL RATING
        // ========================================

        const ratingSection = element(
            'div',
            'personal-rating-section'
        );

        ratingSection.appendChild(element(
            'p',
            'personal-rating-label',
            'Tu calificación'
        ));

        const stars = element(
            'div',
            'rating-stars'
        );

        stars.setAttribute('role', 'group');

        stars.setAttribute(
            'aria-label',
            'Calificación personal del 1 al 10'
        );

        for (let value = 1; value <= 10; value++) {

            const star = button(
                `rating-star ${value <= rating ? 'active' : ''
                }`,
                '★',
                () => {
                    performAction(
                        context,
                        'PUT',
                        '',
                        { rating: value }
                    );
                }
            );

            star.disabled = busy;

            star.title = `${value}/10`;

            star.setAttribute(
                'aria-label',
                `Calificar ${value} de 10`
            );

            star.setAttribute(
                'aria-pressed',
                String(value === rating)
            );

            star.addEventListener('mouseenter', () => {
                if (!busy) {
                    highlightStars(stars, value);
                }
            });

            stars.appendChild(star);
        }

        stars.addEventListener('mouseleave', () => {
            highlightStars(stars, rating);
        });

        ratingSection.append(
            stars,
            element(
                'p',
                'personal-rating-value',
                rating ? `${rating}/10` : 'Sin calificar'
            )
        );

        if (rating) {
            const removeRatingButton = button(
                'library-text-button',
                'Quitar calificación',
                () => performAction(
                    context,
                    'DELETE',
                    '/rating'
                )
            );

            removeRatingButton.disabled = busy;

            ratingSection.appendChild(
                removeRatingButton
            );
        }

        panel.appendChild(ratingSection);

        // Remove watched movie from library
        if (isWatched) {
            const removeButton = button(
                'library-text-button remove-library-button',
                'Eliminar de mi biblioteca',
                () => {
                    if (window.confirm(
                        '¿Eliminar esta película y su calificación de tu biblioteca?'
                    )) {
                        performAction(
                            context,
                            'DELETE'
                        );
                    }
                }
            );

            removeButton.disabled = busy;

            panel.appendChild(removeButton);
        }

        if (!isAuthenticated()) {
            panel.appendChild(element(
                'p',
                'library-hint',
                'Iniciá sesión para guardar y calificar películas.'
            ));
        }

        if (busy) {
            panel.appendChild(element(
                'p',
                'library-hint',
                'Actualizando biblioteca...'
            ));
        }

        if (context.message) {
            const message = element(
                'p',
                'library-error',
                context.message
            );

            message.setAttribute('role', 'alert');

            panel.appendChild(message);
        }
    }

    function highlightStars(container, value) {
        container.querySelectorAll('.rating-star')
            .forEach((star, index) => {
                star.classList.toggle(
                    'active',
                    index < value
                );
            });
    }

    // ========================================
    // CREATE LIBRARY PANEL
    // ========================================

    function createActions(movie) {
        cleanPanels();

        const panel = element(
            'section',
            'movie-library'
        );

        const context = {
            movie,
            panel,
            state: null,
            loading: false,
            message: '',
            requestId: 0
        };

        panels.set(panel, context);

        renderPanel(context);

        loadMovieStatus(context);

        return panel;
    }

    // ========================================
    // AUTHENTICATION CHANGES
    // ========================================

    document.addEventListener('auth:changed', () => {
        sessionVersion++;

        cleanPanels();

        for (const context of panels.values()) {
            context.state = null;

            loadMovieStatus(context);
        }
    });

    // Public interface
    window.PeliculeroLibrary = {
        createActions,
        refreshMovie(movieId) {
            cleanPanels();
            for (const context of panels.values()) {
                if (Number(context.movie.id) === Number(movieId)) {
                    loadMovieStatus(context);
                }
            }
        }
    };

})();