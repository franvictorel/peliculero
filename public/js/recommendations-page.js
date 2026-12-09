(() => {
    const $ = id => document.getElementById(id);
    let version = 0;
    let controller;
    let activeUser;

    function closeLibraryPanels(except = null) {
        document.querySelectorAll('.rec-library')
            .forEach(library => {

                if (library === except) return;

                const button = library.querySelector('.rec-button');
                const panel = button.nextElementSibling;

                panel.hidden = true;

                button.setAttribute('aria-expanded', 'false');
            });
    }

    const states = ['loading', 'guest', 'error', 'content'];
    function show(state) {
        for (const name of states) $('rec-' + name).hidden = name !== state;
    }
    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }
    function renderProfile(profile = {}) {
        $('rec-profile-summary').textContent = `${profile.totalTasteMovies ?? 0} películas analizadas · ${profile.pendingMovies ?? 0} pendientes de sincronización`;
        const grid = $('rec-profile');
        grid.replaceChildren();
        for (const [key, title] of [['genres','Tus géneros'],['directors','Tus directores'],['actors','Tus actores'],['decades','Tus décadas']]) {
            const card = element('article','rec-preference');
            card.append(element('h3','',title));
            const items = Array.isArray(profile[key]) ? profile[key] : [];
            if (!items.length) card.append(element('p','rec-muted','Todavía sin suficientes datos.'));
            for (const item of items) {
                card.append(element('p','',item.name ?? item.id));
                const track = element('div','rec-track');
                const bar = element('span');
                const score = Math.max(0,Math.min(1,Number(item.score)||0));
                bar.style.width = `${score*100}%`;
                track.setAttribute('aria-label',`Preferencia relativa: ${Math.round(score*100)}%`);
                track.append(bar); card.append(track);
            }
            grid.append(card);
        }
    }
    function renderMovie(movie) {
        const card = element('article','rec-card');
        const href = `/movie.html?id=${encodeURIComponent(movie.id)}`;
        const poster = element('a','rec-poster'); poster.href = href;
        poster.setAttribute('aria-label',movie.title);
        if (movie.poster) {
            const img = element('img'); img.src = movie.poster; img.alt = `Póster de ${movie.title}`; img.loading = 'lazy';
            img.addEventListener('error',()=>poster.replaceChildren(element('span','','Sin póster')),{once:true});
            poster.append(img);
        } else poster.textContent = 'Sin póster';
        const heading = element('h3'); const link = element('a','',movie.title); link.href = href; heading.append(link);
        card.append(poster,heading,element('p','rec-meta',[movie.year,movie.runtime ? `${movie.runtime} min` : '',movie.rating != null ? `TMDB ${Number(movie.rating).toFixed(1)}/10` : ''].filter(Boolean).join(' · ')));
        if (movie.affinityScore != null) card.append(element('p','rec-affinity',`${movie.affinityScore}% de afinidad estimada`));
        for (const reason of (Array.isArray(movie.reasons) ? movie.reasons : [])) card.append(element('p','rec-reason',typeof reason === 'string' ? reason : reason.message ?? reason.text ?? ''));
        const library = element('div','rec-library');
        const button = element('button','rec-button','Mi biblioteca'); button.type = 'button'; button.setAttribute('aria-expanded','false');
        const panel = element('div'); panel.hidden = true;
        button.addEventListener('click',()=>{
            if (!panel.hasChildNodes()) {
                if (!window.PeliculeroLibrary) return;
                panel.append(window.PeliculeroLibrary.createActions(movie));
            }
            const shouldOpen = panel.hidden;

            closeLibraryPanels();

            panel.hidden = !shouldOpen;

            button.setAttribute(
                'aria-expanded',
                String(shouldOpen)
            );
        });
        library.append(button,panel); card.append(library);
        return card;
    }
    async function load() {
        const current = ++version;
        controller?.abort();
        $('rec-grid').replaceChildren(); $('rec-profile').replaceChildren();
        if (!window.PeliculeroAuth?.isAuthenticated()) { show('guest'); return; }
        controller = new AbortController(); show('loading');
        try {
            const response = await fetch('/api/recommendations/personalized',{credentials:'same-origin',signal:controller.signal});
            if (current !== version) return;
            if (response.status === 401) { show('guest'); await window.PeliculeroAuth.refreshSession(); return; }
            const data = await response.json();
            if (current !== version) return;
            if (!response.ok) throw new Error(data.message || 'No pudimos obtener recomendaciones.');
            renderProfile(data.profile);
            const movies = Array.isArray(data.recommendations) ? data.recommendations : [];
            $('rec-summary').textContent = !movies.length ? 'No encontramos películas por ahora. Probá agregar más películas a tu historial.' : data.personalized ? `${movies.length} películas seleccionadas según tus gustos. La afinidad es una estimación, no una probabilidad.` : 'Una selección popular para empezar. Calificá películas o agregá favoritas para personalizarla.';
            for (const movie of movies) $('rec-grid').append(renderMovie(movie));
            show('content');
        } catch(error) {
            if (current !== version || error.name === 'AbortError') return;
            $('rec-error-message').textContent = error.message; show('error');
        }
    }
    $('rec-login').addEventListener('click',()=>window.PeliculeroAuth?.openLogin());
    $('rec-register').addEventListener('click',()=>window.PeliculeroAuth?.openRegister());
    $('rec-retry').addEventListener('click',load);
    // Cerrar la biblioteca al hacer clic fuera
    document.addEventListener('click', event => {

        const library = event.target.closest('.rec-library');

        closeLibraryPanels(library);
    });


    // Cerrar la biblioteca al presionar Escape
    document.addEventListener('keydown', event => {

        if (event.key === 'Escape') {
            closeLibraryPanels();
        }
    });
    $('rec-refresh').addEventListener('click',load);
    document.addEventListener('auth:changed',()=>{
        const user = window.PeliculeroAuth?.getUser();
        const id = user?.id ?? null;
        if (id === activeUser) return;
        activeUser = id; load();
    });
    if (window.PeliculeroAuth?.isAuthenticated()) { activeUser = window.PeliculeroAuth.getUser()?.id; load(); }
})();
