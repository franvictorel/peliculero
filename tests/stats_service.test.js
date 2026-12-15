const {test}=require('node:test');
const assert=require('node:assert/strict');
const repoPath=require.resolve('../src/repositories/stats_repository');
const repo={};
require.cache[repoPath]={id:repoPath,filename:repoPath,loaded:true,exports:repo};
const s=require('../src/services/stats_service');
const now=new Date('2027-01-01T01:00:00Z');
for(const [period,zone,expected] of [
 ['all','UTC',{}],['year','UTC',{from:'2027-01-01',to:'2028-01-01'}],['month','UTC',{from:'2027-01-01',to:'2027-02-01'}],['month','America/Argentina/Buenos_Aires',{from:'2026-12-01',to:'2027-01-01'}],['year','America/Argentina/Buenos_Aires',{from:'2026-01-01',to:'2027-01-01'}]]){
 test(`period ${period} ${zone}`,()=>assert.deepEqual(s.resolvePeriod(period,zone,now),expected));
}
test('invalid period',()=>assert.throws(()=>s.resolvePeriod('week')));
test('invalid timezone',()=>assert.throws(()=>s.resolvePeriod('all','Invalid/Zone')));
test('library decimals',()=>assert.deepEqual(s.normalizeLibrary({unique_movies:'85',rated_movies:'80',average_rating:'7.725'}),{uniqueMovies:85,ratedMovies:80,averageRating:7.7}));
test('empty library',()=>assert.deepEqual(s.normalizeLibrary({}),{uniqueMovies:0,ratedMovies:0,averageRating:null}));
test('diary partial runtime',()=>assert.deepEqual(s.normalizeDiary({total_viewings:'3',unique_movies:2,cinema_days:2,rewatches:'1',rated_viewings:2,average_rating:'8.55',total_minutes:'200',average_runtime:'100',viewings_with_runtime:2}),{totalViewings:3,uniqueMovies:2,cinemaDays:2,rewatches:1,ratedViewings:2,averageRating:8.6,totalMinutes:200,averageRuntime:100,viewingsWithRuntime:2,viewingsWithoutRuntime:1,runtimeCoverage:66.7}));
test('empty diary',()=>{const d=s.normalizeDiary({});assert.equal(d.runtimeCoverage,null);assert.equal(d.averageRating,null);assert.equal(d.totalMinutes,0);});
test('missing all runtimes',()=>assert.equal(s.normalizeDiary({total_viewings:2}).runtimeCoverage,0));
test('distribution ten bins',()=>{const d=s.normalizeDistribution([{rating:9,total:'2'},{rating:10,total:1},{rating:11,total:99}]);assert.equal(d.length,10);assert.deepEqual(d[8],{rating:9,total:2,percentage:66.7});assert.equal(d[9].percentage,33.3);});
test('empty distribution',()=>assert.ok(s.normalizeDistribution([]).every(x=>x.total===0&&x.percentage===0)));
test('historical gaps',()=>{const a=s.normalizeMonthlyActivity([{month:'2026-11',total_viewings:1},{month:'2027-01',total_viewings:2}]);assert.deepEqual(a.map(x=>[x.month,x.totalViewings]),[['2026-11',1],['2026-12',0],['2027-01',2]]);});
test('empty history',()=>assert.deepEqual(s.normalizeMonthlyActivity([]),[]));
test('empty year',()=>assert.equal(s.normalizeMonthlyActivity([],{from:'2026-01-01',to:'2027-01-01'}).length,12));
test('empty month',()=>assert.equal(s.normalizeMonthlyActivity([],{from:'2026-12-01',to:'2027-01-01'}).length,1));
test('genres numeric conversion',()=>assert.deepEqual(s.normalizeGenres([{id:'12',name:'Aventura',unique_movies:'2',total_viewings:'3'}]),[{id:12,name:'Aventura',uniqueMovies:2,totalViewings:3}]));
test('personal stats forwards owner and range',async()=>{const calls=[];for(const name of ['getLibrarySummary','getDiarySummary','getRatingDistribution','getMonthlyActivity','getTopGenres'])repo[name]=async(...args)=>{calls.push([name,args]);return name.endsWith('Summary')?{}:[];};const result=await s.getPersonalStats(7,{period:'year',timeZone:'UTC'});assert.deepEqual(calls[0][1],[7]);for(const [,args] of calls.slice(1))assert.deepEqual(args,[7,result.range]);assert.equal(result.monthlyActivity.length,12);});
test('repository failure propagates',async()=>{repo.getLibrarySummary=async()=>{throw Error('db');};await assert.rejects(s.getPersonalStats(7),/db/);});
