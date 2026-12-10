(() => {
    const root = document.getElementById('movie-reviews') || document.getElementById('profile-reviews');
    if (!root) return;
    let profileUsername = null, editTarget = null;
    let movie, version = 0, page = 1, reviews = [], mine = null, more = false;
    let busy = false, editing = false, draft = '', spoilers = false, message = '', failed = false;
    const revealed = new Set();
    const user = () => window.PeliculeroAuth?.getUser();
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    function button(text, action, cls = 'review-button') {
        const b = el('button', cls, text);
        b.type = 'button'; b.disabled = busy;
        b.addEventListener('click', action); return b;
    }
    async function request(path, method = 'GET', body) {
        const options = {method, credentials: 'same-origin', cache: 'no-store'};
        if (body !== undefined) {
            options.headers = {'Content-Type': 'application/json'};
            options.body = JSON.stringify(body);
        }
        const response = await fetch('/api/reviews' + path, options);
        const data = await response.json();
        if (!response.ok) {
            const error = new Error(data.message || 'No pudimos procesar la solicitud.');
            error.status = response.status; throw error;
        }
        return data;
    }
    function startEdit(target = mine) {
        if (!user()) { window.PeliculeroAuth?.openLogin(); return; }
        editTarget = target; editing = true; draft = target?.content || ''; spoilers = Boolean(Number(target?.contains_spoilers));
        message = ''; render(); root.querySelector('textarea')?.focus();
    }
    async function load(reset = true) {
        if ((!movie && !profileUsername) || (busy && !reset)) return;
        const token = ++version;
        busy = true; message = ''; failed = false;
        if (reset) { page = 1; reviews = []; mine = null; more = false; }
        render();
        try {
            const next = reset ? 1 : page + 1;
            const data = await request(profileUsername ? `/user/${encodeURIComponent(profileUsername)}?page=${next}` : `/movie/${movie.id}?page=${next}`);
            if (token !== version) return;
            const merged = new Map(reviews.map(r => [r.id, r]));
            for (const r of data.reviews) merged.set(r.id, r);
            reviews = [...merged.values()]; mine = data.myReview || null; page = next; more = data.pagination.hasMore;
        } catch (error) {
            if (token !== version) return;
            message = error.message; failed = true;
        } finally {
            if (token === version) { busy = false; render(); }
        }
    }
    async function mutate(path, method, body, after) {
        if (busy) return;
        if (!user()) { window.PeliculeroAuth?.openLogin(); return; }
        const token = ++version;
        busy = true; message = ''; render();
        try {
            const data = await request(path, method, body);
            if (token !== version) return;
            busy = false; await after(data);
        } catch (error) {
            if (token !== version) return;
            message = error.message;
            if (error.status === 401) window.PeliculeroAuth?.openLogin();
        } finally {
            if (token === version) { busy = false; render(); }
        }
    }
    function form() {
        const f = el('form', 'review-form');
        const label = el('label', '', 'Tu opinión'); label.htmlFor = 'review-content';
        const area = el('textarea'); area.id = 'review-content'; area.rows = 5; area.value = draft; area.required = true; area.disabled = busy;
        const count = el('span', 'review-muted'); count.setAttribute('aria-live', 'polite');
        const checkLabel = el('label', 'review-check'); const check = el('input'); check.type = 'checkbox'; check.checked = spoilers; check.disabled = busy;
        checkLabel.append(check, document.createTextNode(' Contiene spoilers'));
        check.addEventListener('change', () => { spoilers = check.checked; });
        const submit = el('button', 'review-button review-primary', editTarget ? 'Guardar cambios' : 'Publicar reseña'); submit.type = 'submit';
        function validate() { const n = Array.from(draft.trim()).length; count.textContent = `${n}/3000`; submit.disabled = busy || n < 10 || n > 3000; }
        area.addEventListener('input', () => { draft = area.value; validate(); }); validate();
        const controls = el('div', 'review-controls'); controls.append(submit, button('Cancelar', () => { editing = false; editTarget = null; draft = ''; render(); }));
        f.append(label, area, count, checkLabel); if (!editTarget) f.append(el('p', 'review-muted', 'Publicar una reseña marca la película como vista.')); f.append(controls);
        f.addEventListener('submit', event => {
            event.preventDefault(); if (submit.disabled) return;
            const creating = !editTarget;
            mutate(creating ? `/movie/${movie.id}` : `/${editTarget.id}`, creating ? 'POST' : 'PUT', {content: draft.trim(), containsSpoilers: spoilers}, async () => {
                editing = false; editTarget = null; draft = ''; if (creating) window.PeliculeroLibrary?.refreshMovie(movie.id); await load();
            });
        }); return f;
    }
    function card(r) {
        const article = el('article', 'review-card');
        const header = el('div', 'review-header');
        const avatar = el('span', 'review-avatar', (r.display_name || r.username || '?').slice(0,1).toUpperCase());
        const identity = el('div', 'review-identity');
        const link = el('a', '', r.display_name || r.username); link.href = `/profile.html?username=${encodeURIComponent(r.username)}`;
        const date = new Date(r.created_at); const dateText = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('es-AR');
        identity.append(link, el('span', 'review-muted', dateText + (r.updated_at !== r.created_at ? ' · Editada' : '')));
        header.append(avatar, identity);
        if (r.personal_rating != null) header.append(el('span', 'review-rating', `★ ${r.personal_rating}/10`));
        article.append(header);
        if (profileUsername) {
            const movieLink = el('a', 'review-movie-link');
            movieLink.href = `/movie.html?id=${Number(r.tmdb_id)}`;
            const poster = el('img'); poster.alt = ''; poster.loading = 'lazy';
            const path = r.poster_path || '';
            if (/^\/(?!\/)/.test(path) || /^https:\/\/image\.tmdb\.org\//.test(path)) {
                poster.src = path.startsWith('/') ? `https://image.tmdb.org/t/p/w185${path}` : path;
                poster.addEventListener('error', () => poster.remove(), {once:true});
                movieLink.append(poster);
            }
            movieLink.append(el('span', '', `${r.movie_title || 'Película'}${r.release_year ? ` (${r.release_year})` : ''}`));
            article.append(movieLink);
        }
        if (Number(r.contains_spoilers) && !revealed.has(r.id)) {
            const warning = el('div', 'review-spoiler'); warning.append(el('p', '', 'Esta reseña contiene spoilers.'), button('Mostrar reseña', () => { revealed.add(r.id); render(); })); article.append(warning);
        } else {
            article.append(el('p', 'review-content', r.content));
            if (Number(r.contains_spoilers)) article.append(button('Ocultar spoilers', () => { revealed.delete(r.id); render(); }));
        }
        const actions = el('div', 'review-controls');
        const liked = Boolean(Number(r.liked_by_me));
        const like = button(`${liked ? '♥' : '♡'} ${Number(r.likes_count) || 0}`, () => mutate(`/${r.id}/like`, liked ? 'DELETE' : 'PUT', undefined, data => {
            for (const item of [...reviews, mine].filter(Boolean)) if (item.id === r.id) { item.liked_by_me = data.likedByMe ? 1 : 0; item.likes_count = data.likesCount; }
            render();
        }), `review-button${liked ? ' review-liked' : ''}`);
        like.setAttribute('aria-pressed', String(liked)); like.setAttribute('aria-label', liked ? 'Quitar me gusta' : 'Dar me gusta'); actions.append(like);
        if (user() && Number(user().id) === Number(r.user_id)) {
            actions.append(button('Editar', () => startEdit(r)), button('Eliminar', () => {
                if (confirm('¿Eliminar tu reseña? La película seguirá en tu biblioteca.')) mutate(`/${r.id}`, 'DELETE', undefined, async () => { editing = false; editTarget = null; draft = ''; await load(); });
            }));
        }
        article.append(actions); return article;
    }
    function render() {
        root.replaceChildren(); root.setAttribute('aria-busy', String(busy));
        root.append(el('h2', '', 'Reseñas'));
        if (message) { const status = el('p', 'review-error', message); status.setAttribute('role', 'alert'); root.append(status); }
        if (failed) root.append(button('Reintentar', () => load()));
        if (editing && user()) root.append(form());
        else if (!profileUsername && !user()) root.append(button('Iniciá sesión para escribir una reseña', () => window.PeliculeroAuth?.openLogin()));
        else if (!profileUsername && !mine && !failed) root.append(button('Escribir una reseña', () => startEdit(), 'review-button review-primary'));
        if (mine) { root.append(el('h3', 'review-muted', 'Tu reseña'), card(mine)); }
        const others = reviews.filter(r => !mine || r.id !== mine.id);
        for (const r of others) root.append(card(r));
        if (busy) root.append(el('p', 'review-muted', 'Cargando…'));
        else if (!failed && !reviews.length && !mine) root.append(el('p', 'review-muted', profileUsername ? 'Este usuario todavía no publicó reseñas.' : 'Todavía no hay reseñas. ¡Sé el primero!'));
        if (more) root.append(button('Cargar más reseñas', () => load(false)));
    }
    document.addEventListener('auth:changed', () => { editing = false; editTarget = null; draft = ''; revealed.clear(); if (movie || profileUsername) load(); });
    window.PeliculeroReviews = {mountProfile(username) { profileUsername = username; movie = null; editing = false; editTarget = null; draft = ''; revealed.clear(); load(); }, mount(value) { profileUsername = null; movie = value; editing = false; editTarget = null; draft = ''; revealed.clear(); load(); }};
})();

