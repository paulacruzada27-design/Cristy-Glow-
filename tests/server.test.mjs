import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../netlify/functions/store.mjs';
import {STATUS} from '../public/catalog.mjs';
test('online function workflow with shared mock Netlify Blob and separate sessions',async()=>{
 process.env.CRISTYGLOW_SESSION_SECRET='test-only-secret-with-at-least-32-characters';
 process.env.CRISTYGLOW_ADMIN_PASSWORD='test-only-admin-password';
 let data=null,etag='0';
 const handler=createHandler(()=>({
   getWithMetadata:async()=>data?{data:structuredClone(data),etag}:null,
   setJSON:async(_key,next,opts)=>{if((opts.onlyIfNew&&data)||(opts.onlyIfMatch&&opts.onlyIfMatch!==etag))return {modified:false};data=structuredClone(next);etag=String(Number(etag)+1);return {modified:true};}
 }));
 async function call(action,data={},token=''){const r=await handler(new Request('https://example.test/.netlify/functions/store',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({action,data})}));return {status:r.status,body:await r.json()}}
 assert.equal((await call('health')).body.ready,true);
 const a=(await call('register',{name:'Fictional buyer',email:'buyer@example.test',password:'test-password-123'})).body.token;
 const b=(await call('login',{email:'admin@cristyglow.com',password:'test-only-admin-password'})).body.token;
 assert.ok(a&&b);
 const o=(await call('order',{recipient:'Sample',phone:'09123456789',address:'Test only',cart:{BR001:1},voucher:'GLOW10'},a)).body;
 assert.ok(o.id);assert.equal((await call('view',{},b)).body.orders.length,1);
 assert.equal((await call('view')).body.orders.length,0);
 assert.equal((await call('status',{id:o.id,status:'Preparing'},a)).status,400);
 for(const status of STATUS.slice(1))assert.equal((await call('status',{id:o.id,status},b)).status,200);
 const customer=(await call('view',{},a)).body;assert.equal(customer.orders[0].status,'Delivered');
 const rev=await call('review',{orderId:o.id,productId:'BR001',rating:5,comment:'Lovely sample!'},a);assert.equal(rev.status,200);
 const pub=(await call('view')).body;assert.equal(pub.reviews.length,1);assert.equal(pub.reviews[0].orderId,undefined);assert.equal(pub.customers.length,0);assert.equal(pub.orders.length,0);
});
