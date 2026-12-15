(() => {

    const API_URL = '/api/movies/details';

    const elements = {
        back: document.getElementById('movie-back'),
        details: document.getElementById('movie-details'),
        poster: document.getElementById('movie-page-poster'),
        library: document.getElementById('movie-page-library'),
        genres: document.getElementById('movie-page-genres'),
        title: document.getElementById('movie-page-title'),
        originalTitle: document.getElementById('movie-page-original-title'),
        metadata: document.getElementById('movie-page-metadata'),
        rating: document.getElementById('movie-page-rating'),
        national: document.getElementById('movie-page-national'),
        directors: document.getElementById('movie-page-directors'),
        cast: document.getElementById('movie-page-cast'),
        overview: document.getElementById('movie-page-overview'),
        loading: document.getElementById('movie-page-loading'),
        error: document.getElementById('movie-page-error'),
        errorMessage: document.getElementById('movie-page-error-message'),
        retry: document.getElementById('movie-page-retry')
    };

    const params = new URLSearchParams(
        window.location.search
    );

    const movieId = params.get('id');

    let isLoading = false;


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

        elements.details.hidden = state !== 'details';
        elements.loading.hidden = state !== 'loading';
        elements.error.hidden = state !== 'error';
    }

    function showError(message, retryable = true) {

        elements.errorMessage.textContent = message;

        elements.retry.hidden = !retryable;

        showState('error');
    }


    // ========================================
    // MOVIE ID VALIDATION
    // ========================================

    function isValidMovieId(id) {

        if (!id || !/^\d+$/.test(id)) {
            return false;
        }

        const number = Number(id);

        return Number.isSafeInteger(number)
            && number > 0
            && number <= 4294967295;
    }


    // ========================================
    // POSTER
    // ========================================

    function renderPoster(movie) {

        elements.poster.replaceChildren();

        function showPlaceholder() {

            elements.poster.replaceChildren(
                createElement(
                    'span',
                    'movie-page-poster-placeholder',
                    'Póster no disponible'
                )
            );
        }

        if (!movie.poster) {

            showPlaceholder();

            return;
        }

        const image = createElement('img');

        image.alt = `Póster de ${movie.title}`;

        image.addEventListener(
            'error',
            showPlaceholder,
            { once: true }
        );

        image.src = movie.poster;

        elements.poster.appendChild(image);
    }


    // ========================================
    // METADATA
    // ========================================

    function renderMetadata(movie) {

        elements.metadata.replaceChildren();

        const metadata = [];

        if (movie.year) {
            metadata.push(movie.year);
        }

        if (movie.runtime > 0) {
            metadata.push(`${movie.runtime} min`);
        }

        if (movie.countries?.length) {
            metadata.push(movie.countries.join(', '));
        }

        metadata.forEach((value, index) => {

            if (index > 0) {

                elements.metadata.appendChild(
                    createElement(
                        'span',
                        'movie-page-meta-separator',
                        '·'
                    )
                );
            }

            elements.metadata.appendChild(
                createElement('span', '', value)
            );
        });

        elements.metadata.hidden =
            metadata.length === 0;
    }


    // ========================================
    // TMDB RATING
    // ========================================

    function renderRating(movie) {

        elements.rating.replaceChildren();

        if (
            movie.voteCount > 0 &&
            Number.isFinite(movie.rating)
        ) {

            const value = createElement(
                'span',
                'movie-page-rating-value',
                `★ ${movie.rating.toFixed(1)}`
            );

            const votes = new Intl.NumberFormat(
                'es-AR'
            ).format(movie.voteCount);

            const info = createElement(
                'span',
                'movie-page-rating-info',
                `/ 10 · TMDB · ${votes} votos`
            );

            elements.rating.append(value, info);

        } else {

            elements.rating.appendChild(
                createElement(
                    'span',
                    'movie-page-rating-info',
                    'Todavía no tiene calificaciones en TMDB.'
                )
            );
        }
    }


    // ========================================
    // MOVIE DETAILS
    // ========================================

    function renderPeople(container, names, credits, role) {
        container.replaceChildren();
        if (!names?.length) {
            container.textContent = 'Información no disponible.';
            return;
        }
        names.forEach((name, index) => {
            if (index) container.append(document.createTextNode(', '));
            const matches = (credits || []).filter(person =>
                person.role === role && person.name === name && isValidMovieId(String(person.id))
            );
            if (matches.length !== 1) {
                container.append(document.createTextNode(name));
                return;
            }
            const link = createElement('a', 'movie-person-link', name);
            link.href = `/person.html?id=${matches[0].id}`;
            container.append(link);
        });
    }

    function renderMovie(movie) {

        document.title = `${movie.title} | Peliculero`;

        elements.title.textContent = movie.title;

        const hasOriginalTitle =
            movie.originalTitle &&
            movie.originalTitle !== movie.title;

        elements.originalTitle.hidden =
            !hasOriginalTitle;

        elements.originalTitle.textContent =
            hasOriginalTitle
                ? movie.originalTitle
                : '';

        elements.genres.textContent =
            movie.genres?.join(' · ') || '';

        elements.genres.hidden =
            !movie.genres?.length;

        renderPeople(elements.directors, movie.directors, movie.metadata?.credits, 'director');
        renderPeople(elements.cast, movie.cast, movie.metadata?.credits, 'actor');

        elements.overview.textContent =
            movie.overview
            || 'No hay una sinopsis disponible.';

        elements.national.hidden =
            !movie.isArgentine;

        renderPoster(movie);

        renderMetadata(movie);

        renderRating(movie);


        // Reuse the personal library component

        elements.library.replaceChildren();

        if (window.PeliculeroLibrary) {

            elements.library.appendChild(
                window.PeliculeroLibrary.createActions(movie)
            );
        }

        showState('details');
        window.PeliculeroReviews?.mount(movie);
        window.PeliculeroDiary?.mount(movie);
        window.PeliculeroCommunityRating?.mount(movie);
    }


    // ========================================
    // LOAD MOVIE
    // ========================================

    async function loadMovie() {

        if (isLoading) {
            return;
        }

        if (!isValidMovieId(movieId)) {

            showError(
                'El identificador de la película no es válido.',
                false
            );

            return;
        }

        isLoading = true;

        showState('loading');

        try {

            const response = await fetch(
                `${API_URL}/${Number(movieId)}`
            );

            const data = await response.json();

            if (response.status === 404) {

                showError(
                    'Esta película no existe o ya no está disponible.',
                    false
                );

                return;
            }

            if (!response.ok) {

                throw new Error(
                    data.error ||
                    'No pudimos obtener los detalles.'
                );
            }

            if (!data.movie) {

                throw new Error(
                    'La información recibida no es válida.'
                );
            }

            renderMovie(data.movie);

        } catch (error) {

            showError(error.message);

        } finally {

            isLoading = false;
        }
    }


    // ========================================
    // NAVIGATION
    // ========================================

    function configureBackLink() {
        if (params.get('from') === 'library') {
            const backParams = new URLSearchParams({status: params.get('status') === 'watched' ? 'watched' : 'watchlist'});
            const username = params.get('username');
            if (username !== null) backParams.set('username', username);
            elements.back.href = `/library.html?${backParams}`;
            elements.back.textContent = '← Volver a la biblioteca';
            return;
        }

        if (!document.referrer) {

            elements.back.textContent =
                '← Volver al inicio';

            return;
        }

        try {

            const previousUrl = new URL(
                document.referrer
            );

            if (
                previousUrl.origin !==
                window.location.origin
            ) {
                return;
            }

            if (previousUrl.pathname === '/search.html') {

                elements.back.href =
                    previousUrl.pathname +
                    previousUrl.search;

                elements.back.textContent =
                    '← Volver a los resultados';

            } else if (
                previousUrl.pathname === '/library.html'
            ) {

                elements.back.href =
                    previousUrl.pathname +
                    previousUrl.search;

                elements.back.textContent =
                    '← Volver a la biblioteca';

            } else if (previousUrl.pathname === '/person.html') {
                elements.back.href = previousUrl.pathname + previousUrl.search;
                elements.back.textContent = '← Volver al artista';
            } else if (previousUrl.pathname === '/profile.html') {
                elements.back.href = previousUrl.pathname + previousUrl.search;
                elements.back.textContent = '← Volver al perfil';
            } else if (
                previousUrl.pathname === '/'
                || previousUrl.pathname === '/index.html'
            ) {

                elements.back.href = '/';

                elements.back.textContent =
                    '← Volver a las recomendaciones';
            }

        } catch {

            elements.back.href = '/';
        }
    }


    // ========================================
    // INITIALIZATION
    // ========================================

    elements.retry.addEventListener(
        'click',
        loadMovie
    );

    configureBackLink();

    loadMovie();

})();