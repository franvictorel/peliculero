const test=require('node:test');
const assert=require('node:assert/strict');
const service=require('../src/services/community_rating_service');
const controller=require('../src/controllers/community_rating_controller');
function response(){return {statusCode:200,body:null,headers:{},status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;},set(name,value){this.headers[name]=value;return this;}};}
for(const id of ['0','-1','1.5','abc','4294967296','1e2',' 1','',123,undefined]){
    test(`invalid movie ID ${JSON.stringify(id)}`,async t=>{
        const mock=t.mock.method(service,'getCommunityRating',async()=>{});const res=response();await controller.getCommunityRating({params:{id}},res);assert.equal(res.statusCode,400);assert.equal(mock.mock.callCount(),0);assert.equal(res.headers['Cache-Control'],'no-store');
    });
}
for(const id of ['157336','4294967295']){
    test(`public rating for ${id}`,async t=>{
        const result=service.calculateRatingSummary([]);t.mock.method(service,'getCommunityRating',async value=>{assert.equal(value,Number(id));return result;});const res=response();await controller.getCommunityRating({params:{id}},res);assert.equal(res.statusCode,200);assert.deepEqual(res.body,{tmdbId:Number(id),...result});assert.equal(res.headers['Cache-Control'],'no-store');
    });
}
test('database failure returns generic 500',async t=>{
    t.mock.method(service,'getCommunityRating',async()=>{throw new Error('private database details');});t.mock.method(console,'error',()=>{});const res=response();await controller.getCommunityRating({params:{id:'1'}},res);assert.equal(res.statusCode,500);assert.equal(res.headers['Cache-Control'],'no-store');assert.deepEqual(res.body,{error:'No se pudieron obtener las calificaciones de la comunidad.'});
});
