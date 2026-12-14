(() => {
    const $ = id => document.getElementById(id);
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const profileUrl = username => `/profile.html?username=${encodeURIComponent(username)}`;
    function link(text, href, cls = 'feed-link') {
        const a = el('a', cls, text); a.href = href; return a;
    }
    function avatar(name, username) {
        const a = link(name.charAt(0).toUpperCase(), profileUrl(username), 'community-user-avatar');
        a.setAttribute('aria-label', `Ver perfil de ${name}`); return a;
    }
    const input = $('community-search-input'), results = $('community-results'), count = $('community-results-count');
    let timer, searchController, searchVersion = 0;
    function searchState(state) {
        for (const key of ['loading','empty','error','results']) $('community-'+key).hidden = key !== state;
        results.setAttribute('aria-busy', String(state === 'loading'));
    }
    function cancelSearch() { clearTimeout(timer); searchController?.abort(); searchVersion++; }
    function initialSearch(query = '') {
        results.replaceChildren(); count.textContent = '';
        $('community-empty-title').textContent = query.length === 1 ? 'Un poquito más...' : 'Toda película tiene su público.';
        $('community-empty-description').textContent = query.length === 1 ? 'Escribí al menos dos caracteres para buscar.' : 'Buscá un usuario y descubrí sus películas favoritas.';
        searchState('empty');
    }
    function userCard(user) {
        const name = user.display_name || user.username, url = profileUrl(user.username);
        const card = el('article','community-user-card'), info = el('div','community-user-info');
        info.append(link(name,url,'community-user-name'),el('p','community-user-username',`@${user.username}`));
        if (user.bio) info.append(el('p','community-user-bio',user.bio));
        const n = Number(user.followers_count)||0;
        info.append(el('p','community-user-followers',`${n} ${n===1?'seguidor':'seguidores'}`));
        card.append(avatar(name,user.username),info,link('Ver perfil',url,'community-button')); return card;
    }
    async function searchUsers() {
        cancelSearch(); const q = input.value.trim(), version = searchVersion;
        if (q.length<2) return initialSearch(q);
        searchController = new AbortController(); results.replaceChildren(); count.textContent=''; searchState('loading');
        try {
            const response = await fetch(`/api/social/search?${new URLSearchParams({q})}`,{signal:searchController.signal,credentials:'same-origin'});
            const data = await response.json(); if (!response.ok) throw new Error(data.message || 'Error al buscar usuarios.');
            if (version!==searchVersion) return;
            if (!data.users.length) {
                $('community-empty-title').textContent='No encontramos cinéfilos.';
                $('community-empty-description').textContent=`No hay coincidencias para "${q}". Probá con otro nombre.`; searchState('empty'); return;
            }
            count.textContent=data.users.length===20?'Mostrando hasta 20 coincidencias.':`${data.users.length} ${data.users.length===1?'usuario encontrado':'usuarios encontrados'}`;
            results.replaceChildren(...data.users.map(userCard)); searchState('results');
        } catch(error) { if(version!==searchVersion || error.name==='AbortError') return; $('community-error-message').textContent=error.message; searchState('error'); }
    }
    input.addEventListener('input',()=>{cancelSearch(); $('community-search-clear').hidden=!input.value; const q=input.value.trim(); if(q.length<2)return initialSearch(q); results.replaceChildren(); count.textContent=''; searchState('loading'); timer=setTimeout(searchUsers,350);});
    $('community-search-form').addEventListener('submit',e=>{e.preventDefault();searchUsers();});
    $('community-search-clear').addEventListener('click',()=>{cancelSearch();input.value='';$('community-search-clear').hidden=true;initialSearch();input.focus();});
    $('community-retry').addEventListener('click',searchUsers);

    // Personalized activity feed
    const list = $('feed-list');
    let feedVersion=0, feedController, page=0, hasMore=false, busy=false, sessionReady=false;
    const seen = new Set();
    function relativeDate(value) {
        const date=new Date(value); if(!Number.isFinite(date.getTime())) return '';
        const seconds=Math.max(0,(Date.now()-date.getTime())/1000);
        if(seconds<60)return 'Hace un momento';
        const format=new Intl.RelativeTimeFormat('es-AR',{numeric:'auto'});
        if(seconds<3600)return format.format(-Math.floor(seconds/60),'minute');
        if(seconds<86400)return format.format(-Math.floor(seconds/3600),'hour');
        if(seconds<604800)return format.format(-Math.floor(seconds/86400),'day');
        return date.toLocaleDateString('es-AR');
    }
    // ========================================
    // REVIEW ACTIVITY
    // ========================================

    function renderReviewActivity(a) {

        const section = el('div', 'feed-review');
        const content = el('p', 'review-content', a.review_content);
        const controls = el('div', 'review-controls');
        const errorMessage = el('p', 'review-error');

        errorMessage.hidden = true;
        errorMessage.setAttribute('role', 'alert');

        if (
            a.review_updated_at &&
            new Date(a.review_updated_at).getTime() >
            new Date(a.created_at).getTime()
        ) {
            section.append(el('span', 'review-muted', 'Editada'));
        }

        // Spoiler protection

        if (Number(a.contains_spoilers)) {

            const warning = el('div', 'review-spoiler');
            const toggle = el(
                'button',
                'review-button',
                'Mostrar reseña'
            );

            toggle.type = 'button';
            toggle.setAttribute('aria-expanded', 'false');

            content.hidden = true;

            warning.append(
                el('p', '', 'Esta reseña contiene spoilers.'),
                toggle
            );

            toggle.addEventListener('click', () => {

                content.hidden = !content.hidden;

                toggle.textContent = content.hidden
                    ? 'Mostrar reseña'
                    : 'Ocultar spoilers';

                toggle.setAttribute(
                    'aria-expanded',
                    String(!content.hidden)
                );
            });

            section.append(warning);
        }

        section.append(content);

        // Review likes

        let liked = Boolean(Number(a.liked_by_me));
        let likesCount = Number(a.likes_count) || 0;

        const likeButton = el('button', 'review-button');
        likeButton.type = 'button';

        function updateLikeButton() {

            likeButton.textContent =
                `${liked ? '♥' : '♡'} ${likesCount}`;

            likeButton.classList.toggle('review-liked', liked);

            likeButton.setAttribute(
                'aria-pressed',
                String(liked)
            );

            likeButton.setAttribute(
                'aria-label',
                liked ? 'Quitar me gusta' : 'Dar me gusta'
            );
        }

        updateLikeButton();

        likeButton.addEventListener('click', async () => {

            if (likeButton.disabled) return;

            if (!window.PeliculeroAuth.isAuthenticated()) {
                window.PeliculeroAuth.openLogin();
                return;
            }

            const version = feedVersion;

            likeButton.disabled = true;
            errorMessage.hidden = true;

            try {

                const response = await fetch(
                    `/api/reviews/${Number(a.review_id)}/like`,
                    {
                        method: liked ? 'DELETE' : 'PUT',
                        credentials: 'same-origin',
                        cache: 'no-store'
                    }
                );

                const data = await response.json();

                if (version !== feedVersion) return;

                if (response.status === 401) {
                    await window.PeliculeroAuth.refreshSession();
                    window.PeliculeroAuth.openLogin();
                    return;
                }

                if (!response.ok) {
                    throw new Error(
                        data.message ||
                        'No pudimos actualizar el me gusta.'
                    );
                }

                liked = Boolean(data.likedByMe);
                likesCount = Number(data.likesCount) || 0;

                updateLikeButton();

            } catch (error) {

                if (version !== feedVersion) return;

                errorMessage.textContent = error.message;
                errorMessage.hidden = false;

            } finally {

                likeButton.disabled = false;
            }
        });

        controls.append(
            likeButton,
            link(
                'Ver película',
                `/movie.html?id=${encodeURIComponent(a.tmdb_id)}#movie-reviews`,
                'feed-review-link'
            )
        );

        section.append(controls, errorMessage);

        return section;
    }

    function renderViewingActivity(a, info) {

        if (a.viewing_rating != null) {
            info.append(
                el('p', 'feed-rating', `★ ${a.viewing_rating}/10`)
            );
        }

        if (Number(a.is_rewatch) === 1) {
            info.append(
                el('span', 'feed-rewatch', '↻ Revisionado')
            );
        }

        if (a.viewed_at) {

            const date = new Date(`${a.viewed_at}T00:00:00Z`);

            if (Number.isFinite(date.getTime())) {

                const formatted = date.toLocaleDateString('es-AR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    timeZone: 'UTC'
                });

                const time = el(
                    'time',
                    'feed-viewing-date',
                    `Vista el ${formatted}`
                );

                time.dateTime = a.viewed_at;

                info.append(time);
            }
        }

        info.append(
            link(
                'Ver diario del usuario →',
                profileUrl(a.username),
                'feed-diary-link'
            )
        );
    }

    function activityCard(a) {
        const name=a.display_name||a.username, card=el('article','feed-card'), body=el('div','feed-body'), line=el('p');
        line.append(link(name,profileUrl(a.username)));
        const messages={movie_viewed:' registró una visualización.',review_created:' publicó una reseña.',watchlist_added:' agregó una película a su watchlist.',movie_watched:' vio una película.',movie_rated:' calificó una película.',favorites_updated:' actualizó sus películas favoritas.',user_followed:' empezó a seguir a '};
        line.append(document.createTextNode(messages[a.activity_type]||' realizó una actividad.'));
        if(a.activity_type==='user_followed' && a.target_username) line.append(link(a.target_display_name||a.target_username,profileUrl(a.target_username)),document.createTextNode('.'));
        if(a.activity_type==='favorites_updated') line.append(document.createTextNode(' '),link('Ver favoritas',profileUrl(a.username)));
        const time=el('time','feed-time',relativeDate(a.created_at)); const date=new Date(a.created_at); if(Number.isFinite(date.getTime())){time.dateTime=date.toISOString();time.title=date.toLocaleString('es-AR');}
        body.append(line,time);
        if(a.tmdb_id && a.movie_title){
            const url=`/movie.html?id=${encodeURIComponent(a.tmdb_id)}`, movie=el('div','feed-movie'), poster=link('Sin póster',url,'feed-poster');
            poster.setAttribute('aria-label',`Ver ${a.movie_title}`);
            if(a.poster_path){const img=el('img');img.alt='';img.loading='lazy';img.src=a.poster_path.startsWith('/')?`https://image.tmdb.org/t/p/w185${a.poster_path}`:a.poster_path;img.addEventListener('error',()=>{poster.textContent='Sin póster';},{once:true});poster.replaceChildren(img);}
            const info=el('div','feed-movie-info');info.append(link(a.movie_title,url,'feed-link feed-movie-title'));if(a.release_year)info.append(el('p','feed-year',a.release_year));if(a.activity_type==='movie_rated' && a.rating!=null)info.append(el('p','feed-rating',`★ ${a.rating}/10`));if(a.activity_type==='review_created' && a.personal_rating!=null)info.append(el('p','feed-rating',`★ ${a.personal_rating}/10`));if(a.activity_type==='movie_viewed' && a.viewing_id) renderViewingActivity(a,info);movie.append(poster,info);body.append(movie);
        }
        if (a.activity_type === 'review_created' && a.review_id) {
            body.append(renderReviewActivity(a));
        }

        card.append(avatar(name,a.username),body);return card;
    }
    function resetFeed(){feedVersion++;feedController?.abort();busy=false;page=0;hasMore=false;seen.clear();list.replaceChildren();list.setAttribute('aria-busy','false');for(const key of ['guest','toolbar','empty','error','more','loading'])$('feed-'+key).hidden=true;$('feed-refresh').disabled=false;}
    async function loadFeed(reset=false){
        if(reset)resetFeed(); if(busy)return;
        if(!sessionReady){$('feed-loading').hidden=false;return;}
        if(!window.PeliculeroAuth.isAuthenticated()){$('feed-guest').hidden=false;return;}
        if(page>0&&!hasMore)return;
        const version=feedVersion, next=page+1;busy=true;feedController=new AbortController();
        $('feed-toolbar').hidden=false;$('feed-loading').hidden=false;$('feed-error').hidden=true;$('feed-empty').hidden=true;$('feed-more').hidden=true;$('feed-refresh').disabled=true;list.setAttribute('aria-busy','true');
        try{
            const response=await fetch(`/api/activity/feed?page=${next}`,{credentials:'same-origin',signal:feedController.signal});
            const data=await response.json();if(version!==feedVersion)return;
            if(response.status===401){resetFeed();$('feed-guest').hidden=false;await window.PeliculeroAuth.refreshSession();return;}
            if(!response.ok)throw new Error(data.message||'No se pudo cargar la actividad.');
            for(const a of data.activities){const id=String(a.id);if(seen.has(id))continue;list.append(activityCard(a));seen.add(id);}
            page=next;hasMore=Boolean(data.pagination.hasMore);$('feed-empty').hidden=seen.size!==0;$('feed-more').hidden=!hasMore;
        }catch(error){if(version!==feedVersion||error.name==='AbortError')return;$('feed-error-message').textContent=error.message;$('feed-error').hidden=false;}
        finally{if(version===feedVersion){busy=false;$('feed-loading').hidden=true;$('feed-refresh').disabled=false;list.setAttribute('aria-busy','false');}}
    }
    function selectTab(explore){$('activity-tab').setAttribute('aria-pressed',String(!explore));$('explore-tab').setAttribute('aria-pressed',String(explore));$('activity-panel').hidden=explore;$('explore-panel').hidden=!explore;}
    $('activity-tab').addEventListener('click',()=>selectTab(false));$('explore-tab').addEventListener('click',()=>selectTab(true));$('feed-explore').addEventListener('click',()=>{selectTab(true);input.focus();});
    $('feed-login').addEventListener('click',()=>window.PeliculeroAuth.openLogin());$('feed-register').addEventListener('click',()=>window.PeliculeroAuth.openRegister());$('feed-refresh').addEventListener('click',()=>loadFeed(true));$('feed-more').addEventListener('click',()=>loadFeed());$('feed-retry').addEventListener('click',()=>loadFeed());
    document.addEventListener('auth:changed',()=>{sessionReady=true;loadFeed(true);});
    initialSearch();
    if(window.PeliculeroAuth.isAuthenticated() || !$('guest-navigation').hidden){sessionReady=true;loadFeed(true);}
})();



