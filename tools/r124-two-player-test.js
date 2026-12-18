/* Local end-to-end acceptance of the R124 test branch; never uses a public host. */
'use strict';
const {strict:assert}=require('node:assert');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {chromium,devices}=require('playwright');
const {createServer}=require('../server/server');
const {ZONES,T}=require('../shared/world');
let checks=0;
const pass=s=>{checks++;console.log('PASS '+s)};

async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hl-r124-duo-'));
 const app=createServer({dbFile:path.join(dir,'test.db'),gameFile:path.resolve(__dirname,'../game/index.html'),
   admins:[],quiet:true,trustProxy:false,allowDebug:false,saveEverySec:2});
 let browser;
 try{
  await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(0,'127.0.0.1',resolve)});
  const url='http://127.0.0.1:'+app.server.address().port+'/';
  const errors=[];
  browser=await chromium.launch();
  const open=async (device,id,name)=>{
    const pg=await browser.newPage(devices[device]);
    pg.on('pageerror',e=>errors.push(device+': '+e.message));
    await pg.goto(url,{waitUntil:'domcontentloaded'});
    await pg.locator('#net:not([hidden])').waitFor();
    await pg.fill('#netn',id);await pg.fill('#netp','isolated-test-123');
    await pg.click('#netreg');
    await pg.fill('#cstart #nmin',name);await pg.click('#cstart #nmgo');
    await pg.locator('#cstart button[aria-label="อาชีพ นักดาบ"]').click();
    await pg.locator('#cstart [data-g="m"]').click();await pg.locator('#csgo').click();
    await pg.locator('#atgo').click();
    await pg.waitForFunction(()=>HLNET.state==='online'&&HL.Z?.id==='village2'&&document.querySelector('#cstart').hidden);
    return pg;
  };
  const [a,b]=await Promise.all([open('Pixel 7','R124_Duo_A','ทดสอบเอ'),open('iPhone 13','R124_Duo_B','ทดสอบบี')]);
  const [aid,bid]=await Promise.all([a.evaluate(()=>HLNET.id),b.evaluate(()=>HLNET.id)]);
  assert.notEqual(aid,bid);assert.equal(app.online.size,2);
  const see=(who,id,wants=true)=>who.waitForFunction(([id,wants])=>HLNET.others.some(p=>p.id===id)===wants,[id,wants]);
  await Promise.all([see(a,bid),see(b,aid)]);
  pass('Two independent players register, enter the village and see each other.');

  async function tapWorld(pg,x,y){
    await pg.locator('#mmap').tap();
    const size=await pg.evaluate(()=>[HL.COLS*HL.T,HL.ROWS*HL.T]);
    const r=await pg.locator('#fmap canvas').boundingBox();
    assert(r);
    await pg.touchscreen.tap(r.x+x*r.width/size[0],r.y+y*r.height/size[1]);
    await pg.locator('#fmap').waitFor({state:'hidden'});
  }
  const [startX,startY]=await a.evaluate(()=>[HL.player.x,HL.player.y]);
  await tapWorld(a,13.4*T,19.6*T);
  await a.waitForFunction(()=>HL.WALK===null,null,{timeout:30000});
  const [x,y]=await a.evaluate(()=>[HL.player.x,HL.player.y]);
  assert(Math.hypot(x-startX,y-startY)>80);
  await b.waitForFunction(([id,x,y])=>HLNET.others.some(p=>p.id===id&&Math.hypot(p.tx-x,p.ty-y)<6),[aid,x,y]);
  assert(Math.hypot(app.online.get(aid).c.x-x,app.online.get(aid).c.y-y)<6);
  pass('A taps the map; B and the test server receive the same destination.');

  // Drop the authenticated test socket once. The normal client reconnect timer handles it.
  app.online.get(aid).ws.terminate();
  await a.waitForFunction(()=>HLNET.state==='online'&&HLNET.stats.reconnects===1);
  assert.deepEqual(await a.evaluate(()=>[HLNET.id,HL.Z.id]),[aid,'village2']);
  const [rx,ry]=await a.evaluate(()=>[HL.player.x,HL.player.y]);
  assert(Math.hypot(rx-x,ry-y)<6);
  await Promise.all([see(a,bid),see(b,aid)]);
  pass('After socket loss, A reconnects automatically with the same character and position.');

  const e=ZONES.village2.exits.find(x=>x.to==='field2');
  const gate=[(e.x+e.w/2)*T,(e.y+e.h/2)*T];
  const serverZone=(pg,zone)=>pg.waitForFunction(z=>HLNET.me?.zone===z&&HL.Z?.id===z,zone,{timeout:40000});
  await tapWorld(a,...gate);
  await serverZone(a,'field2');
  await see(b,aid,false);await see(a,bid,false);
  assert.equal(app.online.get(aid).c.zone,'field2');
  pass('A exits into the waterfall zone; B does not see A in the old zone.');

  await tapWorld(b,...gate);await serverZone(b,'field2');
  await Promise.all([see(a,bid),see(b,aid)]);
  assert.equal(app.online.size,2);
  pass('B uses the same gate; both clients see each other again in the waterfall zone.');

  assert.deepEqual(errors,[]);
  pass('No uncaught JavaScript errors in either client.');
  console.log(checks+'/'+checks+' checks passed.');
 }finally{
  if(browser)await browser.close();
  await app.close();
  fs.rmSync(dir,{recursive:true,force:true});
 }
}

main().catch(e=>{console.error(e);process.exitCode=1});
