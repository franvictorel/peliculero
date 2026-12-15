(() => {

    // =========================
    // DOM ELEMENTS
    // =========================

    const $ = id => document.getElementById(id);

    const content = $('profile-content');
    const loading = $('profile-loading');
    const errorSection = $('profile-error');

    const editProfileButton = $('edit-profile-button');
    const editFavoritesButton = $('edit-favorites-button');

    const profileModal = $('edit-profile-modal');
    const favoritesModal = $('edit-favorites-modal');

    const profileForm = $('edit-profile-form');
    const displayNameInput = $('edit-display-name');
    const bioInput = $('edit-bio');

    const saveProfileButton = $('save-profile-button');
    const saveFavoritesButton = $('save-favorites-button');

    const favoriteSelection = $('favorite-selection');
    const favoriteSearchInput = $('favorite-search-input');
    const favoriteSearchResults = $('favorite-search-results');


    // =========================
    // STATE
    // =========================

    const MAX_FAVORITES = 4;

    const params = new URLSearchParams(window.location.search);
    const username = params.get('username');

    let profileData = null;
    let selectedFavorites = [];
    let searchMovies = [];

    let searchTimer = null;
    let searchController = null;

    let savingProfile = false;
    let savingFavorites = false;


    // =========================
    // API
    // =========================

    async function apiRequest(url, method = 'GET', body, signal) {

        const options = {
            method,
            credentials: 'same-origin',
            signal
        };

        if (body !== undefined) {

            options.headers = {
                'Content-Type': 'application/json'
            };

            options.body = JSON.stringify(body);
        }

        const response = await fetch(url, options);

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {

            const error = new Error(
                data.message || 'No se pudo completar la solicitud.'
            );

            error.status = response.status;

            throw error;
        }

        return data;
    }


    // =========================
    // HELPERS
    // =========================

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

    function isOwnProfile() {

        const user = window.PeliculeroAuth.getUser();

        return Boolean(
            user &&
            profileData &&
            user.id === profileData.profile.id
        );
    }

    function formatDate(value, options) {

        if (!value) {
            return '';
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return date.toLocaleDateString('es-AR', options);
    }

    function showMessage(id, message = '') {

        const element = $(id);

        element.textContent = message;
        element.hidden = !message;
    }

    function normalizeMovie(movie) {

        return {
            id: Number(movie.tmdb_id ?? movie.id),
            title: movie.title,
            year: movie.release_year ?? movie.year,
            poster: movie.poster_path ?? movie.poster
        };
    }


    // =========================
    // LOAD PROFILE
    // =========================

    async function loadProfile() {

        loading.hidden = false;
        content.hidden = true;
        errorSection.hidden = true;

        try {

            if (!username) {
                throw new Error('No se indicó un nombre de usuario.');
            }

            profileData = await apiRequest(
                `/api/profiles/${encodeURIComponent(username)}`
            );

            renderProfile();

            content.hidden = false;

        } catch (error) {

            profileData = null;

            $('profile-error-message').textContent =
                error.message;

            errorSection.hidden = false;

        } finally {

            loading.hidden = true;
        }
    }


    // =========================
    // RENDER PROFILE
    // =========================

    let reviewsMounted = false;
    function selectProfileTab(showReviews) {
        $('profile-activity-tab').setAttribute('aria-pressed', String(!showReviews));
        $('profile-reviews-tab').setAttribute('aria-pressed', String(showReviews));
        $('profile-activity-panel').hidden = showReviews;
        $('profile-reviews').hidden = !showReviews;
        if (showReviews && profileData && !reviewsMounted) {
            reviewsMounted = true;
            window.PeliculeroReviews.mountProfile(profileData.profile.username);
        }
    }
    $('profile-activity-tab').addEventListener('click', () => selectProfileTab(false));
    $('profile-reviews-tab').addEventListener('click', () => selectProfileTab(true));

    function renderProfile() {

        const { profile, stats } = profileData;

        const isPremium = profile.isPremium === true;
        const avatar = $('profile-avatar');
        const header = avatar.closest('.profile-header');

        header.classList.toggle('is-premium', isPremium);

        const previousCrown = header.querySelector('.profile-premium-crown');

        if (previousCrown) {
            previousCrown.remove();
        }

        if (isPremium) {
            const crown = createElement('span', 'profile-premium-crown');

            crown.title = 'Miembro de Peliculero+';
            crown.setAttribute('role', 'img');
            crown.setAttribute('aria-label', 'Miembro de Peliculero+');

            crown.innerHTML = `
                <svg viewBox="0 0 24 24" fill="currentColor"
                    aria-hidden="true">
                    <path d="M2 5l5 5 5-8 5 8 5-5-3 13H5L2 5z"/>
                    <rect x="5" y="20" width="14" height="2" rx="1"/>
                </svg>
            `;

            avatar.insertAdjacentElement('afterend', crown);
        }

        const displayName =
            profile.display_name || profile.username;

        $('profile-avatar').textContent =
            displayName.charAt(0).toUpperCase();

        $('profile-display-name').textContent = displayName;

        $('profile-username').textContent =
            `@${profile.username}`;

        $('profile-bio').textContent = profile.bio || '';

        $('profile-bio').hidden = !profile.bio;

        $('profile-member-since').textContent =
            'Miembro desde ' + formatDate(
                profile.created_at,
                {
                    month: 'long',
                    year: 'numeric'
                }
            );

        $('profile-watched-count').textContent =
            stats.watched_count;

        $('profile-watchlist-count').textContent =
            stats.watchlist_count;

        $('profile-followers-count').textContent = stats.followers_count;
        $('profile-following-count').textContent = stats.following_count;
        updateLibraryLinks();

        $('profile-average-rating').textContent =
            stats.average_rating === null
                ? '—'
                : Number(stats.average_rating).toFixed(1);

        document.title =
            `${displayName} | Peliculero`;

        updatePermissions();
        renderFavorites();
        if (!diaryStarted) loadDiary(true);
    }

    function updatePermissions() {

        const owner = isOwnProfile();

        editProfileButton.hidden = !owner;
        editFavoritesButton.hidden = !owner;

        updateLibraryLinks();
        refreshFollowStatus();

        if (!owner) {

            if (profileModal.open) {
                profileModal.close();
            }

            if (favoritesModal.open) {
                favoritesModal.close();
            }
        }
    }


    // =========================
    // MOVIE COMPONENTS
    // =========================

    function createPoster(movie) {

        const poster = createElement(
            'div',
            'profile-poster'
        );

        function showPlaceholder() {

            poster.replaceChildren(
                createElement(
                    'span',
                    'profile-poster-placeholder',
                    'Sin póster'
                )
            );
        }

        if (!movie.poster) {

            showPlaceholder();

            return poster;
        }

        const image = document.createElement('img');

        image.src = movie.poster.startsWith('/')
            ? `https://image.tmdb.org/t/p/w500${movie.poster}`
            : movie.poster;

        image.alt = movie.title;
        image.loading = 'lazy';

        image.addEventListener(
            'error',
            showPlaceholder,
            { once: true }
        );

        poster.appendChild(image);

        return poster;
    }

    function createMovieCard(rawMovie) {

        const movie = normalizeMovie(rawMovie);

        const card = createElement(
            'a',
            'profile-movie-card'
        );

        card.href = `/movie.html?id=${movie.id}`;
        card.title = movie.title;

        card.appendChild(createPoster(movie));

        card.appendChild(
            createElement(
                'h3',
                'profile-movie-title',
                movie.title
            )
        );

        if (movie.year) {

            card.appendChild(
                createElement(
                    'p',
                    'profile-movie-year',
                    movie.year
                )
            );
        }

        return card;
    }

    function createEmptyFavorite(interactive = false) {

        const slot = createElement(
            interactive ? 'button' : 'div',
            'profile-empty-favorite'
        );

        slot.appendChild(
            createElement('span', '', '+')
        );

        slot.appendChild(
            createElement(
                'small',
                '',
                interactive ? 'Agregar favorita' : 'Sin elegir'
            )
        );

        if (interactive) {

            slot.type = 'button';

            slot.addEventListener(
                'click',
                openFavoritesEditor
            );
        }

        return slot;
    }


    // =========================
    // FAVORITES AND ACTIVITY
    // =========================

    function renderFavorites() {

        const container = $('profile-favorites');

        container.replaceChildren();

        profileData.favorites.forEach(movie => {

            container.appendChild(
                createMovieCard(movie)
            );
        });

        const emptySlots =
            MAX_FAVORITES - profileData.favorites.length;

        for (let i = 0; i < emptySlots; i++) {

            container.appendChild(
                createEmptyFavorite(isOwnProfile())
            );
        }
    }

    // PUBLIC DIARY — one row per viewing, not per movie.
    let diaryStarted = false;
    let diaryBusy = false;
    let diaryPage = 0;
    let diaryMore = false;
    let diaryExpanded = false;
    let diaryRows = [];
    let diaryFailed = false;

    function renderDiary() {
        const container = $('profile-activity');
        container.replaceChildren();
        let month = '';
        let group;
        const rows = diaryExpanded ? diaryRows : diaryRows.slice(0, 4);
        container.classList.toggle('profile-diary-preview', !diaryExpanded);
        for (const viewing of rows) {
            const date = viewing.viewed_at;
            if (!diaryExpanded) {
                const card = createMovieCard({ ...viewing, title: viewing.movie_title });
                const time = createElement('time', 'profile-movie-date', date.split('-').reverse().join('/'));
                time.dateTime = date;
                card.appendChild(time);
                if (viewing.rating != null) card.appendChild(createElement('p', 'profile-movie-rating', `★ ${viewing.rating}/10`));
                if (Number(viewing.is_rewatch)) card.appendChild(createElement('p', 'profile-movie-year', '↻ Revisionado'));
                container.appendChild(card);
                continue;
            }
            const key = date.slice(0, 7);
            if (key !== month) {
                month = key;
                group = createElement('section', 'profile-diary-month');
                const label = new Intl.DateTimeFormat('es-AR', {
                    month: 'long', year: 'numeric', timeZone: 'UTC'
                }).format(new Date(`${key}-01T00:00:00Z`));
                group.appendChild(createElement('h3', 'profile-diary-heading', label));
                container.appendChild(group);
            }
            const movie = normalizeMovie({ ...viewing, title: viewing.movie_title });
            const row = createElement('div', 'profile-diary-row');
            const day = createElement('time', 'profile-diary-day', date.slice(8, 10));
            day.dateTime = date;
            day.setAttribute('aria-label', date.split('-').reverse().join('/'));
            const link = createElement('a', 'profile-diary-movie');
            link.href = `/movie.html?id=${movie.id}`;
            const info = createElement('div', 'profile-diary-info');
            info.appendChild(createElement('h4', '', movie.title));
            const details = [movie.year, Number(viewing.is_rewatch) ? '↻ Revisionado' : ''].filter(Boolean);
            if (details.length) info.appendChild(createElement('p', 'profile-movie-year', details.join(' · ')));
            if (viewing.rating != null) info.appendChild(createElement('p', 'profile-movie-rating', `★ ${viewing.rating}/10`));
            link.append(createPoster(movie), info);
            row.append(day, link);
            group.appendChild(row);
        }
        $('profile-activity-empty').hidden = diaryBusy || diaryFailed || diaryRows.length > 0;
        const more = $('profile-diary-more');
        more.hidden = !diaryFailed && !diaryRows.length && !diaryMore;
        more.disabled = diaryBusy;
        more.textContent = diaryFailed ? 'Reintentar' : diaryExpanded ? (diaryMore ? 'Cargar más' : 'Volver al resumen ↑') : 'Ver diario completo →';
        container.setAttribute('aria-busy', String(diaryBusy));
    }

    async function loadDiary(reset = false) {
        if (diaryBusy || !profileData) return;
        diaryStarted = true;
        if (reset) {
            diaryRows = [];
            diaryPage = 0;
            diaryMore = false;
            diaryExpanded = false;
        }
        diaryBusy = true;
        diaryFailed = false;
        showMessage('profile-diary-status', 'Cargando diario...');
        renderDiary();
        try {
            const next = diaryPage + 1;
            const response = await fetch(`/api/diary/user/${encodeURIComponent(profileData.profile.username)}?page=${next}`, { credentials: 'same-origin', cache: 'no-store' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'No pudimos cargar el Diario.');
            const unique = new Map(diaryRows.map(v => [String(v.id), v]));
            for (const viewing of data.viewings) unique.set(String(viewing.id), viewing);
            diaryRows = [...unique.values()];
            diaryPage = next;
            diaryMore = data.pagination.hasMore;
            showMessage('profile-diary-status');
        } catch (error) {
            diaryFailed = true;
            showMessage('profile-diary-status', error.message);
        } finally {
            diaryBusy = false;
            renderDiary();
        }
    }

    $('profile-diary-more').addEventListener('click', () => {
        if (diaryBusy) return;
        if (diaryFailed) { loadDiary(); return; }
        if (!diaryExpanded) {
            diaryExpanded = true;
            renderDiary();
        } else if (diaryMore) loadDiary();
        else { diaryExpanded = false; renderDiary(); }
    });


    // =========================
    // EDIT PROFILE
    // =========================

    function updateBioCounter() {

        $('profile-bio-counter').textContent =
            `${bioInput.value.length}/300`;
    }

    function openProfileEditor() {

        if (!isOwnProfile() || savingProfile) {
            return;
        }

        displayNameInput.value =
            profileData.profile.display_name || '';

        bioInput.value =
            profileData.profile.bio || '';

        updateBioCounter();

        showMessage('edit-profile-message');

        profileModal.showModal();

        displayNameInput.focus();
    }

    async function saveProfile(event) {

        event.preventDefault();

        if (!isOwnProfile() || savingProfile) {
            return;
        }

        savingProfile = true;

        saveProfileButton.disabled = true;
        saveProfileButton.textContent = 'Guardando...';

        displayNameInput.disabled = true;
        bioInput.disabled = true;

        showMessage('edit-profile-message');

        try {

            const data = await apiRequest(
                '/api/profiles/me',
                'PUT',
                {
                    displayName: displayNameInput.value.trim(),
                    bio: bioInput.value.trim()
                }
            );

            profileData.profile = data.profile;

            renderProfile();

            profileModal.close();

        } catch (error) {

            showMessage(
                'edit-profile-message',
                error.message
            );

            if (error.status === 401) {
                await window.PeliculeroAuth.refreshSession();
            }

        } finally {

            savingProfile = false;

            saveProfileButton.disabled = false;
            saveProfileButton.textContent = 'Guardar cambios';

            displayNameInput.disabled = false;
            bioInput.disabled = false;
        }
    }


    // =========================
    // FAVORITES EDITOR
    // =========================

    function openFavoritesEditor() {

        if (!isOwnProfile() || savingFavorites) {
            return;
        }

        selectedFavorites =
            profileData.favorites.map(normalizeMovie);

        searchMovies = [];

        favoriteSearchInput.value = '';
        favoriteSearchResults.replaceChildren();

        showMessage('edit-favorites-message');

        renderFavoriteSelection();

        favoritesModal.showModal();

        favoriteSearchInput.focus();
    }

    function renderFavoriteSelection() {

        favoriteSelection.replaceChildren();

        selectedFavorites.forEach((movie, index) => {

            const item = createElement(
                'div',
                'favorite-selection-item'
            );

            item.appendChild(createPoster(movie));

            item.appendChild(
                createElement(
                    'p',
                    'profile-movie-title',
                    movie.title
                )
            );

            const removeButton = createElement(
                'button',
                'favorite-remove-button',
                '×'
            );

            removeButton.type = 'button';
            removeButton.disabled = savingFavorites;

            removeButton.setAttribute(
                'aria-label',
                `Quitar ${movie.title}`
            );

            removeButton.addEventListener('click', () => {

                selectedFavorites.splice(index, 1);

                renderFavoriteSelection();
                renderFavoriteSearchResults();
            });

            item.appendChild(removeButton);

            // Position controls

            const controls = createElement(
                'div',
                'favorite-order-controls'
            );

            const left = createElement(
                'button',
                'favorite-order-button',
                '←'
            );

            left.type = 'button';

            left.disabled =
                index === 0 || savingFavorites;

            left.setAttribute(
                'aria-label',
                `Mover ${movie.title} a la izquierda`
            );

            left.addEventListener('click', () => {
                moveFavorite(index, -1);
            });

            const right = createElement(
                'button',
                'favorite-order-button',
                '→'
            );

            right.type = 'button';

            right.disabled =
                index === selectedFavorites.length - 1 ||
                savingFavorites;

            right.setAttribute(
                'aria-label',
                `Mover ${movie.title} a la derecha`
            );

            right.addEventListener('click', () => {
                moveFavorite(index, 1);
            });

            controls.append(left, right);

            item.appendChild(controls);

            favoriteSelection.appendChild(item);
        });

        for (
            let i = selectedFavorites.length;
            i < MAX_FAVORITES;
            i++
        ) {

            favoriteSelection.appendChild(
                createEmptyFavorite()
            );
        }

        $('favorite-counter').textContent =
            `${selectedFavorites.length}/4 películas seleccionadas`;
    }

    function moveFavorite(index, direction) {

        if (savingFavorites) {
            return;
        }

        const target = index + direction;

        if (target < 0 ||
            target >= selectedFavorites.length) {

            return;
        }

        [
            selectedFavorites[index],
            selectedFavorites[target]
        ] = [
                selectedFavorites[target],
                selectedFavorites[index]
            ];

        renderFavoriteSelection();
    }

    function addFavorite(movie) {

        if (savingFavorites ||
            selectedFavorites.length >= MAX_FAVORITES) {

            return;
        }

        const exists = selectedFavorites.some(
            favorite => favorite.id === movie.id
        );

        if (exists) {
            return;
        }

        selectedFavorites.push(movie);

        renderFavoriteSelection();
        renderFavoriteSearchResults();
    }


    // =========================
    // FAVORITE MOVIE SEARCH
    // =========================

    function cancelFavoriteSearch() {

        clearTimeout(searchTimer);

        if (searchController) {

            searchController.abort();

            searchController = null;
        }
    }

    function handleFavoriteSearch() {

        cancelFavoriteSearch();

        const query = favoriteSearchInput.value.trim();

        searchMovies = [];

        favoriteSearchResults.replaceChildren();

        if (query.length < 2 || savingFavorites) {
            return;
        }

        searchTimer = setTimeout(() => {

            searchFavoriteMovies(query);

        }, 350);
    }

    async function searchFavoriteMovies(query) {

        const controller = new AbortController();

        searchController = controller;

        favoriteSearchResults.replaceChildren(
            createElement(
                'p',
                'profile-empty',
                'Buscando películas...'
            )
        );

        try {

            const data = await apiRequest(
                `/api/movies/search?q=${encodeURIComponent(query)}&page=1`,
                'GET',
                undefined,
                controller.signal
            );

            if (controller.signal.aborted ||
                !favoritesModal.open) {

                return;
            }

            searchMovies = data.movies
                .slice(0, 8)
                .map(normalizeMovie);

            renderFavoriteSearchResults();

        } catch (error) {

            if (error.name === 'AbortError' ||
                controller.signal.aborted) {

                return;
            }

            favoriteSearchResults.replaceChildren(
                createElement(
                    'p',
                    'profile-message',
                    error.message
                )
            );

        } finally {

            if (searchController === controller) {
                searchController = null;
            }
        }
    }

    function renderFavoriteSearchResults() {

        favoriteSearchResults.replaceChildren();

        if (searchMovies.length === 0) {

            if (favoriteSearchInput.value.trim().length >= 2) {

                favoriteSearchResults.appendChild(
                    createElement(
                        'p',
                        'profile-empty',
                        'No se encontraron películas.'
                    )
                );
            }

            return;
        }

        searchMovies.forEach(movie => {

            const selected = selectedFavorites.some(
                favorite => favorite.id === movie.id
            );

            const full =
                selectedFavorites.length >= MAX_FAVORITES;

            const button = createElement(
                'button',
                'favorite-search-item'
            );

            button.type = 'button';

            button.disabled =
                selected || full || savingFavorites;

            button.appendChild(createPoster(movie));

            const info = createElement(
                'div',
                'favorite-search-info',
                movie.title
            );

            info.appendChild(
                createElement(
                    'small',
                    '',
                    movie.year || 'Año desconocido'
                )
            );

            button.appendChild(info);

            button.appendChild(
                createElement(
                    'span',
                    'favorite-search-action',
                    selected
                        ? '✓ Agregada'
                        : full
                            ? 'Sin espacio'
                            : '+ Agregar'
                )
            );

            button.addEventListener('click', () => {

                addFavorite(movie);
            });

            favoriteSearchResults.appendChild(button);
        });
    }


    // =========================
    // SAVE FAVORITES
    // =========================

    async function saveFavorites() {

        if (!isOwnProfile() || savingFavorites) {
            return;
        }

        savingFavorites = true;

        cancelFavoriteSearch();

        saveFavoritesButton.disabled = true;
        favoriteSearchInput.disabled = true;

        saveFavoritesButton.textContent = 'Guardando...';

        showMessage('edit-favorites-message');

        renderFavoriteSelection();
        renderFavoriteSearchResults();

        try {

            const data = await apiRequest(
                '/api/profiles/me/favorites',
                'PUT',
                {
                    movieIds: selectedFavorites.map(
                        movie => movie.id
                    )
                }
            );

            profileData.favorites = data.favorites;

            renderFavorites();

            favoritesModal.close();

        } catch (error) {

            showMessage(
                'edit-favorites-message',
                error.message
            );

            if (error.status === 401) {
                await window.PeliculeroAuth.refreshSession();
            }

        } finally {

            savingFavorites = false;

            saveFavoritesButton.disabled = false;
            favoriteSearchInput.disabled = false;

            saveFavoritesButton.textContent =
                'Guardar favoritos';

            renderFavoriteSelection();
            renderFavoriteSearchResults();
        }
    }


    // =========================
    // EVENTS
    // =========================

    editProfileButton.addEventListener(
        'click',
        openProfileEditor
    );

    editFavoritesButton.addEventListener(
        'click',
        openFavoritesEditor
    );

    profileForm.addEventListener(
        'submit',
        saveProfile
    );

    bioInput.addEventListener(
        'input',
        updateBioCounter
    );

    favoriteSearchInput.addEventListener(
        'input',
        handleFavoriteSearch
    );

    saveFavoritesButton.addEventListener(
        'click',
        saveFavorites
    );

    $('profile-retry').addEventListener(
        'click',
        loadProfile
    );

    document.querySelectorAll('[data-close-dialog]')
        .forEach(button => {

            button.addEventListener('click', () => {

                if (savingProfile || savingFavorites) {
                    return;
                }

                $(button.dataset.closeDialog).close();
            });
        });

    profileModal.addEventListener('cancel', event => {

        if (savingProfile) {
            event.preventDefault();
        }
    });

    favoritesModal.addEventListener('cancel', event => {

        if (savingFavorites) {
            event.preventDefault();
        }
    });

    favoritesModal.addEventListener('close', () => {

        cancelFavoriteSearch();
    });

    document.addEventListener('auth:changed', () => {

        if (profileData) {

            updatePermissions();
            renderFavorites();
        }
    });


    // =========================
    // INITIALIZATION
    // =========================


    // SOCIAL PROFILE
    const followButton = $('profile-follow-button');
    const socialModal = $('profile-social-modal');
    let following = false;
    let followBusy = false;
    let followVersion = 0;
    let listVersion = 0;

    function updateLibraryLinks() {
        if (!profileData) return;
        const owner = isOwnProfile();
        const prefix = owner ? '' : `username=${encodeURIComponent(profileData.profile.username)}&`;
        $('profile-watched-link').href = `/library.html?${prefix}status=watched`;
        $('profile-watchlist-link').href = `/library.html?${prefix}status=watchlist`;
    }

    function socialUrl(suffix) {
        return `/api/social/${encodeURIComponent(profileData.profile.username)}/${suffix}`;
    }

    function renderFollowButton() {
        followButton.hidden = !profileData || isOwnProfile();
        followButton.disabled = followBusy;
        followButton.textContent = following ? 'Dejar de seguir' : 'Seguir';
        followButton.setAttribute('aria-pressed', String(following));
    }

    async function refreshFollowStatus() {
        const version = ++followVersion;
        following = false;
        followBusy = false;
        showMessage('profile-follow-message');
        renderFollowButton();
        if (!profileData || isOwnProfile() || !window.PeliculeroAuth.isAuthenticated()) return;
        followBusy = true;
        renderFollowButton();
        try {
            const data = await apiRequest(socialUrl('follow-status'));
            if (version === followVersion) following = data.isFollowing;
        } catch (error) {
            if (version === followVersion) {
                showMessage('profile-follow-message', error.message);
                if (error.status === 401) await window.PeliculeroAuth.refreshSession();
            }
        } finally {
            if (version === followVersion) { followBusy = false; renderFollowButton(); }
        }
    }

    async function toggleFollow() {
        if (!profileData || isOwnProfile() || followBusy) return;
        if (!window.PeliculeroAuth.isAuthenticated()) {
            window.PeliculeroAuth.openLogin();
            return;
        }
        const version = ++followVersion;
        followBusy = true;
        renderFollowButton();
        showMessage('profile-follow-message');
        try {
            const data = await apiRequest(socialUrl('follow'), following ? 'DELETE' : 'PUT');
            if (version !== followVersion) return;
            following = data.isFollowing;
            const updated = await apiRequest(`/api/profiles/${encodeURIComponent(username)}`);
            if (version !== followVersion) return;
            profileData.stats = updated.stats;
            $('profile-followers-count').textContent = updated.stats.followers_count;
            $('profile-following-count').textContent = updated.stats.following_count;
        } catch (error) {
            if (version === followVersion) {
                showMessage('profile-follow-message', error.message);
                if (error.status === 401) await window.PeliculeroAuth.refreshSession();
            }
        } finally {
            if (version === followVersion) { followBusy = false; renderFollowButton(); }
        }
    }

    async function openSocialList(type) {
        if (!profileData) return;
        const version = ++listVersion;
        const list = $('profile-social-list');
        const status = $('profile-social-status');
        $('profile-social-title').textContent = type === 'followers' ? 'Seguidores' : 'Seguidos';
        list.replaceChildren();
        status.textContent = 'Cargando...';
        if (!socialModal.open) socialModal.showModal();
        try {
            const data = await apiRequest(socialUrl(type));
            if (version !== listVersion || !socialModal.open) return;
            const users = data[type];
            status.textContent = users.length ? '' : 'Todavía no hay usuarios en esta lista.';
            users.forEach(user => {
                const name = user.display_name || user.username;
                const link = createElement('a', 'profile-social-user');
                link.href = `/profile.html?username=${encodeURIComponent(user.username)}`;
                const info = createElement('div', '', name);
                info.appendChild(createElement('small', '', `@${user.username}`));
                link.append(createElement('span', 'profile-social-avatar', name.charAt(0).toUpperCase()), info);
                list.appendChild(link);
            });
        } catch (error) {
            if (version === listVersion && socialModal.open) status.textContent = error.message;
        }
    }

    followButton.addEventListener('click', toggleFollow);
    $('profile-followers-button').addEventListener('click', () => openSocialList('followers'));
    $('profile-following-button').addEventListener('click', () => openSocialList('following'));
    $('profile-social-close').addEventListener('click', () => socialModal.close());
    socialModal.addEventListener('close', () => { listVersion++; });

    const avatarElement = $('profile-avatar');
    const avatarWrapper = createElement('div', 'profile-avatar-wrapper');

    avatarElement.before(avatarWrapper);
    avatarWrapper.appendChild(avatarElement);

    loadProfile();

})();


