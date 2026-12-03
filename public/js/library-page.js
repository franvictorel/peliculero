
(() => {

    // ========================================
    // CONFIGURATION AND DOM ELEMENTS
    // ========================================

    const API_URL = '/api/library';

    const elements = {
        content: document.getElementById('library-content'),
        guest: document.getElementById('library-guest'),
        loading: document.getElementById('library-loading'),
        error: document.getElementById('library-error'),
        errorMessage: document.getElementById('library-error-message'),
        grid: document.getElementById('library-grid'),
        empty: document.getElementById('library-empty'),
        emptyTitle: document.getElementById('library-empty-title'),
        emptyDescription: document.getElementById('library-empty-description'),
        discoverLink: document.getElementById('library-discover-link'),
        movieCount: document.getElementById('library-movie-count'),
        watchlistCount: document.getElementById('watchlist-count'),
        watchedCount: document.getElementById('watched-count'),
        search: document.getElementById('library-search'),
        sort: document.getElementById('library-sort'),
        login: document.getElementById('library-login'),
        register: document.getElementById('library-register'),
        retry: document.getElementById('library-retry'),
        tabs: document.querySelectorAll('.library-tab')
    };

    // ========================================
    // APPLICATION STATE
    // ========================================

    const urlParams = new URLSearchParams(window.location.search);

    let currentStatus =
        urlParams.get('status') === 'watched'
            ? 'watched'
            : 'watchlist';

    const requestedUsername = urlParams.get('username');
    let owner = null;
    let canEdit = false;
    let movies = [];

    function renderOwner(profile) {
        const back = document.getElementById('library-back');
        const link = document.getElementById('library-owner');
        const heading = document.getElementById('library-heading');
        const subtitle = document.getElementById('library-subtitle');
        const eyebrow = document.getElementById('library-eyebrow');
        link.hidden = !profile;
        const name = profile?.display_name || profile?.username;
        const profileUrl = profile ? `/profile.html?username=${encodeURIComponent(profile.username)}` : '/';
        back.href = profileUrl;
        back.textContent = profile ? (canEdit ? '← Volver a mi perfil' : `← Volver al perfil de ${name}`) : '← Volver a las recomendaciones';
        if (profile) {
            link.href = profileUrl;
            document.getElementById('library-owner-avatar').textContent = name.charAt(0).toUpperCase();
            document.getElementById('library-owner-name').textContent = name;
            document.getElementById('library-owner-username').textContent = `@${profile.username}`;
        }
        heading.replaceChildren(document.createTextNode(profile && !canEdit ? `Biblioteca de ${name}` : 'Mi biblioteca'), createElement('span', '', '.'));
        eyebrow.textContent = profile && !canEdit ? 'SU HISTORIA CON EL CINE' : 'TU HISTORIA CON EL CINE';
        subtitle.textContent = profile && !canEdit ? 'Descubrí las películas que quiere ver y las que ya vio.' : 'Las películas que querés ver y las que ya forman parte de tu historia.';
        document.title = `${heading.textContent} | Peliculero`;
    }

    function movieLink(movie) {
        const params = new URLSearchParams({id: movie.tmdb_id, from: 'library', status: currentStatus});
        if (requestedUsername !== null) params.set('username', requestedUsername);
        return `/movie.html?${params}`;
    }
    let requestVersion = 0;

    const pendingMovies = new Set();

    // ========================================
    // API REQUESTS
    // ========================================

    async function libraryRequest(path = '', method = 'GET', body = null) {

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

        const response = await fetch(`${API_URL}${path}`, options);

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {

            const error = new Error(
                data.message || 'No pudimos completar la operación.'
            );

            error.status = response.status;

            throw error;
        }

        return data;
    }

    // ========================================
    // PAGE STATES
    // ========================================

    function showState(state) {

        elements.content.hidden = state !== 'content';
        elements.guest.hidden = state !== 'guest';
        elements.loading.hidden = state !== 'loading';
        elements.error.hidden = state !== 'error';
    }

    function showError(message) {

        elements.errorMessage.textContent = message;

        showState('error');
    }

    // ========================================
    // LOAD PERSONAL LIBRARY
    // ========================================

    async function loadLibrary() {

        const version = ++requestVersion;

        movies = [];
        elements.grid.replaceChildren();

        owner = null;
        canEdit = false;
        renderOwner(null);
        const user = window.PeliculeroAuth.getUser();
        if (requestedUsername === null && !user) {

            showState('guest');

            return;
        }

        showState('loading');

        try {

            const username = requestedUsername ?? user.username;
            const response = await fetch(`/api/profiles/${encodeURIComponent(username)}/library`, {credentials: 'same-origin'});
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'No pudimos cargar la biblioteca.');
            if (!data.profile || !Array.isArray(data.movies)) throw new Error('Respuesta de biblioteca inválida.');

            if (version !== requestVersion) {
                return;
            }

            owner = data.profile;
            canEdit = Boolean(user && Number(user.id) === Number(owner.id));
            renderOwner(owner);
            movies = Array.isArray(data.movies)
                ? data.movies
                : [];

            updateCounts();
            updateTabs();
            renderMovies();

            showState('content');

        } catch (error) {

            if (version !== requestVersion) {
                return;
            }

            if (error.status === 401) {

                await window.PeliculeroAuth.refreshSession();

                return;
            }

            showError(error.message);
        }
    }

    // ========================================
    // LIBRARY TABS
    // ========================================

    function updateTabs() {

        elements.tabs.forEach(tab => {

            const isActive =
                tab.dataset.status === currentStatus;

            tab.classList.toggle('active', isActive);

            tab.setAttribute(
                'aria-pressed',
                String(isActive)
            );
        });

        const ratingOptions =
            elements.sort.querySelectorAll('[data-watched-only]');

        ratingOptions.forEach(option => {

            const available = currentStatus === 'watched';

            option.hidden = !available;
            option.disabled = !available;
        });

        if (
            currentStatus === 'watchlist' &&
            elements.sort.value.startsWith('rating-')
        ) {
            elements.sort.value = 'recent';
        }
    }

    function changeStatus(status, updateHistory = true) {

        if (!['watchlist', 'watched'].includes(status)) {
            return;
        }

        currentStatus = status;

        elements.search.value = '';

        if (updateHistory) {

            const url = new URL(window.location.href);

            url.searchParams.set('status', status);

            window.history.pushState({}, '', url);
        }

        updateTabs();
        renderMovies();
    }

    // ========================================
    // MOVIE COUNTERS
    // ========================================

    function updateCounts() {

        const watchlistCount = movies.filter(
            movie => movie.status === 'watchlist'
        ).length;

        const watchedCount = movies.filter(
            movie => movie.status === 'watched'
        ).length;

        elements.watchlistCount.textContent = watchlistCount;
        elements.watchedCount.textContent = watchedCount;
    }

    function movieCountText(count) {

        return count === 1
            ? '1 película'
            : `${count} películas`;
    }

    // ========================================
    // SEARCH AND SORT
    // ========================================

    function normalizeText(value) {

        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function getMovieDate(movie) {

        const date = currentStatus === 'watched'
            ? movie.watched_at || movie.created_at
            : movie.created_at;

        return Date.parse(date) || 0;
    }

    function compareRatings(a, b, descending) {

        const ratingA = a.personal_rating;
        const ratingB = b.personal_rating;

        // Unrated movies always appear last.

        if (ratingA == null && ratingB == null) return 0;
        if (ratingA == null) return 1;
        if (ratingB == null) return -1;

        return descending
            ? Number(ratingB) - Number(ratingA)
            : Number(ratingA) - Number(ratingB);
    }

    function getVisibleMovies() {

        const search = normalizeText(elements.search.value);

        const filteredMovies = movies.filter(movie => {

            if (movie.status !== currentStatus) {
                return false;
            }

            if (!search) {
                return true;
            }

            const title = normalizeText(movie.title);

            const originalTitle =
                normalizeText(movie.original_title);

            return title.includes(search) ||
                originalTitle.includes(search);
        });

        const sort = elements.sort.value;

        filteredMovies.sort((a, b) => {

            switch (sort) {

                case 'oldest':
                    return getMovieDate(a) - getMovieDate(b);

                case 'title-asc':
                    return a.title.localeCompare(b.title, 'es');

                case 'title-desc':
                    return b.title.localeCompare(a.title, 'es');

                case 'year-desc':
                    if (a.release_year == null) {
                        return b.release_year == null ? 0 : 1;
                    }

                    if (b.release_year == null) return -1;

                    return b.release_year - a.release_year;

                case 'year-asc':
                    if (a.release_year == null) {
                        return b.release_year == null ? 0 : 1;
                    }

                    if (b.release_year == null) return -1;

                    return a.release_year - b.release_year;

                case 'rating-desc':
                    return compareRatings(a, b, true);

                case 'rating-asc':
                    return compareRatings(a, b, false);

                case 'recent':
                default:
                    return getMovieDate(b) - getMovieDate(a);
            }
        });

        return filteredMovies;
    }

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

    function createButton(text, className, action) {

        const button = createElement(
            'button',
            className,
            text
        );

        button.type = 'button';

        button.addEventListener('click', action);

        return button;
    }

    function formatDate(value) {

        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return new Intl.DateTimeFormat('es-AR', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        }).format(date);
    }

    // ========================================
    // MOVIE POSTER
    // ========================================

    function createPoster(movie) {

        const wrapper = createElement(
            'a',
            'library-poster-wrapper library-poster-link'
        );

        wrapper.href = movieLink(movie);

        wrapper.setAttribute(
            'aria-label',
            `Ver detalles de ${movie.title}`
        );

        wrapper.title = `Ver detalles de ${movie.title}`;

        function showPlaceholder() {

            wrapper.replaceChildren(
                createElement(
                    'span',
                    'library-poster-placeholder',
                    'Póster no disponible'
                )
            );
        }

        if (!movie.poster_path) {

            showPlaceholder();

            return wrapper;
        }

        const image = createElement(
            'img',
            'library-movie-poster'
        );

        image.alt = `Póster de ${movie.title}`;
        image.loading = 'lazy';

        image.addEventListener(
            'error',
            showPlaceholder,
            { once: true }
        );

        image.src = movie.poster_path.startsWith('/')
            ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
            : movie.poster_path;

        wrapper.appendChild(image);

        return wrapper;
    }

    // ========================================
    // MOVIE ACTIONS
    // ========================================

    async function performMovieAction(
        movie,
        method,
        body,
        card,
        suffix = ''
    ) {

        if (!canEdit) return;
        const movieId = movie.tmdb_id;

        if (pendingMovies.has(movieId)) {
            return;
        }

        const version = requestVersion;

        pendingMovies.add(movieId);

        renderMovies();

        try {

            const data = await libraryRequest(
                `/${movieId}${suffix}`,
                method,
                body
            );

            if (version !== requestVersion) {
                return;
            }

            if (method === 'DELETE' && suffix === '/rating') {

                movies = movies.map(item => {

                    if (item.tmdb_id !== movieId) {
                        return item;
                    }

                    return {
                        ...item,
                        personal_rating: null
                    };
                });

            } else if (method === 'DELETE') {

                movies = movies.filter(
                    item => item.tmdb_id !== movieId
                );

            } else if (method === 'PUT') {

                movies = movies.map(item => {

                    if (item.tmdb_id !== movieId) {
                        return item;
                    }

                    return {
                        ...item,
                        ...data.movie
                    };
                });
            }

            updateCounts();

        } catch (error) {

            if (version !== requestVersion) {
                return;
            }

            if (error.status === 401) {

                await window.PeliculeroAuth.refreshSession();

                return;
            }

            window.alert(error.message);

        } finally {

            if (version === requestVersion) {

                pendingMovies.delete(movieId);

                renderMovies();
            }
        }
    }

    function createRatingControl(movie, card) {

        const section = createElement(
            'div',
            'library-rating-control'
        );

        const currentRating = Number(movie.personal_rating) || 0;

        const label = createElement(
            'p',
            'library-rating-label',
            'Tu calificación'
        );

        const stars = createElement(
            'div',
            'library-rating-stars'
        );

        stars.setAttribute('role', 'group');

        stars.setAttribute(
            'aria-label',
            `Calificar ${movie.title}`
        );

        function highlightStars(rating) {

            stars.querySelectorAll('button').forEach(star => {

                const value = Number(star.dataset.rating);

                star.classList.toggle(
                    'active',
                    value <= rating
                );
            });
        }

        for (let value = 1; value <= 10; value++) {

            const star = createButton(
                '★',
                'library-rating-star',
                () => performMovieAction(
                    movie,
                    'PUT',
                    { rating: value },
                    card
                )
            );

            star.dataset.rating = value;

            star.title = `${value}/10`;

            star.setAttribute(
                'aria-label',
                `Calificar con ${value} de 10`
            );

            star.setAttribute(
                'aria-pressed',
                String(value === currentRating)
            );

            star.disabled = pendingMovies.has(movie.tmdb_id);

            star.addEventListener('mouseenter', () => {

                if (!star.disabled) {
                    highlightStars(value);
                }
            });

            stars.appendChild(star);
        }

        stars.addEventListener('mouseleave', () => {
            highlightStars(currentRating);
        });

        highlightStars(currentRating);

        const ratingText = createElement(
            'p',
            'library-rating-value',
            currentRating
                ? `${currentRating}/10`
                : 'Sin calificar'
        );

        section.append(
            label,
            stars,
            ratingText
        );

        if (currentRating > 0) {

            const removeRatingButton = createButton(
                'Quitar calificación',
                'library-remove-rating',
                () => performMovieAction(
                    movie,
                    'DELETE',
                    null,
                    card,
                    '/rating'
                )
            );

            removeRatingButton.disabled =
                pendingMovies.has(movie.tmdb_id);

            section.appendChild(removeRatingButton);
        }

        return section;
    }

    // ========================================
    // MOVIE CARDS
    // ========================================

    function createMovieCard(movie) {

        const card = createElement(
            'article',
            'library-movie-card'
        );

        card.dataset.movieId = movie.tmdb_id;

        const info = createElement(
            'div',
            'library-card-info'
        );

        const title = createElement(
            'h3',
            'library-card-title'
        );

        const titleLink = createElement(
            'a',
            'library-title-link',
            movie.title
        );

        titleLink.href = movieLink(movie);

        title.appendChild(titleLink);

        const year = createElement(
            'p',
            'library-card-year',
            movie.release_year || 'Año desconocido'
        );

        info.append(title, year);


        const date = formatDate(
            movie.status === 'watched'
                ? movie.watched_at
                : movie.created_at
        );

        if (date) {

            const dateLabel = movie.status === 'watched'
                ? `Vista el ${date}`
                : `Agregada el ${date}`;

            info.appendChild(
                createElement(
                    'p',
                    'library-card-date',
                    dateLabel
                )
            );
        }

        if (!canEdit) {
            if (movie.status === 'watched') {
                const rating = movie.personal_rating;
                info.appendChild(createElement('p', rating == null ? 'library-card-unrated' : 'library-card-rating', rating == null ? 'Sin calificar' : `★ ${rating}/10`));
            }
            card.append(createPoster(movie), info);
            return card;
        }

        const actions = createElement(
            'div',
            'library-card-actions' 
        );

        if (movie.status === 'watchlist') {

            const watchedButton = createButton(
                '✓ Marcar como vista',
                'library-card-button',
                () => performMovieAction(
                    movie,
                    'PUT',
                    { status: 'watched' },
                    card
                )
            );

            actions.appendChild(watchedButton);
        }

        const removeButton = createButton(
            'Eliminar',
            'library-card-button remove-button',
            () => {

                const confirmed = window.confirm(
                    `¿Querés eliminar "${movie.title}" de tu biblioteca?`
                );

                if (confirmed) {

                    performMovieAction(
                        movie,
                        'DELETE',
                        null,
                        card
                    );
                }
            }
        );

        actions.appendChild(removeButton);

        if (pendingMovies.has(movie.tmdb_id)) {

            actions.querySelectorAll('button').forEach(button => {
                button.disabled = true;
            });
        }

        info.appendChild(
            createRatingControl(movie, card)
        );

        info.appendChild(actions);

        card.append(
            createPoster(movie),
            info
        );

        return card;
    }

    // ========================================
    // EMPTY STATES
    // ========================================

    function renderEmptyState() {

        const hasSearch =
            elements.search.value.trim().length > 0;

        const hasMovies = movies.some(
            movie => movie.status === currentStatus
        );

        elements.discoverLink.hidden = false;

        if (hasSearch && hasMovies) {

            elements.emptyTitle.textContent =
                'No encontramos esa película.';

            elements.emptyDescription.textContent =
                'Probá buscando con otro título.';

            elements.discoverLink.hidden = true;

        } else if (!canEdit) {
            elements.emptyTitle.textContent = 'Todavía no hay películas.';
            elements.emptyDescription.textContent = currentStatus === 'watchlist' ? 'Este usuario todavía no agregó películas a su watchlist.' : 'Este usuario todavía no registró películas vistas.';
            elements.discoverLink.hidden = true;
        } else if (currentStatus === 'watchlist') {

            elements.emptyTitle.textContent =
                'Tu próxima película te espera.';

            elements.emptyDescription.textContent =
                'Agregá películas a tu watchlist y encontralas acá cuando quieras verlas.';

        } else {

            elements.emptyTitle.textContent =
                'Cada película cuenta una historia.';

            elements.emptyDescription.textContent =
                'Registrá las películas que viste y empezá a construir tu historial cinematográfico.';
        }

        elements.empty.hidden = false;
    }

    // ========================================
    // RENDER LIBRARY
    // ========================================

    function renderMovies() {

        const visibleMovies = getVisibleMovies();

        elements.grid.replaceChildren();

        elements.movieCount.textContent =
            movieCountText(visibleMovies.length);

        if (visibleMovies.length === 0) {

            renderEmptyState();

            return;
        }

        elements.empty.hidden = true;

        const fragment = document.createDocumentFragment();

        visibleMovies.forEach(movie => {

            fragment.appendChild(
                createMovieCard(movie)
            );
        });

        elements.grid.appendChild(fragment);
    }

    // ========================================
    // EVENT LISTENERS
    // ========================================

    elements.tabs.forEach(tab => {

        tab.addEventListener('click', () => {

            if (tab.dataset.status !== currentStatus) {
                changeStatus(tab.dataset.status);
            }
        });
    });

    elements.search.addEventListener(
        'input',
        renderMovies
    );

    elements.sort.addEventListener(
        'change',
        renderMovies
    );

    elements.login.addEventListener('click', () => {

        window.PeliculeroAuth.openLogin();
    });

    elements.register.addEventListener('click', () => {

        window.PeliculeroAuth.openRegister();
    });

    elements.retry.addEventListener(
        'click',
        loadLibrary
    );

    window.addEventListener('popstate', () => {

        const params =
            new URLSearchParams(window.location.search);

        const status = params.get('status') === 'watched'
            ? 'watched'
            : 'watchlist';

        changeStatus(status, false);
    });

    document.addEventListener('auth:changed', () => {

        pendingMovies.clear();

        elements.search.value = '';

        loadLibrary();
    });

    // ========================================
    // INITIALIZATION
    // ========================================

    updateTabs();

    if (requestedUsername !== null || window.PeliculeroAuth.isAuthenticated()) {

        loadLibrary();

    } else if (
        !document.getElementById('guest-navigation').hidden
    ) {

        showState('guest');
    }

})();
