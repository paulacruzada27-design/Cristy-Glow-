import {getStore} from '@netlify/blobs';
import {randomUUID,randomBytes,scryptSync,createHmac,timingSafeEqual} from 'node:crypto';
import {initialState,upgradeState,viewState,mutate,quote} from '../../public/engine.mjs';
const ADMIN_EMAIL='admin@cristyglow.com';
const admin=()=>({id:'admin',name:'CristyGlow Admin',email:ADMIN_EMAIL,role:'admin'});
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const secret=()=>process.env.CRISTYGLOW_SESSION_SECRET||'';
const adminPassword=()=>process.env.CRISTYGLOW_ADMIN_PASSWORD||'';
const ready=()=>secret().length>=32&&adminPassword().length>=12;
const same=(a,b)=>{const aa=Buffer.from(String(a)),bb=Buffer.from(String(b));return aa.length===bb.length&&timingSafeEqual(aa,bb)};
const passwordHash=(password,salt)=>scryptSync(password,salt,64).toString('hex');
const signature=payload=>createHmac('sha256',secret()).update(payload).digest('base64url');
function token(u){const payload=Buffer.from(JSON.stringify({id:u.id,role:u.role,exp:Date.now()+12*60*60*1000})).toString('base64url');return payload+'.'+signature(payload)}
function authenticate(req,state){try{const value=req.headers.get('authorization')||'';if(!value.startsWith('Bearer '))return null;const [payload,sig]=value.slice(7).split('.');if(!payload||!sig||!same(sig,signature(payload)))return null;const claim=JSON.parse(Buffer.from(payload,'base64url').toString());if(claim.exp<Date.now())return null;if(claim.id==='admin'&&claim.role==='admin')return admin();return state.users.find(u=>u.id===claim.id&&u.role==='customer')||null}catch{return null}}
function login(state,data){const email=String(data.email||'').trim().toLowerCase(),pass=String(data.password||'');if(pass.length>100)throw Error('Incorrect email or password.');if(email===ADMIN_EMAIL&&same(pass,adminPassword()))return admin();const u=state.users.find(x=>x.email===email);const hash=passwordHash(pass,u?.salt||'dummy-salt-for-invalid-account');if(!u||!same(u.hash,hash))throw Error('Incorrect email or password.');return u}
function register(state,data){const name=String(data.name||'').trim().slice(0,80),email=String(data.email||'').trim().toLowerCase(),pass=String(data.password||'');if(!name||!/^\S+@\S+\.\S+$/.test(email)||email.length>160||pass.length<8||pass.length>100)throw Error('Enter a name, valid email and password of at least 8 characters.');if(email===ADMIN_EMAIL||state.users.some(u=>u.email===email))throw Error('This email is already registered.');const salt=randomBytes(16).toString('hex');const u={id:randomUUID(),name,email,role:'customer',salt,hash:passwordHash(pass,salt)};state.users.push(u);return u}
export function createHandler(getStoreImpl=getStore){return async function handler(req){
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  let body;try{const raw=await req.text();if(raw.length>30000)return reply({error:'Request too large.'},413);body=JSON.parse(raw);}catch{return reply({error:'Invalid request.'},400)}
  const {action,data={}}=body||{};
  if(action==='health')return reply({service:'cristyglow',ready:ready()});
  if(!ready())return reply({error:'The store needs administrator configuration.'},503);
  if(action==='logout')return reply({});
  let blob;
  try{blob=getStoreImpl({name:'cristyglow',consistency:'strong'});}catch{return reply({error:'Database is unavailable.'},503)}
  try{
    for(let attempt=0;attempt<5;attempt++){
      const entry=await blob.getWithMetadata('state',{type:'json',consistency:'strong'});
      const state=upgradeState(entry?.data,false),user=authenticate(req,state);
      let result;
      try{
        if(action==='view')return reply(viewState(state,user));
        if(action==='quote')return reply(quote(state,data.cart,data.voucher));
        if(action==='login')return reply({token:token(login(state,data))});
        if(action==='register')result={token:token(register(state,data))};
        else result=mutate(state,user,action,data,new Date().toISOString(),randomUUID);
      }catch(err){return reply({error:err.message||'Invalid request.'},400)}
      const options=entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true};
      const write=await blob.setJSON('state',state,options);
      if(write.modified)return reply(result);
    }
    return reply({error:'The store was updated by another user. Please try again.'},409);
  }catch(e){console.error('CristyGlow storage failure',e?.name);return reply({error:'Database temporarily unavailable.'},503)}
}}
export default createHandler();
