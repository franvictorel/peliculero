
(() => {

    const API_URL = '/api/library';
    const diaryStyles = document.createElement('link');
    diaryStyles.rel = 'stylesheet';
    diaryStyles.href = '/css/quick-diary.css';
    document.head.append(diaryStyles);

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

            window.dispatchEvent(
                new CustomEvent('library:changed', {
                    detail: { movieId }
                })
            );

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

    // ========================================
    // QUICK LIBRARY ACTIONS
    // ========================================

    function renderQuickPanel(context) {

        const { panel, state, movie } = context;

        const watched = state?.status === 'watched';
        const saved = state?.status === 'watchlist';
        const rating = Number(state?.personal_rating) || 0;

        const busy =
            context.loading ||
            pendingMovies.has(movie.id);

        panel.replaceChildren();
        panel.setAttribute('aria-busy', String(busy));

        const actions = element('div', 'quick-actions');

        const watchedButton = button(
            `quick-action ${watched ? 'is-watched' : ''}`,
            '',
            () => {

                if (watched) {

                    if (
                        rating &&
                        !window.confirm(
                            '¿Quitar la película de vistas y eliminar su calificación?'
                        )
                    ) {
                        return;
                    }

                    performAction(context, 'DELETE');

                } else {

                    performAction(
                        context, 'PUT', '',
                        { status: 'watched' }
                    );
                }
            }
        );

        watchedButton.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="1.7">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>
                <circle cx="12" cy="12" r="3"/>
            </svg>
        `;

        watchedButton.title = watched
            ? 'Desmarcar como vista'
            : 'Marcar como vista';

        watchedButton.setAttribute(
            'aria-label', watchedButton.title
        );

        watchedButton.setAttribute(
            'aria-pressed', String(watched)
        );

        watchedButton.disabled = busy;

        const watchlistButton = button(
            `quick-action ${saved ? 'is-saved' : ''}`,
            '',
            () => saved
                ? performAction(context, 'DELETE')
                : performAction(
                    context, 'PUT', '',
                    { status: 'watchlist' }
                )
        );

        watchlistButton.innerHTML = `
            <svg viewBox="0 0 24 24"
                 fill="${saved ? 'currentColor' : 'none'}"
                 stroke="currentColor" stroke-width="1.7">
                <path d="M6 3h12v18l-6-4-6 4Z"/>
            </svg>
        `;

        watchlistButton.title = saved
            ? 'Quitar de watchlist'
            : 'Agregar a watchlist';

        watchlistButton.setAttribute(
            'aria-label', watchlistButton.title
        );

        watchlistButton.setAttribute(
            'aria-pressed', String(saved)
        );

        watchlistButton.disabled = busy || watched;

        const ratingSelect = element(
            'select', 'quick-rating'
        );

        ratingSelect.setAttribute(
            'aria-label', 'Calificación personal'
        );

        ratingSelect.title = 'Calificar película';

        const placeholder = element(
            'option', '', '★ —'
        );

        placeholder.value = '';
        ratingSelect.append(placeholder);

        for (let value = 1; value <= 10; value++) {

            const option = element(
                'option', '', `★ ${value}/10`
            );

            option.value = String(value);
            ratingSelect.append(option);
        }

        if (rating) {

            const remove = element(
                'option', '', 'Quitar nota'
            );

            remove.value = 'remove';
            ratingSelect.append(remove);
        }

        ratingSelect.value = rating
            ? String(rating)
            : '';

        ratingSelect.disabled = busy;

        ratingSelect.addEventListener('change', () => {

            const value = ratingSelect.value;

            if (!requireAuthentication()) {
                renderQuickPanel(context);
                return;
            }

            if (value === 'remove') {

                performAction(
                    context, 'DELETE', '/rating'
                );

            } else if (value) {

                performAction(
                    context, 'PUT', '',
                    { rating: Number(value) }
                );

            } else {

                renderQuickPanel(context);
            }
        });

        actions.append(
            watchedButton,
            watchlistButton,
            ratingSelect
        );

        panel.append(actions);

        if (context.message) {

            const error = element(
                'p', 'quick-error', context.message
            );

            error.setAttribute('role', 'alert');
            panel.append(error);
        }
    }

    function createQuickActions(movie, initialState = null) {

        cleanPanels();

        const panel = element(
            'div', 'movie-quick-actions'
        );

        const context = {
            movie,
            panel,
            state: initialState,
            loading: false,
            message: '',
            requestId: 0,
            compact: true
        };

        panels.set(panel, context);

        renderPanel(context);

        return panel;
    }

    // Shared quick diary registration for full library panels.
    function openQuickDiary(context) {
        if (!requireAuthentication()) return;
        const existing = document.getElementById('movie-diary');
        if (existing) {
            existing.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }
        if (document.getElementById('quick-diary-dialog')) return;
        const { movie } = context;
        const account = window.PeliculeroAuth.getUser()?.id;
        const dialog = element('dialog', 'quick-diary-dialog');
        dialog.id = 'quick-diary-dialog';
        dialog.setAttribute('aria-labelledby', 'quick-diary-title');
        const form = element('form', 'quick-diary-form');
        const heading = element('h2', '', 'Registrar visualización');
        heading.id = 'quick-diary-title';
        const date = element('input', 'quick-diary-date');
        date.type = 'date'; date.required = true; date.min = '1000-01-01';
        const now = new Date();
        date.max = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
        date.value = date.max;
        const dateLabel = element('label', '', 'Fecha de visualización');
        dateLabel.append(date);
        let rating = null, busy = false;
        const ratingLabel = element('p', '', 'Sin calificación');
        const stars = element('div', 'quick-diary-stars');
        stars.setAttribute('role', 'group');
        stars.setAttribute('aria-label', 'Calificación de esta visualización');
        const personal = element('input'); personal.type = 'checkbox'; personal.checked = true;
        const rewatch = element('input'); rewatch.type = 'checkbox';
        rewatch.checked = context.state?.status === 'watched';
        function check(input, text) {
            const label = element('label', 'quick-diary-check');
            label.append(input, document.createTextNode(text)); return label;
        }
        function paint() {
            ratingLabel.textContent = rating ? `Calificación: ${rating}/10` : 'Sin calificación';
            personal.disabled = busy || !rating;
            [...stars.children].forEach((star, i) => {
                star.classList.toggle('active', i < rating);
                star.setAttribute('aria-pressed', String(i+1 === rating));
            });
        }
        for (let n=1;n<=10;n++) {
            const star = button('quick-diary-star', '★', () => { rating = rating === n ? null : n; paint(); });
            star.setAttribute('aria-label', `${n} de 10`); stars.append(star);
        }
        const clear = button('library-text-button', 'Quitar nota', () => { rating = null; paint(); });
        const status = element('p', 'quick-diary-status'); status.setAttribute('role', 'status');
        const cancel = button('library-action', 'Cancelar', () => dialog.close());
        const save = element('button', 'library-diary-button', 'Guardar visualización'); save.type = 'submit';
        const actions = element('div', 'quick-diary-actions'); actions.append(cancel, save);
        form.append(heading, element('p','quick-diary-movie',movie.title), dateLabel, ratingLabel, stars, clear,
            check(rewatch,'Ya había visto esta película'), check(personal,'Actualizar mi calificación personal'), status, actions);
        dialog.append(form); document.body.append(dialog); paint();
        function lock(value) {
            busy = value;
            for (const control of form.querySelectorAll('input, button')) control.disabled = value;
            paint(); save.textContent = value ? 'Guardando...' : 'Guardar visualización';
        }
        const authChanged = () => { if (!busy && window.PeliculeroAuth.getUser()?.id !== account) dialog.close(); };
        document.addEventListener('auth:changed', authChanged);
        dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
        dialog.addEventListener('close', () => {
            document.removeEventListener('auth:changed', authChanged); dialog.remove();
        }, { once: true });
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (busy || !form.reportValidity()) return;
            if (window.PeliculeroAuth.getUser()?.id !== account) { dialog.close(); return; }
            lock(true); status.textContent = '';
            try {
                const response = await fetch(`/api/diary/movie/${movie.id}`, {
                    method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'},
                    body:JSON.stringify({ viewedAt:date.value, rating, isRewatch:rewatch.checked,
                        updatePersonalRating:Boolean(rating && personal.checked),
                        timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' })
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    if (response.status === 401) {
                        dialog.close(); await window.PeliculeroAuth.refreshSession(); window.PeliculeroAuth.openLogin(); return;
                    }
                    throw new Error(data.message || data.error || 'No pudimos registrar la visualización.');
                }
                dialog.close(); window.PeliculeroLibrary.refreshMovie(movie.id);
            } catch (error) {
                status.textContent = error.message;
            } finally { lock(false); }
        });
        dialog.showModal(); date.focus();
    }

    function renderPanel(context) {
        if (context.compact) {
            return renderQuickPanel(context);
        }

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

        const diaryButton = button('library-diary-button', '+ Registrar en mi diario', () => openQuickDiary(context));
        diaryButton.disabled = busy;
        panel.appendChild(diaryButton);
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
        createQuickActions,
        refreshMovie(movieId) {
            window.dispatchEvent(new CustomEvent('library:changed', { detail: { movieId } }));
            cleanPanels();
            for (const context of panels.values()) {
                if (Number(context.movie.id) === Number(movieId)) {
                    loadMovieStatus(context);
                }
            }
        }
    };

})();

