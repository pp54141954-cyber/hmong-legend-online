'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {DatabaseSync} = require('node:sqlite');
const {createServer} = require('../server/server');
const WebSocket = require('../server/node_modules/ws');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'r124-drill-'));
let count = 0;
const pass = s => console.log(`PASS ${++count}: ${s}`);
async function start(dbFile) {
  const s = createServer({dbFile, quiet:true, admins:[]});
  await new Promise((yes,no)=>{ s.server.once('error',no); s.server.listen(0,'127.0.0.1',yes); });
  s.base = 'http://127.0.0.1:' + s.server.address().port;
  return s;
}
async function auth(s, route, name, pass) {
  const r = await fetch(s.base+'/api/'+route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,pass})});
  return [r.status,await r.json()];
}
async function join(s, token) {
  const socket = new WebSocket(s.base.replace('http','ws')+'/ws');
  try {
    return await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('welcome timeout')),4000);
      socket.on('error',e=>{clearTimeout(timer);reject(e)});
      socket.once('open',()=>socket.send(JSON.stringify({t:'hello',token})));
      socket.on('message',raw=>{
        const m=JSON.parse(raw);
        if(m.t==='welcome'||m.t==='err'){clearTimeout(timer);resolve(m)}
      });
    });
  } finally { socket.terminate(); }
}
(async()=>{
  let live, free, db;
  try {
    const src=path.join(root,'active','game.db'), dst=path.join(root,'restore','game.db'), dir=path.join(root,'backups');
    live=await start(src);
    assert.equal((await fetch(live.base+'/healthz')).status,200);
    const [r1,a]=await auth(live,'register','RecoveryOne','fixture-only-1');
    const [r2,b]=await auth(live,'register','RecoveryTwo','fixture-only-2');
    assert.equal(r1,200); assert.equal(r2,200); 
    const aId=live.db.session(a.token).account_id, bId=live.db.session(b.token).account_id;
    pass('two disposable accounts registered via game API');
    const seed={dir:'E',lv:18,exp:22,job:9,jexp:11,cls:'นักดาบ',clsset:1,cname:'ตัวทดสอบ',starter:1,gold:4721,bag:[{id:'fixture',n:3}],eq:{},enh:{w:2},sk:{b:4},st:{str:7},quests:{test:{count:4}},extra:{test:true}};
    live.db.save({...live.db.character(aId),...seed});
    live.db.logEnh(aId,'RecoveryOne',live.db.character(aId).zone,{item:'fixture',from:1,to:2,ok:true,gold:50,stone:1});
    const expected=live.db.character(aId), expectedB=live.db.character(bId);
    assert.ok(fs.statSync(src+'-wal').size>32);
    execFileSync(process.execPath,[path.join(__dirname,'backup-db.js'),src,dir,'2']);
    const backups=fs.readdirSync(dir); assert.equal(backups.length,1);
    const file=path.join(dir,backups[0]); assert.equal((await fetch(live.base+'/healthz')).status,200);
    pass('shipped backup tool copied SQLite while live with WAL writes');
    db=new DatabaseSync(file,{readOnly:true});
    assert.equal(Object.values(db.prepare('PRAGMA integrity_check').get())[0],'ok');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.equal(db.prepare('SELECT count(*) AS n FROM enh_log').get().n,1);
    db.close();db=null;
    pass('snapshot integrity, foreign keys, and enhancement history verified');
    live.db.save({...expected,gold:9999});
    assert.equal(live.db.character(aId).gold,9999);
    fs.mkdirSync(path.dirname(dst));
    fs.copyFileSync(file,dst,fs.constants.COPYFILE_EXCL);
    free=await start(dst);
    assert.deepEqual(free.db.character(aId),expected);
    assert.deepEqual(free.db.character(bId),expectedB);
    assert.equal(live.db.character(aId).gold,9999);
    pass('restored both character records at snapshot point; source untouched');
    assert.equal((await auth(free,'login','RecoveryOne','wrong-fixture-password'))[0],401);
    const [rc,cred]=await auth(free,'login','RecoveryOne','fixture-only-1');
    assert.equal(rc,200);
    assert.equal((await auth(free,'login','RecoveryTwo','fixture-only-2'))[0],200);
    pass('restored accounts accepted correct logins and rejected wrong password');
    const w=await join(free,cred.token);
    assert.equal(w.t,'welcome');assert.equal(w.id,aId);assert.equal(w.cname,expected.cname);
    for(const k of ['zone','x','y','dir','lv','exp','job','jexp'])assert.equal(w.state[k],expected[k]);
    pass('restored game admitted player by WebSocket with saved level and location');
    await free.close();free=null;
    free=await start(dst);
    const [rc2,creds2]=await auth(free,'login','RecoveryTwo','fixture-only-2');
    assert.equal(rc2,200);assert.equal((await join(free,creds2.token)).id,bId);
    assert.equal(free.db.character(aId).gold,4721);
    pass('restored data persisted through an isolated server restart');
    console.log(count+'/7 recovery checks passed');
  } finally {
    if(db)db.close();
    if(free)await free.close();
    if(live)await live.close();
    fs.rmSync(root,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
