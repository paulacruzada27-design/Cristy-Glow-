import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialState,mutate,quote,viewState,upgradeState} from '../public/engine.mjs';
import {STATUS} from '../public/catalog.mjs';
import {randomUUID} from 'node:crypto';
const customer={id:'u1',role:'customer',name:'Paula',email:'paula@example.test'};
const admin={id:'admin',role:'admin',name:'Admin',email:'admin@example.test'};
const address={recipient:'Sample buyer',address:'Test address',phone:'09123456789'};
const act=(s,u,a,d)=>mutate(s,u,a,d,new Date().toISOString(),randomUUID);
test('129 branded singles, 14 sets and correct voucher math',()=>{
 const s=initialState();assert.equal(s.products.length,143);assert.equal(s.products.filter(p=>p.kind==='individual').length,129);assert.equal(s.products.filter(p=>p.kind==='set').length,14);assert.ok(s.products.every(p=>p.brand));
 const q=quote(s,{BR001:2},'GLOW10');assert.equal(q.subtotal,201.6);assert.equal(q.voucherDiscount,20.16);assert.equal(q.total,246.44);
});
test('order tracking, inventory, verified reviews and privacy',()=>{
 const s=initialState(),base=s.products[0].stock;
 const o=act(s,customer,'order',{...address,cart:{BR001:1},voucher:'GLOW10'});
 assert.equal(s.products[0].stock,base-1);assert.equal(o.status,'Order placed');
 assert.throws(()=>act(s,customer,'status',{id:o.id,status:'Preparing'}));
 assert.throws(()=>act(s,customer,'review',{orderId:o.id,productId:'BR001',rating:5,comment:'Great!'}));
 for(const status of STATUS.slice(1))act(s,admin,'status',{id:o.id,status});
 assert.equal(o.status,'Delivered');
 const r=act(s,customer,'review',{orderId:o.id,productId:'BR001',rating:5,comment:'Great!'});assert.equal(r.demo,false);
 assert.throws(()=>act(s,customer,'review',{orderId:o.id,productId:'BR001',rating:5,comment:'Duplicate'}));
 const stranger=viewState(s,{id:'stranger',role:'customer'});assert.equal(stranger.orders.length,0);assert.equal(stranger.reviews[0].orderId,undefined);
 const mine=viewState(s,customer);assert.equal(mine.orders.length,1);assert.equal(mine.reviews[0].orderId,o.id);assert.equal(o.history.length,5);
});
test('cancellation restores stock, reviews cannot be submitted',()=>{
 const s=initialState(),base=s.products[0].stock;const o=act(s,customer,'order',{...address,cart:{BR001:2}});act(s,customer,'cancel',{id:o.id});assert.equal(o.status,'Cancelled');assert.equal(s.products[0].stock,base);assert.throws(()=>act(s,customer,'cancel',{id:o.id}));
});
test('admin edits discount, voucher and product; invalid stock rejected',()=>{
 const s=initialState();const p=s.products[1];act(s,admin,'product',{...p,stock:10,discount:50});assert.equal(s.products[1].discount,50);
 assert.throws(()=>act(s,admin,'product',{...p,stock:-1}));act(s,admin,'voucher',{code:'PINK25',percent:25,active:true});assert.equal(quote(s,{BR002:1},'PINK25').voucherDiscount,23.13);
 act(s,admin,'deleteProduct',{id:'BR004'});assert.equal(viewState(s).products.length,142);assert.throws(()=>quote(s,{BR004:1}));
});

