import {PRODUCTS,VOUCHERS,STATUS,CATEGORIES,salePrice} from './catalog.mjs';
export function initialState(demo=false){
  const state={catalogVersion:3,products:structuredClone(PRODUCTS),vouchers:structuredClone(VOUCHERS),users:[],orders:[],reviews:[]};
  if(demo) state.reviews=PRODUCTS.slice(0,5).map((p,i)=>({id:'DEMO-BRAND-'+i,productId:p.id,name:'Demo buyer',rating:5,comment:'Example review for the classroom demonstration.',demo:true,hidden:false,createdAt:'2026-01-01T12:00:00Z'}));
  return state;
}
export function upgradeState(old,demo=false){
  if(!old)return initialState(demo);
  if(old.catalogVersion===3)return old;
  if(old.catalogVersion===2){
    const existing=new Set((old.products||[]).map(p=>p.id));
    return {...old,catalogVersion:3,products:[...old.products,...structuredClone(PRODUCTS.filter(p=>!existing.has(p.id)))].map(p=>p.id==='BR028'?{...p,category:'Aloe Vera Moisturizers'}:p)};
  }
  const fresh=initialState(demo);
  return {...old,catalogVersion:3,products:[...fresh.products,...(old.products||[]).filter(p=>!fresh.products.some(n=>n.id===p.id)).map(p=>({...p,deleted:true}))],reviews:[...fresh.reviews,...(old.reviews||[]).filter(r=>!r.demo)]};
}
export const round=n=>Math.round(n*100)/100;
export function resolveProduct(state,p){
  if(!p||p.deleted)return null;
  if(p.kind!=='set')return {...p,kind:'individual'};
  const rows=(p.components||[]).map(c=>({product:state.products.find(x=>x.id===c.id&&!x.deleted&&x.kind!=='set'),qty:c.qty}));
  if(!rows.length||rows.some(r=>!r.product||!Number.isInteger(r.qty)||r.qty<1))return {...p,stock:0};
  const stock=Math.min(...rows.map(r=>Math.floor(r.product.stock/r.qty)));
  return {...p,stock,price:round(rows.reduce((a,r)=>a+r.product.price*r.qty,0))};
}
export function quote(state,cart,code=''){
  const entries=Object.entries(cart||{});
  if(!entries.length)throw Error('Your bag is empty.');
  if(entries.length>100)throw Error('Too many items.');
  const required={};
  const items=entries.map(([id,q])=>{
    const p=resolveProduct(state,state.products.find(x=>x.id===id&&!x.deleted));
    if(!p)throw Error('One item is no longer available.');
    if(!Number.isInteger(q)||q<1||q>p.stock)throw Error('Not enough stock for '+p.name+'.');
    const stockItems=p.kind==='set'?p.components.map(c=>({id:c.id,qty:c.qty*q})):[{id:p.id,qty:q}];
    for(const x of stockItems)required[x.id]=(required[x.id]||0)+x.qty;
    return {id:p.id,name:p.name,brand:p.brand,kind:p.kind,photo:p.photo,fallbackPhoto:p.fallbackPhoto,qty:q,unitPrice:salePrice(p),fullPrice:p.price,stockItems,components:p.kind==='set'?p.components.map(c=>{const part=state.products.find(x=>x.id===c.id);return{id:c.id,name:part.name,brand:part.brand,qty:c.qty}}):[]};
  });
  for(const [id,q] of Object.entries(required)){const p=state.products.find(x=>x.id===id&&!x.deleted);if(!p||q>p.stock)throw Error('Not enough shared stock for '+(p?.name||'a set component')+'. Adjust singles or sets in your bag.');}
  const subtotal=round(items.reduce((s,x)=>s+x.qty*x.unitPrice,0));
  const original=round(items.reduce((s,x)=>s+x.qty*x.fullPrice,0));
  const voucher=state.vouchers.find(v=>v.code===String(code).trim().toUpperCase() && v.active);
  if(code&&!voucher)throw Error('That voucher is not available.');
  const voucherDiscount=round(subtotal*(voucher?.percent||0)/100);
  const shipping=subtotal>=999?0:65;
  return{items,subtotal,original,voucherDiscount,shipping,total:round(subtotal-voucherDiscount+shipping),voucher:voucher?.code||''};
}
function changeOrderStock(state,order,direction){
  for(const line of order.items)for(const item of (line.stockItems||[{id:line.id,qty:line.qty}])){
    const p=state.products.find(p=>p.id===item.id);if(p)p.stock+=direction*item.qty;
  }
}
export function viewState(state,user=null){
  const safeUser=u=>u?{id:u.id,name:u.name,email:u.email,role:u.role}:null;
  const isAdmin=user?.role==='admin';
  return {
    user:safeUser(user),
    products:state.products.filter(p=>!p.deleted).map(p=>resolveProduct(state,p)),
    vouchers:state.vouchers.filter(v=>isAdmin||v.active),
    reviews:state.reviews.filter(r=>isAdmin||!r.hidden||r.userId===user?.id).map(r=>{if(isAdmin||r.userId===user?.id)return r;const {userId,orderId,...publicReview}=r;return publicReview;}),
    orders:isAdmin?state.orders:state.orders.filter(o=>o.userId===user?.id),
    customers:isAdmin?state.users.map(safeUser):[]
  };
}
function checkRole(user,role){if(!user||user.role!==role)throw Error(role==='admin'?'Admin access is required.':'Please sign in as a customer.');}
const trim=(value,max)=>String(value||'').trim().slice(0,max);
function need(str,msg){if(!str)throw Error(msg);return str;}
export function mutate(state,user,action,data,now=new Date().toISOString(),id=()=>crypto.randomUUID()){
  if(action==='order'){
    checkRole(user,'customer');
    const address=need(trim(data.address,350),'Enter a delivery address.');
    const recipient=need(trim(data.recipient,80),'Enter a recipient name.');
    const phone=need(trim(data.phone,30),'Enter a contact number.');
    if(!/^[+\d\s()-]{7,30}$/.test(phone))throw Error('Enter a valid contact number.');
    const q=quote(state,data.cart,data.voucher);
    changeOrderStock(state,q,-1);
    const order={id:'CG-'+id().replace(/-/g,'').slice(0,12).toUpperCase(),userId:user.id,customer:user.name,recipient,address,phone,method:'Cash on delivery',...q,status:STATUS[0],createdAt:now,history:[{status:STATUS[0],at:now,note:'Order received by CristyGlow.'}]};
    state.orders.unshift(order);return order;
  }
  if(action==='cancel'){
    checkRole(user,'customer');
    const order=state.orders.find(o=>o.id===data.id&&o.userId===user.id);
    if(!order||order.status!==STATUS[0])throw Error('Only orders not yet prepared can be cancelled.');
    changeOrderStock(state,order,1);
    order.status='Cancelled';order.history.unshift({status:'Cancelled',at:now,note:'Cancelled by customer.'});return order;
  }
  if(action==='review'){
    checkRole(user,'customer');
    const order=state.orders.find(o=>o.id===data.orderId&&o.userId===user.id&&o.status==='Delivered');
    if(!order||!order.items.some(x=>x.id===data.productId))throw Error('Only delivered purchases can be reviewed.');
    if(state.reviews.some(r=>r.orderId===order.id&&r.productId===data.productId&&r.userId===user.id))throw Error('You have already reviewed this item.');
    const rating=Number(data.rating);if(!Number.isInteger(rating)||rating<1||rating>5)throw Error('Choose a rating from 1 to 5.');
    const comment=need(trim(data.comment,500),'Write a short review.');
    const review={id:id(),productId:data.productId,userId:user.id,orderId:order.id,name:user.name,rating,comment,createdAt:now,hidden:false,demo:false};state.reviews.unshift(review);return review;
  }
  checkRole(user,'admin');
  if(action==='status'){
    const o=state.orders.find(o=>o.id===data.id);if(!o)throw Error('Order not found.');
    const current=STATUS.indexOf(o.status);const next=STATUS.indexOf(data.status);
    if(o.status==='Cancelled'||o.status==='Delivered')throw Error('This order is already closed.');
    if(data.status==='Cancelled'){
      if(current>1)throw Error('A dispatched order cannot be cancelled.');
      changeOrderStock(state,o,1);
    } else if(next!==current+1)throw Error('Update the next delivery stage in sequence.');
    o.status=data.status;
    o.history.unshift({status:o.status,at:now,note:trim(data.note,180)||({'Preparing':'Your order is being packed.','Shipped':'Your parcel has been dispatched.','Out for delivery':'Your parcel is on the way.','Delivered':'Delivery completed.','Cancelled':'Order cancelled by admin.'}[o.status]||'Status updated.')});return o;
  }
  if(action==='product'){
    const old=state.products.find(p=>p.id===data.id&&!p.deleted);
    const isSet=old?.kind==='set'||data.kind==='set';
    if(data.id&&!old)throw Error('Product not found.');
    if(old&&old.kind!=='set'&&isSet)throw Error('Create a separate set instead.');
    const p={id:old?.id||'BR-'+id().replace(/-/g,'').slice(0,8),kind:isSet?'set':'individual',brand:need(trim(data.brand,65),'Enter brand name.'),name:need(trim(data.name,130),'Enter product name.'),size:trim(data.size,50),category:isSet?'Skincare Sets':data.category,price:Number(data.price||0),discount:Number(data.discount),stock:isSet?0:Number(data.stock),description:need(trim(data.description,450),'Enter a description.'),photo:trim(data.photo,1500),fallbackPhoto:old?.fallbackPhoto||'assets/product-01.webp',sourceUrl:old?.sourceUrl||''};
    if(!CATEGORIES.includes(p.category)||(!isSet&&['Skincare Sets','Makeup Sets'].includes(p.category)))throw Error('Select a valid category.');
    if(!Number.isFinite(p.price)||p.price<0||p.price>100000||!Number.isInteger(p.discount)||p.discount<0||p.discount>90||!Number.isInteger(p.stock)||p.stock<0||p.stock>10000)throw Error('Please check price, stock and discount.');
    if(p.photo&&!/^assets\/product-\d{2}\.webp$/.test(p.photo)&&!/^assets\/brand-\d{2,3}\.webp$/.test(p.photo)&&!/^https:\/\/[^\s]+$/i.test(p.photo))throw Error('Use an included image or an HTTPS product image URL.');
    if(isSet){
      const ids=Array.isArray(data.components)?data.components:[];
      if(ids.length<2||ids.length>8||new Set(ids).size!==ids.length)throw Error('Select 2 to 8 different individual products.');
      const parts=ids.map(id=>state.products.find(x=>x.id===id&&!x.deleted&&x.kind!=='set'));
      if(parts.some(x=>!x))throw Error('Set components must be available individual products.');
      p.category=parts.every(x=>x.category==='Makeup')?'Makeup Sets':'Skincare Sets';p.components=ids.map(id=>({id,qty:1}));p.price=round(parts.reduce((n,x)=>n+x.price,0));p.size=ids.length+' items';
      const separate=round(parts.reduce((n,x)=>n+salePrice(x),0));if(salePrice(p)>=separate)throw Error('The set price must be lower than the combined sale prices of its individual products.');
    }
    p.price=round(p.price);if(old)Object.assign(old,p);else state.products.unshift(p);return resolveProduct(state,p);
  }
  if(action==='deleteProduct'){
    const p=state.products.find(x=>x.id===data.id&&!x.deleted);if(!p)throw Error('Product not found.');
    if(state.products.some(x=>!x.deleted&&x.kind==='set'&&x.components.some(c=>c.id===p.id)))throw Error('Remove this item from all active sets before deleting it.');
    p.deleted=true;return p;
  }
  if(action==='voucher'){
    const code=trim(data.code,24).toUpperCase(),percent=Number(data.percent);
    if(!/^[A-Z0-9_-]{3,24}$/.test(code)||!Number.isInteger(percent)||percent<1||percent>80)throw Error('Use a valid voucher code and 1–80% discount.');
    const old=state.vouchers.find(v=>v.code===code);
    const value={code,percent,active:Boolean(data.active)};
    if(old)Object.assign(old,value);else state.vouchers.push(value);return value;
  }
  if(action==='moderate'){const r=state.reviews.find(v=>v.id===data.id);if(!r)throw Error('Review not found.');r.hidden=Boolean(data.hidden);return r;}
  throw Error('Unknown action.');
}
