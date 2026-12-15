const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/person_service');
const repository = require('../src/repositories/person_repository');
const tmdb = require('../src/services/tmdb_service');
const credit=(id,extra={})=>({id,title:`Film ${id}`,original_title:`Film ${id}`,release_date:'2000-01-01',vote_count:200,popularity:10,vote_average:8,...extra});
const ok=data=>({ok:true,json:async()=>data});
test('normalization deduplicates roles and characters',()=>{
    const c=credit(910001);const rows=service.normalizeFilmography({cast:[{...c,character:'A'},{...c,character:'A'},{...c,character:'B'}],crew:[{...c,job:'Director'},{...c,department:'Writing'},{...c,job:'Producer'},{...c,job:'Executive Producer'}]});
    assert.equal(rows.length,1);assert.deepEqual(rows[0].roles,['actor','director','writer','producer']);assert.deepEqual(rows[0].characters,['A','B']);assert.equal(rows[0].year,'2000');
});
test('normalization ignores invalid IDs, adult films and unsupported crew roles',()=>{
    assert.deepEqual(service.normalizeFilmography({cast:[credit(0),credit(-1),credit('12'),credit(1.5),credit(3,{adult:true})],crew:[credit(4,{job:'Editor'})]}),[]);
});
test('normalization puts released and relevant films first',()=>{
    const rows=service.normalizeFilmography({cast:[credit(910003,{release_date:'9999-01-01',vote_count:100000}),credit(910002,{vote_count:10}),credit(910001,{vote_count:10000})]});assert.deepEqual(rows.map(m=>m.id),[910001,910002,910003]);
});
test('empty credits normalize to empty array',()=>assert.deepEqual(service.normalizeFilmography({}),[]));
test('Spanish biography and profile metadata',async t=>{
    const fetch=t.mock.method(globalThis,'fetch',async url=>{assert.equal(url.pathname,'/3/person/123');assert.equal(url.searchParams.get('language'),'es-AR');return ok({id:123,name:'Artist',biography:'Biografía',profile_path:'/a.jpg',known_for_department:'Acting',imdb_id:'nm123'});});
    const person=await service.getPersonDetails(123);assert.equal(person.biographyLanguage,'es');assert.equal(person.biography,'Biografía');assert.equal(person.photo,'https://image.tmdb.org/t/p/w500/a.jpg');assert.equal(person.imdbId,'nm123');assert.equal(fetch.mock.callCount(),1);
});
test('English biography fallback',async t=>{
    t.mock.method(globalThis,'fetch',async url=>ok({id:123,name:'Artist',biography:url.searchParams.get('language')==='en-US'?'English bio':''}));
    const person=await service.getPersonDetails(123);assert.equal(person.biographyLanguage,'en');assert.equal(person.biography,'English bio');
});
test('failed biography fallback preserves profile',async t=>{
    t.mock.method(globalThis,'fetch',async url=>{if(url.searchParams.get('language')==='en-US')throw new Error('offline');return ok({id:123,name:'Artist'});});
    const person=await service.getPersonDetails(123);assert.equal(person.name,'Artist');assert.equal(person.biographyLanguage,null);assert.equal(person.biography,'');
});
test('TMDB 404 propagates',async t=>{t.mock.method(globalThis,'fetch',async()=>({ok:false,status:404}));await assert.rejects(service.getPersonDetails(123),/TMDB API error: 404/);});
test('guest filmography paginates before localization and skips SQL',async t=>{
    const cast=[credit(920001),credit(920002),credit(920003)];t.mock.method(globalThis,'fetch',async url=>{assert.equal(url.pathname,'/3/person/123/movie_credits');return ok({cast});});
    const repo=t.mock.method(repository,'getUserMovieStatuses',async()=>{});
    const details=t.mock.method(tmdb,'getMovieDetails',async id=>({title:`Localized ${id}`,poster:'/localized.jpg'}));
    const result=await service.getFilmography(123,{page:2,pageSize:1});assert.equal(repo.mock.callCount(),0);assert.equal(details.mock.callCount(),1);assert.equal(result.movies[0].id,920002);assert.equal(result.movies[0].title,'Localized 920002');assert.equal(result.progress,null);assert.equal(result.counts.actor,3);assert.deepEqual(result.pagination,{page:2,pageSize:1,totalResults:3,totalPages:3,hasMore:true});
});
test('role progress is independent of status filter and pagination',async t=>{
    const a=credit(930001),b=credit(930002),c=credit(930003),d=credit(930004,{release_date:'9999-01-01'});
    t.mock.method(globalThis,'fetch',async()=>ok({cast:[a],crew:[a,b,c,d].map(x=>({...x,job:'Director'}))}));
    t.mock.method(repository,'getUserMovieStatuses',async(user,ids)=>{assert.equal(user,7);assert.deepEqual(ids,[930001,930002,930003,930004]);return [{tmdb_id:a.id,status:'watched',personal_rating:9},{tmdb_id:b.id,status:'watchlist'}];});
    t.mock.method(tmdb,'getMovieDetails',async id=>({title:`Localized ${id}`}));
    const result=await service.getFilmography(123,{role:'director',userId:7,status:'watched',pageSize:1});
    assert.deepEqual(result.progress,{total:3,watched:1,watchlist:1,remaining:2,percentage:33});assert.deepEqual(result.counts,{all:4,actor:1,director:4,writer:0,producer:0});assert.equal(result.movies[0].personalRating,9);assert.equal(result.pagination.totalResults,1);assert.equal(result.pagination.hasMore,false);
});
test('localization failure retains original movie',async t=>{
    t.mock.method(globalThis,'fetch',async()=>ok({cast:[credit(940001,{poster_path:'/original.jpg'})]}));t.mock.method(tmdb,'getMovieDetails',async()=>{throw new Error('offline');});
    const result=await service.getFilmography(123);assert.equal(result.movies[0].title,'Film 940001');assert.equal(result.movies[0].poster,'https://image.tmdb.org/t/p/w500/original.jpg');
});