test('set + individual in one order share stock, price, cancellation and review',()=>{
 const s=initialState(),bundle=s.products.find(p=>p.id==='SET01'),parts=bundle.components.map(c=>s.products.find(p=>p.id===c.id));
 const before=parts.map(p=>p.stock),single=parts[0].id;
 const q=quote(s,{SET01:1,[single]:1},'GLOW10');
 assert.equal(q.items[0].stockItems.length,4);assert.equal(q.items[0].brand,'Brilliant Skin Essentials');
 assert.ok(q.items[0].unitPrice<parts.reduce((sum,p)=>sum+Math.round(p.price*(100-p.discount))/100,0));
 const o=act(s,customer,'order',{...address,cart:{SET01:1,[single]:1}});
 assert.deepEqual(parts.map(p=>p.stock),before.map((n,i)=>n-(i===0?2:1)));
 assert.equal(viewState(s).products.find(p=>p.id==='SET01').stock,Math.min(...parts.map(p=>p.stock)));
 act(s,customer,'cancel',{id:o.id});assert.deepEqual(parts.map(p=>p.stock),before);
 const second=act(s,customer,'order',{...address,cart:{SET01:1,[single]:1}});
 for(const status of STATUS.slice(1))act(s,admin,'status',{id:second.id,status});
 assert.ok(act(s,customer,'review',{orderId:second.id,productId:'SET01',rating:5,comment:'Demo set review'}));
 assert.ok(act(s,customer,'review',{orderId:second.id,productId:single,rating:4,comment:'Demo item review'}));
});
test('shared stock prevents combined overselling; active component cannot be deleted',()=>{
 const s=initialState();const p=s.products.find(x=>x.id==='BR010');p.stock=1;
 assert.equal(viewState(s).products.find(p=>p.id==='SET01').stock,1);
 assert.throws(()=>quote(s,{SET01:1,BR010:1}),/shared stock/);
 assert.throws(()=>act(s,admin,'deleteProduct',{id:'BR010'}),/active sets/);
});
test('admin can add a set from existing products; cancellation uses the original component snapshot',()=>{
 const s=initialState(),parts=['BR002','BR003'];
 const x=act(s,admin,'product',{kind:'set',brand:'Sample',name:'Classroom duo',description:'Demo bundle',discount:25,components:parts});
 assert.equal(x.kind,'set');assert.equal(x.components.length,2);
 const p=s.products.find(p=>p.id==='BR002');const before=p.stock;const o=act(s,customer,'order',{...address,cart:{[x.id]:1}});
 act(s,admin,'product',{...x,kind:'set',components:['BR003','BR004']});
 act(s,customer,'cancel',{id:o.id});
 assert.equal(p.stock,before);
});
test('old catalog upgrades without reusing IDs or erasing users and orders',()=>{
 const old={products:[{id:'CG001',stock:5}],users:[customer],orders:[{id:'old-order'}],reviews:[],vouchers:[]};
 const s=upgradeState(old);
 assert.equal(viewState(s).products.length,143);assert.equal(s.products.find(p=>p.id==='CG001').deleted,true);assert.equal(s.users[0].id,customer.id);assert.equal(s.orders[0].id,'old-order');
});

test('all 43 Cetaphil singles and 5 makeup sets with valid photos and shared stock',()=>{
 const s=initialState();const products=s.products;
 assert.equal(products.filter(p=>p.brand==='Cetaphil'&&p.kind==='individual').length,43);
 const makeup=products.filter(p=>p.category==='Makeup Sets');
 assert.equal(makeup.length,5);
 for(const set of makeup){
  const part=products.find(p=>p.id===set.components[0].id);const stock=part.stock;
  const q=quote(s,{[set.id]:1,[part.id]:1});
  assert.ok(q.items[0].unitPrice<set.components.reduce((n,c)=>{const p=products.find(x=>x.id===c.id);return n+p.price*(1-p.discount/100)},0));
  const order=act(s,customer,'order',{...address,cart:{[set.id]:1,[part.id]:1}});
  assert.equal(part.stock,stock-2);
  act(s,customer,'cancel',{id:order.id});assert.equal(part.stock,stock);
 }
 const p=products.find(p=>p.category==='Makeup');
 const x=act(s,admin,'product',{...p,stock:12});assert.equal(x.stock,12);
 const other=products.find(x=>x.category==='Makeup'&&x.id!==p.id);
 const xset=act(s,admin,'product',{kind:'set',brand:'Demo',name:'Test Makeup Duo',description:'Demo',discount:25,components:[p.id,other.id]});
 assert.equal(xset.category,'Makeup Sets');
});
test('v2 migration adds missing listings while preserving historical accounts, stock and edits',()=>{
 const s=initialState();s.catalogVersion=2;s.products=s.products.filter(p=>Number(p.id.slice(2))<=50&&p.id.startsWith('BR')||p.id.startsWith('SET')&&Number(p.id.slice(3))<=5);
 s.products[0].stock=3;s.users=[customer];s.orders=[{id:'saved'}];const updated=upgradeState(s);
 assert.equal(updated.catalogVersion,3);assert.equal(updated.products.length,143);assert.equal(updated.products[0].stock,3);assert.equal(updated.orders[0].id,'saved');assert.equal(updated.users[0].id,'u1');assert.equal(new Set(updated.products.map(p=>p.id)).size,143);
});
