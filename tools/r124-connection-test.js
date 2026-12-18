'use strict';
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const pw=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {devices}=pw; const engine=process.env.TEST_BROWSER||'chromium';
const { createServer } = require('../server/server');
const root = mkdtempSync(join(tmpdir(), 'hl-r124-connection-'));
const s = createServer({ dbFile:join(root,'game.db'), quiet:true, admins:[],
  gameFile:resolve(process.env.TEST_GAME_FILE || join(__dirname,'../game/index.html')) });
const delay = ms => new Promise(r => setTimeout(r,ms));
(async () => {
  let browser;
  try {
    await new Promise((r,j) => { s.server.once('error',j); s.server.listen(0,'127.0.0.1',r); });
    const base='http://127.0.0.1:'+s.server.address().port;
    const users=[];
    for(let i=0;i<7;i++){
      const name='FixtureUser'+i,pass='fixture-local-only';
      const r=await fetch(base+'/api/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,pass})});
      assert.equal(r.status,200);const {token}=await r.json();users.push({name,pass,token});
    }
    browser=await pw[engine].launch();
    const errors=[];
    const page = async token => {
      const p=await browser.newPage(devices[engine==='webkit'?'iPhone 13':'Pixel 7']);
      p.on('pageerror',e=>errors.push(e.message));
      await p.route(/\/(maps|sprites|icons)\//,r=>r.fulfill({status:404,body:''}));
      if(token)await p.addInitScript(t=>localStorage.setItem('hl_token',t),token);
      return p;
    };
    const dismissSplash=async p=>{
      const go=p.locator('#splgo'); if (await p.locator('#splash').isVisible()) await go.click({timeout:10000});
    };
    const online=(p,user)=>p.waitForFunction(n=>window.HLNET?.state==='online'&&window.HLNET?.name===n,user,{timeout:5000});
    let p=await page(users[0].token),probes=0;
    await p.route('**/api/hello',async r=>{probes++;await r.fulfill({status:503,body:'unavailable'})});
    await p.goto(base);await online(p,users[0].name);assert.equal(probes,0);
    assert.ok(await p.evaluate(()=>Number.isFinite(HLNET.stats.welcomeMs)));await p.close();
    console.log('PASS cached account connects without extra HTTP request');

    p=await page();probes=0;
    await p.route('**/api/hello',async r=>{if(++probes===1)return r.fulfill({status:503,body:'starting'});await delay(3200);await r.continue()});
    await p.goto(base);await dismissSplash(p);await p.locator('#netf').waitFor({state:'visible',timeout:8000});
    await p.locator('#netn').fill(users[1].name);await p.locator('#netp').fill(users[1].pass);
    await p.locator('#netlogin').click();await online(p,users[1].name);assert.equal(probes,2);
    await p.close();console.log('PASS fresh login works after HTTP 503 plus 3.2 s response');

    p=await page();probes=0;
    await p.route('**/api/hello',async r=>{if(++probes<=2)return r.fulfill({status:503,body:'temporarily unavailable'});return r.continue()});
    await p.goto(base);await dismissSplash(p);
    await p.locator('#netretry').waitFor({state:'visible',timeout:7000});
    assert.match(await p.locator('#netmsg').textContent(),/ยังติดต่อเซิร์ฟเวอร์ไม่ได้/);
    await p.locator('#netretry').click();
    await p.locator('#netf').waitFor({state:'visible',timeout:7000});
    assert.equal(probes,3);
    await p.close();console.log('PASS fresh login reports unavailability and recovers from manual retry');

    p=await page(users[2].token);let sockets=0;
    await p.routeWebSocket('**/ws',ws=>{if(++sockets>1) ws.connectToServer()});
    await p.goto(base);await dismissSplash(p);await p.locator('#netretry').waitFor({state:'visible',timeout:6000});
    await p.locator('#netretry').click();await online(p,users[2].name);
    assert.equal(sockets,2);
    await p.close();console.log('PASS slow handshake exposes manual retry without duplicate connection');

    p=await page(users[3].token);sockets=0;
    await p.routeWebSocket('**/ws',ws=>{if(++sockets>1) ws.connectToServer()});
    await p.goto(base);await p.waitForFunction(()=>HLNET?.stats?.joinTimeouts===1,null,{timeout:26000});
    await online(p,users[3].name);assert.equal(sockets,2);
    assert.equal(await p.locator('#netretry').isVisible(),false);
    await p.close();console.log('PASS silent handshake times out and reconnects automatically');

    p=await page(users[5].token);let welcomes=0;
    await p.routeWebSocket('**/ws',ws=>{
      const upstream=ws.connectToServer();
      upstream.onMessage(raw=>{const m=JSON.parse(raw);if(m.t==='welcome'){welcomes++;setTimeout(()=>ws.send(raw),13500)}
        else if(welcomes>1)ws.send(raw)});
    });
    await p.goto(base);await p.locator('#netretry').waitFor({state:'visible',timeout:8000});
    await p.waitForFunction(n=>HLNET.state==='online'&&HLNET.name===n,users[5].name,{timeout:16000});
    assert.equal(welcomes,1);assert.equal(await p.evaluate(()=>HLNET.stats.joinTimeouts||0),0);
    await p.close();console.log('PASS welcome delayed 13.5s succeeds without restarting the socket');

    p=await page();await p.clock.install();let attempts=0;
    await p.route('**/api/login',r=>{if(++attempts>1)return r.continue()});
    await p.goto(base);await dismissSplash(p);await p.locator('#netf').waitFor({state:'visible',timeout:5000});
    await p.locator('#netn').fill(users[6].name);await p.locator('#netp').fill(users[6].pass);
    await p.locator('#netlogin').click();
    await p.waitForFunction(()=>document.querySelector('#netlogin').disabled);
    assert.equal(await p.locator('#netreg').isDisabled(),true);
    await p.clock.fastForward(22100);
    await p.waitForFunction(()=>document.querySelector('#neterr').textContent.includes('เซิร์ฟเวอร์ตอบช้า'));
    assert.equal(attempts,1);assert.equal(await p.locator('#netlogin').isDisabled(),false);
    await p.locator('#netlogin').click();await online(p,users[6].name);
    assert.equal(attempts,2);await p.close();console.log('PASS slow login shows progress, times out without replay, and accepts retry');

    p=await page('expired-fixture-token');await p.goto(base);
    await p.waitForFunction(()=>!localStorage.getItem('hl_token')&&document.querySelector('#neterr').textContent.includes('กรุณาเข้าสู่ระบบใหม่'));
    await dismissSplash(p);await p.locator('#netf').waitFor({state:'visible'});await p.locator('#netn').fill(users[4].name);await p.locator('#netp').fill(users[4].pass);
    await p.locator('#netlogin').click();await online(p,users[4].name);
    assert.deepEqual(errors,[]);await p.close();console.log('PASS expired session returns to login and accepts the existing account');
  } finally { if(browser)await browser.close();await s.close();rmSync(root,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exitCode=1});
