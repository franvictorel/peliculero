const {test}=require('node:test');const assert=require('node:assert/strict');
const p=require.resolve('../src/config/database');const pool={};require.cache[p]={id:p,filename:p,loaded:true,exports:{pool}};
const {requirePremium}=require('../src/middlewares/premium_middleware');
function response(){return {headers:{},set(k,v){this.headers[k]=v;return this;},status(n){this.code=n;return this;},json(b){this.body=b;return this;}};}
test('guest rejected before database',async()=>{pool.execute=async()=>assert.fail('unexpected database call');const r=response();await requirePremium({},r,()=>assert.fail('next'));assert.equal(r.code,401);});
test('active subscription',async()=>{pool.execute=async(sql,args)=>{assert.match(sql,/premium_until\s*>\s*UTC_TIMESTAMP\(\)/i);assert.deepEqual(args,[7]);return [[{id:7}]];};const r=response();let next=0;await requirePremium({user:{id:7}},r,()=>next++);assert.equal(next,1);assert.equal(r.headers['Cache-Control'],'private, no-store');});
test('no active subscription (free or expired)',async()=>{pool.execute=async()=>[[]];const r=response();await requirePremium({user:{id:7}},r,()=>assert.fail('next'));assert.equal(r.code,403);assert.equal(r.body.code,'PREMIUM_REQUIRED');});
test('database failure denies access',async()=>{pool.execute=async()=>{throw Error('db');};const r=response();await requirePremium({user:{id:7}},r,()=>assert.fail('next'));assert.equal(r.code,500);});
