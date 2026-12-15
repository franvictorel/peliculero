const test = require('node:test');
const assert = require('node:assert/strict');
const {pool} = require('../src/config/database');
const repository = require('../src/repositories/person_repository');
test('empty IDs skip database',async t=>{
    const execute=t.mock.method(pool,'execute',async()=>assert.fail('Unexpected query'));
    assert.deepEqual(await repository.getUserMovieStatuses(7,[]),[]);
    assert.equal(execute.mock.callCount(),0);
});
test('query scopes statuses to user and parameterizes movie IDs',async t=>{
    const rows=[{tmdb_id:12,status:'watched',personal_rating:8}];
    t.mock.method(pool,'execute',async(sql,params)=>{
        assert.match(sql,/INNER JOIN movies m\s+ON m.id = um.movie_id/);
        assert.match(sql,/WHERE um.user_id = \?\s+AND m.tmdb_id IN \(\?, \?\)/);
        assert.deepEqual(params,[7,12,34]);return [rows];
    });
    assert.deepEqual(await repository.getUserMovieStatuses(7,[12,34]),rows);
});
test('database failure propagates',async t=>{
    t.mock.method(pool,'execute',async()=>{throw new Error('DB unavailable');});
    await assert.rejects(repository.getUserMovieStatuses(7,[12]),/DB unavailable/);
});
