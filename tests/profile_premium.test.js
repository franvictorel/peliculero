const {test}=require('node:test');const assert=require('node:assert/strict');
function mock(path,exports){const p=require.resolve(path);require.cache[p]={id:p,filename:p,loaded:true,exports};}
const repo={getProfileStats:async()=>({}),getFavoriteMovies:async()=>[],getRecentActivity:async()=>[]};
mock('../src/repositories/profile_repository',repo);mock('../src/services/tmdb_service',{});mock('../src/services/metadata_service',{});mock('../src/services/recommendation_cache_service',{});mock('../src/repositories/library_repository',{});
const c=require('../src/controllers/profile_controller');
function response(){return {headers:{},set(k,v){this.headers[k]=v;return this;},status(n){this.code=n;return this;},json(b){this.body=b;return this;}};}
for(const value of [0,1,'1',null])test(`public premium flag ${value}`,async()=>{repo.findProfileByUsername=async()=>({id:7,username:'tester',isPremium:value});const r=response();await c.getProfile({params:{username:'tester'}},r);assert.equal(r.code,200);assert.equal(r.body.profile.isPremium,Number(value)===1);assert.equal(r.headers['Cache-Control'],'no-store');assert.ok(!('premium_until' in r.body.profile));});
test('edit retains premium flag',async()=>{repo.updateProfile=async()=>({id:7,isPremium:1});const r=response();await c.updateProfile({user:{id:7},body:{displayName:'Test',bio:''}},r);assert.equal(r.code,200);assert.equal(r.body.profile.isPremium,true);});
