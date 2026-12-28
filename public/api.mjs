import{initialState,upgradeState,viewState,mutate,quote}from'./engine.mjs';
const KEY='cristyglow-data-v1',TOKEN='cristyglow-session-v1';
let demo=true,session=localStorage.getItem(TOKEN)||'';
function read(){try{return upgradeState(JSON.parse(localStorage.getItem(KEY)),true)}catch{return initialState(true)}}
function write(data){localStorage.setItem(KEY,JSON.stringify(data))}
function validEmail(email){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=160}
async function hash(pass,salt){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+'|'+pass));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
export async function init(){
  try{const r=await fetch('/.netlify/functions/store',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'health'})});const v=await r.json();if(v.service==='cristyglow'){demo=false;if(!v.ready)throw Error('Online store configuration is incomplete.');}}
  catch(e){if(!demo)throw e;}
  if(!localStorage.getItem(KEY)&&demo)write(initialState(true));
  return demo;
}
function saveToken(token){session=token||'';if(token)localStorage.setItem(TOKEN,token);else localStorage.removeItem(TOKEN)}
export async function request(action,data={}){
  if(!demo){
    const r=await fetch('/.netlify/functions/store',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session.startsWith('demo:')?'':session)},body:JSON.stringify({action,data})});
    let body;try{body=await r.json()}catch{throw Error('Unable to connect to the store. Please try again.')}
    if(!r.ok)throw Error(body.error||'The request could not be completed.');
    if(body.token)saveToken(body.token);
    if(action==='logout')saveToken('');
    return body;
  }
  const state=read();
  const user=session==='demo:admin'?{id:'admin',role:'admin',name:'CristyGlow Admin',email:'admin@cristyglow.com'}:state.users.find(x=>'demo:'+x.id===session)||null;
  if(action==='view')return viewState(state,user);
  if(action==='logout'){saveToken('');return {};}
  if(action==='quote')return quote(state,data.cart,data.voucher);
  if(action==='login'){
    const email=String(data.email||'').trim().toLowerCase(),password=String(data.password||'');
    if(email==='admin@cristyglow.com'&&password==='admin123'){saveToken('demo:admin');return{token:'demo:admin'};}
    const u=state.users.find(u=>u.email===email);
    if(!u||u.hash!==await hash(password,u.salt))throw Error('Incorrect email or password.');
    saveToken('demo:'+u.id);return{token:'demo:'+u.id};
  }
  if(action==='register'){
    const name=String(data.name||'').trim().slice(0,80),email=String(data.email||'').trim().toLowerCase(),password=String(data.password||'');
    if(!name||!validEmail(email)||password.length<8||password.length>100)throw Error('Enter your name, a valid email and a password of at least 8 characters.');
    if(email==='admin@cristyglow.com'||state.users.some(u=>u.email===email))throw Error('This email is already registered.');
    const salt=crypto.randomUUID(),id=crypto.randomUUID();
    state.users.push({id,name,email,role:'customer',salt,hash:await hash(password,salt)});write(state);saveToken('demo:'+id);return{token:'demo:'+id};
  }
  const result=mutate(state,user,action,data);write(state);return result;
}
