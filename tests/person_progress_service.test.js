const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/person_progress_service');
const movies = [
    {id:1, releaseDate:'2000-01-01', rating:8, voteCount:200},
    {id:2, releaseDate:'2010-01-01', rating:7, voteCount:300},
    {id:3, releaseDate:'2020-01-01', rating:10, voteCount:10},
    {id:4, releaseDate:'9999-01-01', rating:10, voteCount:1000},
    {id:5, releaseDate:null, rating:9, voteCount:200}
];
const personal = () => service.attachUserStatuses(movies,[{tmdb_id:'1',status:'watched',personal_rating:9},{tmdb_id:2,status:'watchlist'},{tmdb_id:4,status:'watchlist'}]);
const ids = rows => rows.map(m=>m.id);
test('release date distinguishes released, future and unknown',()=>{
    assert.deepEqual(movies.map(service.isReleased),[true,true,true,false,false]);
    assert.equal(service.isReleased({releaseDate:new Date().toISOString().slice(0,10)}),true);
});
test('attach statuses normalizes database IDs and preserves inputs',()=>{
    const rows=personal();
    assert.equal(rows[0].userStatus,'watched'); assert.equal(rows[0].personalRating,9);
    assert.equal(rows[1].personalRating,null); assert.equal(rows[2].userStatus,null);
    assert.equal(rows[3].isReleased,false); assert.equal(Object.hasOwn(movies[0],'userStatus'),false);
});
test('progress counts only released films and rounds percentage',()=>{
    assert.deepEqual(service.calculateProgress(personal()),{total:3,watched:1,watchlist:1,remaining:2,percentage:33});
});
test('empty or unreleased filmography has zero progress',()=>{
    for(const rows of [[],movies.slice(3)]) assert.deepEqual(service.calculateProgress(rows),{total:0,watched:0,watchlist:0,remaining:0,percentage:0});
});
test('complete filmography reaches 100 percent',()=>{
    assert.equal(service.calculateProgress(movies.slice(0,3).map(m=>({...m,userStatus:'watched'}))).percentage,100);
});
for(const [status,expected] of [['all',[1,2,3,4,5]],['watched',[1]],['watchlist',[2,4]],['unwatched',[2,3]]]){
    test(`filter ${status}`,()=>assert.deepEqual(ids(service.filterByStatus(personal(),status)),expected));
}
for(const [sort,expected] of [['relevance',[1,2,3,4,5]],['newest',[3,2,1,4,5]],['oldest',[1,2,3,4,5]],['rating',[1,2,3,4,5]]]){
    test(`sort ${sort} without mutating input`,()=>{const input=personal();assert.deepEqual(ids(service.sortMovies(input,sort)),expected);assert.deepEqual(ids(input),[1,2,3,4,5]);});
}
test('rating ties use vote count then ID',()=>{
    const input=[{...movies[0],id:8},{...movies[0],id:7},{...movies[0],id:9,voteCount:500}];
    assert.deepEqual(ids(service.sortMovies(input,'rating')),[9,7,8]);
});
