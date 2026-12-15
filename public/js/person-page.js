(() => {
    const $ = id => document.getElementById(id);
    const id = new URLSearchParams(location.search).get('id');
    const validId = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value)>0 && Number(value)<=4294967295;
    const roles = {actor:'Actuación',director:'Dirección',writer:'Guion',producer:'Producción'};
    const departments = {Acting:'Actuación',Directing:'Dirección',Writing:'Guion',Production:'Producción',Camera:'Fotografía',Editing:'Montaje',Sound:'Sonido'};
    let page=0, busy=false, more=true, profileBusy=false;
    const seen = new Set();
    const preferredRoles = {Directing:'director',Acting:'actor',Writing:'writer',Production:'producer'};
    let role='all', preferred='all', counts=null;
    let generation=0, controller=null, ready=false;
    const sortLabels={relevance:'Por relevancia',newest:'Más recientes',oldest:'Más antiguas',rating:'Calificación TMDB'};
    function renderRoles(){
        const order=[...new Set([preferred,'director','actor','writer','producer','all'])];
        $('person-roles').replaceChildren();
        for(const key of order){
            if(!counts?.[key])continue;
            const button=el('button','person-role',`${key==='all'?'Todas':roles[key]} (${counts[key]})`);
            button.type='button'; button.disabled=busy; button.setAttribute('aria-pressed',String(key===role));
            button.addEventListener('click',()=>{if(busy||key===role)return;resetMovies(key);loadMovies();});
            $('person-roles').append(button);
        }
    }
    function resetMovies(key){generation++;controller?.abort();busy=false;role=key;page=0;more=true;seen.clear();$('person-grid').replaceChildren();$('person-count').textContent='';$('person-more').hidden=true;$('person-progress').hidden=true;}

    function el(tag, cls, text) { const node=document.createElement(tag); if(cls)node.className=cls; if(text!==undefined)node.textContent=text; return node; }
    async function request(suffix='',signal) { const response=await fetch(`/api/people/${Number(id)}${suffix}`,{signal,credentials:'same-origin',cache:'no-store'}); const data=await response.json(); if(!response.ok)throw new Error(data.error||'No se pudo cargar la información.'); return data; }
    function picture(container,url,alt,placeholder,lazy=false) {
        const fallback=()=>container.replaceChildren(el('span','',placeholder));
        if(!url){fallback();return;}
        const img=el('img'); img.alt=alt; if(lazy)img.loading='lazy'; img.addEventListener('error',fallback,{once:true}); container.replaceChildren(img); img.src=url;
    }
    function date(value){ if(!value)return ''; const d=new Date(value+'T00:00:00Z'); return Number.isFinite(d.getTime())?d.toLocaleDateString('es-AR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}):''; }
    function age(birth,end){ if(!birth)return null; const b=new Date(birth+'T00:00:00Z'), e=end?new Date(end+'T00:00:00Z'):new Date(); if(!Number.isFinite(b.getTime())||!Number.isFinite(e.getTime())||e<b)return null; let n=e.getUTCFullYear()-b.getUTCFullYear(); if(e.getUTCMonth()<b.getUTCMonth()||(e.getUTCMonth()===b.getUTCMonth()&&e.getUTCDate()<b.getUTCDate()))n--; return n; }
    function renderPerson(p){
        document.title=`${p.name} | Peliculero`; $('person-name').textContent=p.name;
        $('person-department').textContent=departments[p.department]||p.department||'Cine';
        picture($('person-photo'),p.photo,`Fotografía de ${p.name}`,'Fotografía no disponible');
        const years=age(p.birthday,p.deathday); const dates=[];
        if(date(p.birthday))dates.push(`Nacimiento: ${date(p.birthday)}`);
        if(date(p.deathday))dates.push(`Fallecimiento: ${date(p.deathday)}`);
        if(years!==null)dates.push(`${years} años`);
        $('person-dates').textContent=dates.join(' · '); $('person-place').textContent=p.birthplace||'';
        const bio=p.biography?.trim()||''; $('person-bio').textContent=bio||'No hay una biografía disponible.'; $('person-bio').lang=p.biographyLanguage||'es';
        $('person-bio').classList.toggle('collapsed',bio.length>150); $('person-expand').hidden=bio.length<=150;
        if(/^nm\d+$/.test(p.imdbId||'')){ $('person-imdb').href=`https://www.imdb.com/name/${p.imdbId}/`; $('person-imdb').hidden=false; }
    }
        function movieCard(m) {

        const card = el('article', 'person-card');

        const link = el('a', 'person-card-link');

        link.href = `/movie.html?id=${Number(m.id)}`;

        const poster = el('div', 'person-poster');

        picture(
            poster,
            m.poster,
            `Póster de ${m.title}`,
            'Póster no disponible',
            true
        );

        link.append(
            poster,
            el('h3', '', m.title),
            el('p', '', [
                m.year,
                ...(m.roles || []).map(r => roles[r] || r)
            ].filter(Boolean).join(' · '))
        );

        card.append(link);

        const state = m.userStatus
            ? {
                status: m.userStatus,
                personal_rating: m.personalRating
            }
            : null;

        const actions =
            window.PeliculeroLibrary?.createQuickActions(
                m, state
            );

        if (actions) {
            card.append(actions);
        }

        return card;
    }

    function renderProgress(p){
        $('person-progress').hidden=!p;
        $('person-filter-label').hidden=!p;
        if(!p)return;
        $('progress-watched').textContent=`${p.watched}/${p.total}`;
        $('progress-watchlist').textContent=p.watchlist;
        $('progress-remaining').textContent=p.remaining;
        $('progress-percent').textContent=p.total?`${p.percentage}%`:'—';
        $('progress-bar').value=p.percentage;
    }
    async function loadMovies(){
        if(busy||!more)return;
        const version=generation;
        controller=new AbortController();
        const signal=controller.signal;
        busy=true;renderRoles();$('person-more').disabled=true;$('film-status').textContent='Cargando películas...';
        try{
            const query=()=>new URLSearchParams({role,page:String(page+1),status:$('person-filter').value,sort:$('person-sort').value});
            let data=await request(`/filmography?${query()}`,signal);
            if(version!==generation)return;
            counts=data.counts;
            if(page===0&&role!=='all'&&!counts[role]){
                role='all';data=await request(`/filmography?${query()}`,signal);
                if(version!==generation)return;
                counts=data.counts;
            }
            renderProgress(data.progress);
            for(const m of data.movies){if(!validId(m.id)||seen.has(m.id))continue;seen.add(m.id);$('person-grid').append(movieCard(m));}
            page=data.pagination.page;more=data.pagination.hasMore;
            $('person-count').textContent=`${data.pagination.totalResults} películas · ${seen.size} mostradas · ${sortLabels[$('person-sort').value]}`;
            $('film-status').textContent=seen.size?'':'No hay películas para esta selección.';
            $('person-more').textContent='Cargar más películas';$('person-more').hidden=!more;
        }catch(e){if(version!==generation||e.name==='AbortError')return;$('film-status').textContent=e.message;$('person-more').textContent='Reintentar';$('person-more').hidden=false;}
        finally{if(version===generation){busy=false;renderRoles();$('person-more').disabled=false;}}
    }
    async function loadPerson(){ if(profileBusy)return; if(!validId(id)){$('person-status').textContent='Identificador de artista no válido.';return;} profileBusy=true; $('person-retry').hidden=true; $('person-status').textContent='Cargando artista...'; try{const data=await request(); renderPerson(data.person); preferred=preferredRoles[data.person.department]||'all'; resetMovies(preferred); $('person-details').hidden=false; $('person-status').hidden=true; ready=true; await loadMovies();}catch(e){$('person-status').textContent=e.message;$('person-retry').hidden=false;}finally{profileBusy=false;} }
    $('person-expand').addEventListener('click',()=>{const collapsed=$('person-bio').classList.toggle('collapsed'); $('person-expand').setAttribute('aria-expanded',String(!collapsed)); $('person-expand').textContent=collapsed?'Leer biografía completa':'Mostrar menos';});
    $('person-more').addEventListener('click',loadMovies); $('person-retry').addEventListener('click',loadPerson);
    try{const ref=new URL(document.referrer); if(ref.origin===location.origin&&ref.pathname==='/movie.html'){ $('person-back').href=ref.pathname+ref.search; $('person-back').textContent='← Volver a la película'; }}catch{}
    function reloadMovies(){if(!ready)return;resetMovies(role);loadMovies();}
    $('person-filter').addEventListener('change',reloadMovies);
    $('person-sort').addEventListener('change',reloadMovies);
    window.addEventListener('auth:changed',()=>{
        $('person-filter').value='all';$('person-filter-label').hidden=true;
        reloadMovies();
    });
    window.addEventListener('pageshow',event=>{if(event.persisted)reloadMovies();});
    

    loadPerson();
})();



