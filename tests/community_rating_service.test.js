const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/community_rating_service');
const repository = require('../src/repositories/community_rating_repository');
const summarize = service.calculateRatingSummary;
test('empty distribution has ten ordered zero bins', () => {
    const result = summarize([]);
    assert.deepEqual(result, {average:null,totalVotes:0,isOfficial:false,minimumVotes:100,votesUntilOfficial:100,distribution:Array.from({length:10},(_,i)=>({rating:i+1,votes:0,percentage:0}))});
});
for (const count of [1,99,100,101]) {
    test(`official threshold with ${count} votes`, () => {
        const r = summarize([{rating:9,votes:count}]);
        assert.equal(r.totalVotes,count);
        assert.equal(r.isOfficial,count>=100);
        assert.equal(r.average,count>=100?9:null);
        assert.equal(r.votesUntilOfficial,Math.max(0,100-count));
        assert.equal(r.distribution[8].percentage,100);
    });
}
test('weighted average, not average of groups',()=>{
    const r=summarize([{rating:10,votes:80},{rating:5,votes:20}]);
    assert.equal(r.average,9);assert.equal(r.distribution[9].percentage,80);assert.equal(r.distribution[4].percentage,20);
});
test('rounds average to one decimal',()=>assert.equal(summarize([{rating:8,votes:66},{rating:9,votes:34}]).average,8.3));
test('rounds percentages independently',()=>assert.deepEqual(summarize([{rating:1,votes:1},{rating:2,votes:1},{rating:3,votes:1}]).distribution.slice(0,3).map(x=>x.percentage),[33.3,33.3,33.3]));
test('accepts numeric strings from SQL',()=>assert.equal(summarize([{rating:'10',votes:'100'}]).average,10));
test('combines duplicate bins',()=>assert.equal(summarize([{rating:7,votes:40},{rating:7,votes:60}]).distribution[6].votes,100));
for(const row of [{rating:0,votes:1},{rating:11,votes:1},{rating:1.5,votes:1},{rating:'bad',votes:1},{rating:5,votes:-1},{rating:5,votes:1.5},{rating:5,votes:Infinity},{rating:5,votes:Number.MAX_SAFE_INTEGER+1}]){
    test(`rejects invalid distribution ${JSON.stringify(row)}`,()=>assert.throws(()=>summarize([row]),/Invalid rating distribution/));
}
test('fresh reads reflect changed and removed votes',async t=>{
    let rows=[{rating:10,votes:100}];
    const mock=t.mock.method(repository,'getRatingDistribution',async id=>{assert.equal(id,157336);return rows;});
    assert.equal((await service.getCommunityRating(157336)).average,10);
    rows=[{rating:10,votes:99},{rating:7,votes:1}];
    const changed=await service.getCommunityRating(157336);assert.equal(changed.totalVotes,100);assert.equal(changed.distribution[6].votes,1);
    rows=[{rating:10,votes:99}];
    const removed=await service.getCommunityRating(157336);assert.equal(removed.average,null);assert.equal(removed.totalVotes,99);assert.equal(mock.mock.callCount(),3);
});
test('propagates repository failure',async t=>{t.mock.method(repository,'getRatingDistribution',async()=>{throw new Error('database failure');});await assert.rejects(service.getCommunityRating(1),/database failure/);});
