(() => {
    const root = document.getElementById('movie-diary');
    if (!root) return;
    let movie, version = 0, rows = [], page = 0, more = false;
    let busy = false, draft = null, message = '', failed = false, loaded = false;
    const auth = () => window.PeliculeroAuth;
    const user = () => auth()?.getUser();
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    function button(text, action, cls = 'diary-button') {
        const b = el('button', cls, text);
        b.type = 'button'; b.disabled = busy;
        b.addEventListener('click', action);
        return b;
    }
    function today() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    }
    async function request(path, method = 'GET', body) {
        const options = { method, credentials: 'same-origin', cache: 'no-store' };
        if (body !== undefined) {
            options.headers = {'Content-Type':'application/json'};
            options.body = JSON.stringify(body);
        }
        const response = await fetch('/api/diary' + path, options);
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(data.message || 'No pudimos completar la operación.');
            error.status = response.status; throw error;
        }
        return data;
    }
    async function handleError(error, token) {
        if (token !== version) return;
        message = error.message; failed = true;
        if (error.status === 401) {
            await auth()?.refreshSession();
            if (!user()) auth()?.openLogin();
        }
    }
    async function load(reset = false) {
        if (!movie || !user() || busy) return;
        const token = ++version;
        const next = reset ? 1 : page + 1;
        busy = true; failed = false; message = ''; render();
        try {
            const data = await request(`/movie/${movie.id}?page=${next}`);
            if (token !== version) return;
            rows = [...new Map([...(reset ? [] : rows), ...data.viewings].map(r => [r.id,r])).values()];
            page = next; more = data.pagination.hasMore; loaded = true;
        } catch (error) { await handleError(error, token); }
        finally { if (token === version) { busy = false; render(); } }
    }
    function start(row = null) {
        if (!user()) { auth()?.openLogin(); return; }
        draft = { id: row?.id ?? null, viewedAt: row?.viewed_at || today(),
            rating: Number(row?.rating) || null, isRewatch: row ? Boolean(Number(row.is_rewatch)) : rows.length > 0,
            updatePersonalRating: !row };
        message = ''; failed = false; render();
        root.querySelector('#diary-date')?.focus();
    }
    async function mutate(path, method, body) {
        if (busy || !user()) return;
        const token = ++version;
        busy = true; failed = false; message = ''; render();
        try {
            await request(path, method, body);
            if (token !== version) return;
            draft = null;
            if (method === 'POST' || (method === 'PUT' && body.updatePersonalRating)) {
                window.PeliculeroLibrary?.refreshMovie(movie.id);
            }
            busy = false;
            await load(true);
        } catch (error) { await handleError(error, token); }
        finally { if (token === version) { busy = false; render(); } }
    }
    function form() {
        const f = el('form','diary-form');
        f.append(el('h3','',draft.id ? 'Editar visualización' : 'Nueva visualización'));
        const label = el('label','','Fecha de visualización'); label.htmlFor = 'diary-date';
        const date = el('input','diary-date'); date.id = 'diary-date'; date.type = 'date';
        date.required = true; date.min = '1000-01-01'; date.max = today(); date.value = draft.viewedAt; date.disabled = busy;
        date.addEventListener('input', () => { draft.viewedAt = date.value; });
        const value = el('p','diary-rating');
        const stars = el('div','diary-stars'); stars.setAttribute('role','group'); stars.setAttribute('aria-label','Calificación de esta visualización');
        const personal = el('input'); personal.type = 'checkbox'; personal.checked = Boolean(draft.rating && draft.updatePersonalRating);
        personal.addEventListener('change', () => { draft.updatePersonalRating = personal.checked; });
        function paint() {
            value.textContent = draft.rating ? `Calificación: ${draft.rating}/10` : 'Sin calificación';
            [...stars.children].forEach((b,i) => { b.classList.toggle('active',i < draft.rating); b.setAttribute('aria-pressed',String(i+1 === draft.rating)); });
            personal.disabled = busy || !draft.rating; personal.checked = Boolean(draft.rating && draft.updatePersonalRating);
        }
        for (let n=1;n<=10;n++) {
            const b = button('★', () => { draft.rating = draft.rating === n ? null : n; paint(); }, 'diary-star');
            b.setAttribute('aria-label',`${n} de 10`); stars.append(b);
        }
        const rewatch = el('input'); rewatch.type = 'checkbox'; rewatch.checked = draft.isRewatch; rewatch.disabled = busy;
        rewatch.addEventListener('change', () => { draft.isRewatch = rewatch.checked; });
        const check = (input,text) => { const l=el('label','diary-check'); l.append(input,document.createTextNode(text)); return l; };
        paint();
        const actions = el('div','diary-actions');
        const save = el('button','diary-button diary-primary',busy ? 'Guardando...' : 'Guardar'); save.type='submit'; save.disabled=busy;
        actions.append(button('Cancelar',()=>{draft=null;message='';failed=false;render();}),save);
        f.append(label,date,value,stars,button('Quitar nota',()=>{draft.rating=null;paint();}),check(rewatch,'Ya había visto esta película'),check(personal,'Actualizar mi calificación personal'),el('p','diary-muted','Esta visualización aparecerá en tu Diario y en la actividad de tus seguidores.'),actions);
        f.addEventListener('submit', e => {
            e.preventDefault(); if (busy || !f.reportValidity()) return;
            const {id, viewedAt, rating, isRewatch, updatePersonalRating} = draft;
            const body = {viewedAt,rating,isRewatch,updatePersonalRating:Boolean(rating && updatePersonalRating),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'};
            mutate(id ? `/${id}` : `/movie/${movie.id}`,id ? 'PUT' : 'POST',body);
        });
        return f;
    }
    function card(row) {
        const c = el('article','diary-entry'); const line=el('div','diary-line');
        const date=el('time','',String(row.viewed_at).split('-').reverse().join('/')); date.dateTime=row.viewed_at;
        line.append(date,el('span','diary-rating',row.rating == null ? 'Sin nota' : `★ ${row.rating}/10`));
        const actions=el('div','diary-actions');
        actions.append(button('Editar',()=>start(row)),button('Eliminar',()=>{if(window.confirm('¿Eliminar esta visualización? La película seguirá en tu biblioteca.')) mutate(`/${row.id}`,'DELETE');}));
        c.append(line,el('p','diary-muted',Number(row.is_rewatch) ? '↻ Revisionado' : 'Primera visualización'),actions); return c;
    }
    function render() {
        root.replaceChildren(el('h2','','Mi diario')); root.setAttribute('aria-busy',String(busy));
        if (!movie) return;
        if (!user()) { root.append(el('p','diary-muted','Iniciá sesión para registrar tus visualizaciones.'),button('Iniciar sesión',()=>auth()?.openLogin())); return; }
        if (message) { const p=el('p','diary-error',message);p.setAttribute('role','alert');root.append(p); }
        if (draft) root.append(form()); else root.append(button('+ Registrar visualización',()=>start(),'diary-button diary-primary'));
        if (loaded && !rows.length) root.append(el('p','diary-muted','Todavía no registraste visualizaciones de esta película.'));
        for (const row of rows) root.append(card(row));
        if (busy) { const p=el('p','diary-muted','Actualizando Diario...');p.setAttribute('role','status');root.append(p); }
        if (failed && !draft) root.append(button('Actualizar historial',()=>load(true)));
        if (more) root.append(button('Ver más visualizaciones',()=>load()));
    }
    function reset() {
        version++; rows=[]; page=0; more=false; busy=false; draft=null; message=''; failed=false; loaded=false;
        render(); if (movie && user()) load(true);
    }
    document.addEventListener('auth:changed',reset);
    window.PeliculeroDiary = {mount(data) {movie=data;reset();}};
})();
