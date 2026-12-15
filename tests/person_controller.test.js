const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/person_service');
const controller = require('../src/controllers/person_controller');
function response(){return {statusCode:200,body:null,headers:{},status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;},set(name,value){this.headers[name]=value;return this;}};}
function request(query={},user){return {params:{id:'123'},query,user};}
for(const id of ['0','-1','1.5','abc','4294967296',123]){
    test(`invalid artist ID ${JSON.stringify(id)}`,async t=>{
        const a=t.mock.method(service,'getPersonDetails',async()=>{});
        const b=t.mock.method(service,'getFilmography',async()=>{});
        const req=request();req.params.id=id;
        for(const handler of [controller.getPersonDetails,controller.getFilmography]){const res=response();await handler(req,res);assert.equal(res.statusCode,400);}
        assert.equal(a.mock.callCount(),0);assert.equal(b.mock.callCount(),0);
    });
}
for(const query of [{role:'camera'},{status:'bad'},{sort:'bad'},{page:'0'},{page:'501'},{page:'1.5'},{page:['1']},{role:['actor']},{status:['all']},{sort:['rating']}]){
    test(`rejects query ${JSON.stringify(query)}`,async t=>{
        const mock=t.mock.method(service,'getFilmography',async()=>{});
        const res=response();await controller.getFilmography(request(query),res);
        assert.equal(res.statusCode,400);assert.equal(mock.mock.callCount(),0);
    });
}
test('public artist details',async t=>{
    const person={id:123,name:'Artist'};t.mock.method(service,'getPersonDetails',async id=>{assert.equal(id,123);return person;});
    const res=response();await controller.getPersonDetails(request(),res);assert.equal(res.statusCode,200);assert.deepEqual(res.body,{person});
});
test('guest filmography defaults and no-store',async t=>{
    const result={movies:[],progress:null};t.mock.method(service,'getFilmography',async(id,options)=>{assert.equal(id,123);assert.deepEqual(options,{role:'all',page:1,status:'all',sort:'relevance',userId:null});return result;});
    const res=response();await controller.getFilmography(request(),res);assert.equal(res.statusCode,200);assert.deepEqual(res.body,result);assert.equal(res.headers['Cache-Control'],'private, no-store');
});
test('authenticated filmography ignores user ID from query',async t=>{
    t.mock.method(service,'getFilmography',async(id,options)=>{assert.equal(id,123);assert.deepEqual(options,{role:'director',page:2,status:'watched',sort:'rating',userId:7});return {movies:[]};});
    const res=response();await controller.getFilmography(request({role:'director',page:'2',status:'watched',sort:'rating',userId:'999'},{id:7}),res);assert.equal(res.statusCode,200);
});
for(const status of ['watched','watchlist','unwatched']){
    test(`guest cannot filter ${status}`,async t=>{const mock=t.mock.method(service,'getFilmography',async()=>{});const res=response();await controller.getFilmography(request({status}),res);assert.equal(res.statusCode,401);assert.equal(mock.mock.callCount(),0);});
}
for(const [method,code,message] of [['getPersonDetails',404,'TMDB API error: 404'],['getPersonDetails',502,'network error'],['getFilmography',404,'TMDB API error: 404'],['getFilmography',502,'database error']]){
    test(`${method} maps failure to ${code}`,async t=>{t.mock.method(service,method,async()=>{throw new Error(message);});t.mock.method(console,'error',()=>{});const res=response();await controller[method](request(),res);assert.equal(res.statusCode,code);});
}
