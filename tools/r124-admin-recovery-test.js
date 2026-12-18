'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {randomBytes,scryptSync}=require('node:crypto');
const DB=require('../server/db');
const {createServer}=require('../server/server');
const START={zone:'village',x:784,y:560};
const pass='fixture-only-new-password';
const v=p=>{const salt=randomBytes(16);return ['scrypt',salt.toString('hex'),scryptSync(p,salt,32).toString('hex')].join('$')};
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'hl-recover-admin-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return join(dir,'fixture.db')}
async function serving(s){await new Promise((r,j)=>{s.server.once('error',j);s.server.listen(0,'127.0.0.1',r)});return 'http://127.0.0.1:'+s.server.address().port}
async function api(base,path,data){const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()]}
async function role(base,token){
 const ws=new WebSocket(base.replace('http:','ws:')+'/ws');
 try{return await new Promise((r,j)=>{
  const t=setTimeout(()=>j(Error('no welcome')),4000);
  ws.addEventListener('error',()=>{clearTimeout(t);j(Error('websocket error'))},{once:true});
  ws.addEventListener('open',()=>ws.send(JSON.stringify({t:'hello',token})),{once:true});
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.t==='welcome'){clearTimeout(t);r(m.admin)}});
 })}finally{ws.close()}
}
test('recovers a fresh test administrator; public enrollment remains blocked',async t=>{
 const dbFile=fixture(t),s=createServer({dbFile,admins:['TestOwner'],adminRecoveryHash:v(pass),quiet:true});
 try{
  const base=await serving(s);
  assert.equal((await api(base,'register',{name:'TestOwner',pass:'wrong-fixture'}))[0],409);
  const [rc,p]=await api(base,'login',{name:'TestOwner',pass});
  assert.equal(rc,200);assert.equal(await role(base,p.token),true);
  const [rp,player]=await api(base,'register',{name:'OtherFixture',pass:'player-fixture'});
  assert.equal(rp,200);assert.equal(await role(base,player.token),false);
 }finally{await s.close()}
});
test('rotates existing password, keeps level/items, invalidates old sessions and does not reapply the same hash',async t=>{
 const dbFile=fixture(t),salted=v(pass),old=DB.open(dbFile);
 const id=old.register('TestOwner','prior-fixture',START).id;
 old.save({...old.character(id),lv:100,bag:[{id:'sword_iron',n:1,enh:9}]});
 const prev=old.newSession(id,3600e3);
 old.close();
 const cfg={dbFile,admins:['TestOwner'],adminRecoveryHash:salted,quiet:true};
 let s=createServer(cfg), fresh;
 try{
  const base=await serving(s);
  assert.equal(s.db.session(prev),undefined);
  assert.equal((await api(base,'login',{name:'TestOwner',pass:'prior-fixture'}))[0],401);
  const [ok,auth]=await api(base,'login',{name:'TestOwner',pass});assert.equal(ok,200);fresh=auth.token;
  assert.equal(s.db.login('TestOwner',pass).id,id);
  assert.equal(s.db.character(id).lv,100);assert.equal(s.db.character(id).bag[0].enh,9);
 }finally{await s.close()}
 s=createServer(cfg);
 try{await serving(s);assert.equal(s.db.session(fresh).account_id,id)}
 finally{await s.close()}
});
test('invalid hash or administrator configuration cannot apply recovery',t=>{
 const dbFile=fixture(t);
 assert.throws(()=>createServer({dbFile,admins:['FirstAdmin','SecondAdmin'],adminRecoveryHash:v(pass)}),/exactly one/);
 assert.throws(()=>createServer({dbFile,admins:['TestOwner'],adminRecoveryHash:'not-a-verifier'}),/Invalid admin recovery/);
 const db=DB.open(dbFile);try{assert.equal(db.login('TestOwner',pass).id,undefined)}finally{db.close()}
});
