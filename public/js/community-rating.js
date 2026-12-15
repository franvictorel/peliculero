(() => {
    const root = document.getElementById('community-rating');
    if (!root) return;
    let movieId = null, controller = null, version = 0, selected = null;
    const number = new Intl.NumberFormat('es-AR');
    const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const heading = () => el('h2', 'cr-heading', 'Calificaciones de Peliculero');
    function render(data) {
        const focused = root.contains(document.activeElement) ? document.activeElement.dataset.rating : null;
        const summary = el('div', 'cr-summary');
        const score = el('div', 'cr-score');
        score.append(el('strong', 'cr-value', data.isOfficial ? `★ ${data.average.toLocaleString('es-AR', {minimumFractionDigits: 1, maximumFractionDigits: 1})}` : '★ —'),
            el('span', 'cr-muted', `${number.format(data.totalVotes)} ${data.totalVotes === 1 ? 'valoración' : 'valoraciones'}`));
        summary.append(score);
        if (!data.isOfficial) {
            const progress = el('div', 'cr-progress');
            const bar = el('progress');
            bar.max = data.minimumVotes; bar.value = data.totalVotes;
            bar.setAttribute('aria-label', 'Progreso hacia la calificación oficial');
            progress.append(el('p', 'cr-muted', `Faltan ${number.format(data.votesUntilOfficial)} valoraciones para la nota oficial`), bar);
            summary.append(progress);
        } else summary.append(el('span', 'cr-muted', 'Calificación oficial · sobre 10'));
        const chart = el('div', 'cr-chart');
        chart.setAttribute('role', 'group'); chart.setAttribute('aria-label', 'Distribución de calificaciones');
        const detail = el('p', 'cr-detail'); detail.setAttribute('aria-live', 'polite');
        const max = Math.max(1, ...data.distribution.map(item => item.votes));
        const buttons = [];
        function paint() {
            buttons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rating) === selected)));
            const item = data.distribution.find(r => r.rating === selected);
            detail.textContent = item ? `${item.rating}/10 · ${number.format(item.votes)} ${item.votes === 1 ? 'voto' : 'votos'} · ${decimal.format(item.percentage)}%` : data.totalVotes ? 'Seleccioná una barra para ver sus votos.' : 'Todavía no hay valoraciones. ¡Sé el primero!';
        }
        for (const item of data.distribution) {
            const b = el('button', 'cr-column'); b.type = 'button'; b.dataset.rating = item.rating;
            b.setAttribute('aria-label', `${item.rating} de 10: ${item.votes} votos, ${decimal.format(item.percentage)} por ciento`);
            b.title = `${item.votes} votos · ${decimal.format(item.percentage)}%`;
            const track = el('span', 'cr-track'); const fill = el('span', 'cr-fill');
            fill.style.height = `${item.votes / max * 100}%`;
            if (!item.votes) fill.classList.add('cr-zero');
            track.append(fill); b.append(track, el('span', 'cr-label', String(item.rating)));
            b.addEventListener('click', () => { selected = selected === item.rating ? null : item.rating; paint(); });
            buttons.push(b); chart.append(b);
        }
        paint(); root.replaceChildren(heading(), summary, chart, detail);
        if (focused) buttons.find(b => b.dataset.rating === focused)?.focus({preventScroll:true});
    }
    async function refresh() {
        if (!movieId) return;
        const token = ++version;
        controller?.abort(); controller = new AbortController();
        root.setAttribute('aria-busy', 'true');
        try {
            const response = await fetch(`/api/movies/${movieId}/community-rating`, {cache:'no-store', signal:controller.signal});
            if (!response.ok) throw new Error('Rating request failed');
            const data = await response.json();
            if (token !== version) return;
            if (data.tmdbId !== movieId || !Array.isArray(data.distribution) || data.distribution.length !== 10) throw new Error('Invalid rating response');
            render(data);
        } catch (error) {
            if (token !== version || error.name === 'AbortError') return;
            const retry = el('button', 'cr-retry', 'Reintentar'); retry.type = 'button'; retry.addEventListener('click', refresh);
            root.replaceChildren(heading(), el('p', 'cr-muted', 'No pudimos cargar las calificaciones.'), retry);
        } finally { if (token === version) root.setAttribute('aria-busy', 'false'); }
    }
    window.addEventListener('library:changed', event => { if (Number(event.detail?.movieId) === movieId) refresh(); });
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    window.PeliculeroCommunityRating = { mount(movie) {
        movieId = Number(movie.id); selected = null;
        root.replaceChildren(heading(), el('p', 'cr-muted', 'Cargando calificaciones…')); refresh();
    }};
})();
