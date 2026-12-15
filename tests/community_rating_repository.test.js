const test=require('node:test');
const assert=require('node:assert/strict');
const {pool}=require('../src/config/database');
const repository=require('../src/repositories/community_rating_repository');
test('queries grouped valid watched ratings with bound ID',async t=>{
    const rows=[{rating:8,votes:2}];const mock=t.mock.method(pool,'execute',async(sql,params)=>{
        assert.deepEqual(params,[157336]);assert.match(sql,/COUNT\(\*\) AS votes/i);assert.match(sql,/INNER JOIN user_movies um\s+ON um.movie_id = m.id/i);assert.match(sql,/m.tmdb_id = \?/);assert.match(sql,/um.status = 'watched'/);assert.match(sql,/um.personal_rating BETWEEN 1 AND 10/);assert.match(sql,/GROUP BY um.personal_rating/i);return [rows,[]];
    });assert.deepEqual(await repository.getRatingDistribution(157336),rows);assert.equal(mock.mock.callCount(),1);
});
test('returns empty rows',async t=>{t.mock.method(pool,'execute',async()=>[[],[]]);assert.deepEqual(await repository.getRatingDistribution(1),[]);});
test('propagates SQL failure',async t=>{t.mock.method(pool,'execute',async()=>{throw new Error('SQL failure');});await assert.rejects(repository.getRatingDistribution(1),/SQL failure/);});
