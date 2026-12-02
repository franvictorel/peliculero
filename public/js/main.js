
const form = document.getElementById('recommendation-form');
const movieResult = document.getElementById('movie-result');

const submitButton =
    form.querySelector('button[type="submit"]');

const toggleFiltersButton =
    document.getElementById('toggle-filters');

const surpriseButton =
    document.getElementById('surprise-button');

let recommendations = [];
let argentineSuggestion = null;
let currentIndex = 0;
let isLoading = false;

// ========================================
// SEARCH EVENTS
// ========================================

form.addEventListener('submit', (event) => {
    event.preventDefault();

    const filters = new URLSearchParams(
        new FormData(form)
    );

    requestRecommendations(filters);
});

surpriseButton.addEventListener('click', () => {
    const filters = new URLSearchParams({
        surprise: 'true'
    });

    requestRecommendations(filters, true);
});

// ========================================
// REQUEST RECOMMENDATIONS
// ========================================

async function requestRecommendations(
    filters,
    surprise = false
) {
    if (isLoading) {
        return;
    }

    setLoading(true, surprise);

    movieResult.textContent =
        'Estamos buscando tu próxima película...';

    try {
        const response = await fetch(
            `/api/movies/recommendations?${filters}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || 'Error al buscar películas.'
            );
        }

        recommendations = data.recommendations || [];
        argentineSuggestion = data.argentineSuggestion;
        currentIndex = 0;

        activateResultsLayout();

        if (recommendations.length === 0) {
            setFiltersCollapsed(false);
        }

        renderRecommendations();

        window.scrollTo({
            top: 0,
            behavior: 'instant'
        });

    } catch (error) {
        recommendations = [];
        argentineSuggestion = null;
        currentIndex = 0;

        setFiltersCollapsed(false);

        movieResult.textContent =
            'No pudimos obtener las recomendaciones. ' +
            'Intentá nuevamente.';

        console.error(error.message);

    } finally {
        setLoading(false);
    }
}

// ========================================
// LOADING STATE
// ========================================

function setLoading(loading, surprise = false) {
    isLoading = loading;

    submitButton.disabled = loading;
    surpriseButton.disabled = loading;

    submitButton.textContent = loading && !surprise
        ? 'Buscando películas...'
        : 'Encontrar película';

    surpriseButton.textContent = loading && surprise
        ? 'Preparando sorpresa...'
        : '⤨ Sorprendeme';

    movieResult.setAttribute(
        'aria-busy',
        String(loading)
    );
}

// ========================================
// CREATE HTML ELEMENTS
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

// ========================================
// CAROUSEL NAVIGATION
// ========================================

function changeMovie(direction) {
    if (recommendations.length < 2) {
        return;
    }

    currentIndex = (
        currentIndex +
        direction +
        recommendations.length
    ) % recommendations.length;

    renderRecommendations();
}

function createArrow(direction) {
    const isPrevious = direction === -1;

    const arrow = createElement(
        'button',
        'carousel-arrow',
        isPrevious ? '‹' : '›'
    );

    arrow.type = 'button';

    arrow.setAttribute(
        'aria-label',
        isPrevious
            ? 'Película anterior'
            : 'Siguiente película'
    );

    arrow.disabled = recommendations.length < 2;

    arrow.addEventListener('click', () => {
        changeMovie(direction);

        const arrows = movieResult.querySelectorAll(
            '.carousel-arrow'
        );

        arrows[isPrevious ? 0 : 1]?.focus();
    });

    return arrow;
}

// ========================================
// MOVIE POSTER
// ========================================

function createPoster(movie) {

    const container = createElement(
        'a',
        'poster-container movie-poster-link'
    );

    container.href = `/movie.html?id=${movie.id}`;

    container.setAttribute(
        'aria-label',
        `Ver detalles de ${movie.title}`
    );

    container.title = `Ver detalles de ${movie.title}`;

    if (!movie.poster) {

        container.textContent = 'Sin póster disponible';

        return container;
    }

    const poster = createElement(
        'img',
        'movie-poster'
    );

    poster.alt = `Póster de ${movie.title}`;

    poster.addEventListener('error', () => {

        container.textContent = 'Sin póster disponible';
    });

    poster.src = movie.poster;

    container.appendChild(poster);

    return container;
}

// ========================================
// CAROUSEL INDICATORS
// ========================================

function createIndicators() {
    const indicators = createElement(
        'div',
        'movie-indicators'
    );

    recommendations.forEach((movie, index) => {
        const dot = createElement(
            'button',
            index === currentIndex
                ? 'dot active'
                : 'dot'
        );

        dot.type = 'button';

        dot.setAttribute(
            'aria-label',
            `Ver recomendación ${index + 1}`
        );

        dot.setAttribute(
            'aria-current',
            index === currentIndex
                ? 'true'
                : 'false'
        );

        dot.addEventListener('click', () => {
            currentIndex = index;

            renderRecommendations();

            movieResult.querySelectorAll('.dot')[index]
                ?.focus();
        });

        indicators.appendChild(dot);
    });

    return indicators;
}

// ========================================
// MOVIE CREDITS
// ========================================

function createCreditRow(label, names) {
    const row = createElement(
        'p',
        'credit-row'
    );

    row.append(
        createElement(
            'span',
            'credit-label',
            `${label}: `
        ),
        createElement(
            'span',
            'credit-names',
            names.join(', ')
        )
    );

    return row;
}

function createMovieCredits(movie) {
    const directors = movie.directors || [];
    const cast = movie.cast || [];

    if (!directors.length && !cast.length) {
        return null;
    }

    const credits = createElement(
        'div',
        'movie-credits'
    );

    if (directors.length) {
        credits.appendChild(
            createCreditRow(
                'Dirección',
                directors
            )
        );
    }

    if (cast.length) {
        credits.appendChild(
            createCreditRow(
                'Reparto',
                cast
            )
        );
    }

    return credits;
}

// ========================================
// MOVIE INFORMATION
// ========================================

function createMovieInfo(movie) {
    const info = createElement(
        'div',
        'movie-info'
    );

    // Main title
    const title = createElement(
        'h2',
        'movie-title'
    );

    const titleLink = createElement(
        'a',
        'movie-title-link',
        movie.title
    );

    titleLink.href = `/movie.html?id=${movie.id}`;

    title.appendChild(titleLink);

    info.appendChild(title);

    // Original title
    if (
        movie.originalTitle &&
        movie.originalTitle !== movie.title
    ) {
        info.appendChild(createElement(
            'p',
            'original-title',
            movie.originalTitle
        ));
    }

    // Year, runtime and genres
    const metadata = [
        movie.year,
        movie.runtime ? `${movie.runtime} min` : null,
        ...(movie.genres || [])
    ].filter(Boolean).join(' · ');

    if (metadata) {
        info.appendChild(createElement(
            'p',
            'movie-meta',
            metadata
        ));
    }

    // Production countries
    if (movie.countries?.length) {
        info.appendChild(createElement(
            'p',
            'movie-country',
            movie.countries.join(' · ')
        ));
    }

    // TMDB rating
    const hasRating =
        movie.voteCount > 0 &&
        movie.rating != null &&
        Number.isFinite(Number(movie.rating));

    const ratingText = hasRating
        ? `★ ${Number(movie.rating).toFixed(1)} / 10 · TMDB`
        : 'Sin calificaciones en TMDB';

    info.appendChild(createElement(
        'p',
        'movie-rating',
        ratingText
    ));

    // Argentine cinema label
    if (movie.isArgentine) {
        const label = createElement('p', 'national-label');

        const flag = createElement('img', 'country-flag');

        flag.src = 'https://flagcdn.com/ar.svg';
        flag.alt = 'Argentina';

        label.append(
            flag,
            createElement('span', null, 'Cine argentino')
        );

        info.appendChild(label);
    }

    // Director and main cast
    const credits = createMovieCredits(movie);

    if (credits) {
        info.appendChild(credits);
    }

    // Overview
    info.appendChild(createElement(
        'p',
        'movie-overview',
        movie.overview || 'Sin sinopsis disponible.'
    ));


    return info;
}

// ========================================
// RENDER RECOMMENDATIONS
// ========================================

function renderRecommendations() {
    movieResult.replaceChildren();

    if (recommendations.length === 0) {
        movieResult.appendChild(createElement(
            'p',
            'empty-message',
            'No encontramos películas con esos filtros. ' +
            'Probá ampliando tu búsqueda.'
        ));

    } else {
        const movie = recommendations[currentIndex];

        const counter = createElement(
            'p',
            'result-counter',
            `RECOMENDACIÓN ${currentIndex + 1} / ` +
            `${recommendations.length}`
        );

        const card = createElement(
            'article',
            'movie-card'
        );

        const carousel = createElement(
            'div',
            'poster-carousel'
        );

        carousel.append(
            createArrow(-1),
            createPoster(movie),
            createArrow(1)
        );

        card.append(
            counter,
            carousel,
            createIndicators()
        );

        if (window.PeliculeroLibrary) {
            card.appendChild(
                window.PeliculeroLibrary.createActions(movie)
            );
        }

        card.appendChild(createMovieInfo(movie));

        movieResult.appendChild(card);
    }

    if (argentineSuggestion) {
        renderArgentineSuggestion();
    }
}

// ========================================
// ARGENTINE SUGGESTION
// ========================================


function renderArgentineSuggestion() {
    const section = createElement(
        'section',
        'national-section'
    );

    const heading = createElement(
        'h3',
        'national-heading'
    );

    const flag = createElement('img', 'country-flag');

    flag.src = 'https://flagcdn.com/ar.svg';
    flag.alt = 'Argentina';

    heading.append(
        createElement('span', null, 'Una de nuestro cine'),
        flag
    );

    section.append(
        heading,
        createElement(
            'p',
            'national-description',
            'Una recomendación argentina adicional, ' +
            'que puede estar fuera de los filtros seleccionados.'
        ),
        createPoster(argentineSuggestion)
    );

    if (window.PeliculeroLibrary) {
        section.appendChild(
            window.PeliculeroLibrary.createActions(
                argentineSuggestion
            )
        );
    }

    section.appendChild(
        createMovieInfo(argentineSuggestion)
    );

    movieResult.appendChild(section);
}


// ========================================
// RESPONSIVE LAYOUT
// ========================================

function activateResultsLayout() {
    document.body.classList.add('has-results');
    setFiltersCollapsed(true);
}

function setFiltersCollapsed(collapsed) {
    document.body.classList.toggle(
        'filters-collapsed',
        collapsed
    );

    toggleFiltersButton.setAttribute(
        'aria-expanded',
        String(!collapsed)
    );

    toggleFiltersButton.textContent = collapsed
        ? 'Modificar filtros ▾'
        : 'Ocultar filtros ▴';
}

toggleFiltersButton.addEventListener('click', () => {
    const collapsed = document.body.classList.contains(
        'filters-collapsed'
    );

    setFiltersCollapsed(!collapsed);
});

// ========================================
// SURPRISE INFORMATION
// ========================================

const surpriseInfoToggle =
    document.getElementById('surprise-info-toggle');

const surpriseInfo =
    document.getElementById('surprise-info');

surpriseInfoToggle.addEventListener('click', () => {

    const isExpanded =
        surpriseInfoToggle.getAttribute(
            'aria-expanded'
        ) === 'true';

    surpriseInfoToggle.setAttribute(
        'aria-expanded',
        String(!isExpanded)
    );

    surpriseInfo.hidden = isExpanded;
});
