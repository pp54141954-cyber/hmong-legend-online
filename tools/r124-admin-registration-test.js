'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {createServer}=require('../server/server');
test('fresh database reserves privileged names; regular signup and existing administrator login still work',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hl-r124-admin-'));
 const s=createServer({dbFile:join(dir,'fixture.db'),admins:['FixtureAdmin'],quiet:true});
 let base;
 const post=async (path,name,pass)=>{
   const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,pass})});
   return [r.status,await r.json()];
 };
 const welcome=async token=>{
   const ws=new WebSocket(base.replace('http:','ws:')+'/ws');
   try{
     return await new Promise((r,j)=>{
       const timer=setTimeout(()=>j(Error('No welcome')),4000);
       ws.addEventListener('error',()=>{clearTimeout(timer);j(Error('WebSocket failed'))},{once:true});
       ws.addEventListener('open',()=>ws.send(JSON.stringify({t:'hello',token})),{once:true});
       ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.t==='welcome'){clearTimeout(timer);r(m)}});
     });
   }finally{ws.close()}
 };
 try{
  await new Promise((r,j)=>{s.server.once('error',j);s.server.listen(0,'127.0.0.1',r)});
  base='http://127.0.0.1:'+s.server.address().port;
  for(const name of ['FixtureAdmin','fixtureadmin','ＦｉｘｔｕｒｅＡｄｍｉｎ']){
   assert.equal((await post('register',name,'disposable-test'))[0],409);
  }
  const [status,regular]=await post('register','FixturePlayer','disposable-play');
  assert.equal(status,200);assert.equal((await welcome(regular.token)).admin,false);
  const old=s.db.register('FixtureAdmin','disposable-admin',{zone:'village',x:784,y:560});
  assert.ok(old.id);
  const [ok,admin]=await post('login','FixtureAdmin','disposable-admin');
  assert.equal(ok,200);assert.equal((await welcome(admin.token)).admin,true);
 }finally{await s.close();rmSync(dir,{recursive:true,force:true})}
});
