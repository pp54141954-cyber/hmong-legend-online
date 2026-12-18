/* Isolated browser regression: no live server, no real accounts, no persisted fixtures. */
'use strict';
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const { createServer } = require('../server/server');
const engine = process.env.MOBILE_BROWSER || 'chromium';
assert(['chromium','webkit'].includes(engine));
let checks = 0;
const verified = name => { ++checks; console.log('PASS ' + name); };
async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-r124-r85-'));
  const server = createServer({ dbFile: path.join(dir,'local.db'), admins: [], quiet: true });
  let browser;
  try {
    const port = await server.listen(0);
    browser = await ({chromium,webkit})[engine].launch();
    const page = await browser.newPage(devices[engine==='webkit'?'iPhone 13':'Pixel 7']);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/api/hello', route => route.fulfill({ json: {} })); // offline input, real HTML/assets
    await page.goto('http://127.0.0.1:'+port+'/', { waitUntil:'domcontentloaded' });
    await page.waitForFunction(()=>window.HL&&HL.PS&&HL.buildSkills);
    await page.evaluate(()=>{
      HL.setClassLocal('ผู้ใช้มนตรา'); HL.PS.job=25; HL.buildSkills();
    });
    const sk=page.locator('#skills .sk[data-i="3"]');
    await sk.locator('.mpc').filter({hasText:/[0-9]/}).waitFor();
    assert.equal(await page.locator('#skills > button').count(),6);
    const skillBox=await sk.boundingBox();
    const dashBox=await page.locator('#dash').boundingBox();
    assert(skillBox.x>=0&&skillBox.x+skillBox.width<=page.viewportSize().width);
    assert(dashBox.width>0);
    verified('Six slots render with R124 MP indicator and Dash');
    await sk.tap();
    await page.waitForFunction(()=>HL.PS.cd[3]>0&&HL.PS.mp<HL.PS.maxMp);
    verified('A touch uses the actual skill and consumes MP');
    await page.evaluate(()=>{HL.PS.cast=null;HL.PS.cd={};HL.PS.mp=0;});
    await sk.tap();
    await page.waitForFunction(()=>document.querySelector('#msg').textContent==='MP ไม่พอ');
    assert.equal(await page.evaluate(()=>HL.PS.cd[3]||0),0);
    verified('Insufficient MP shows feedback without using cooldown');
    // Tap a walkable canvas point with the same camera coordinates as the default gameplay view.
    const point=await page.evaluate(()=>{
      const c=document.querySelector('#c'),r=c.getBoundingClientRect(),w=c.clientWidth,h=c.clientHeight,
        W=HL.COLS*HL.T,H=HL.ROWS*HL.T,z=Math.max(.15,Math.min(4,Math.min(w,h)/520)),vw=w/z,vh=h/z,
        cx=W>vw?Math.min(W-vw,Math.max(0,HL.player.x-vw/2)):(W-vw)/2,
        top=56/z,bottom=150/z,cy=H+top+bottom>vh?Math.min(H-vh+bottom,Math.max(-top,HL.player.y-vh/2)):(H-vh)/2;
      for(let y=Math.floor(.57*h);y>h*.32;y-=11)for(let x=Math.floor(w*.53);x<w*.91;x+=11){
        const wx=cx+x/z,wy=cy+y/z;
        if(document.elementFromPoint(r.x+x,r.y+y)===c&&Math.hypot(wx-HL.player.x,wy-HL.player.y)>45&&
           Math.hypot(wx-HL.player.x,wy-HL.player.y)<200&&wx>0&&wy>0&&wx<W&&wy<H&&!HL.boxBlocked(wx,wy)){
          const start=[HL.player.x,HL.player.y];
          if(HL.walkTo(wx,wy)==='ok'){HL.enterZone(HL.Z.id,start[0],start[1]);return{x:Math.round(r.x+x),y:Math.round(r.y+y),start};}
        }
      }return null;
    });
    assert(point,'reachable canvas point');
    await page.touchscreen.tap(point.x,point.y);
    await page.waitForFunction(()=>!!HL.WALK?.r85Marker);
    await page.waitForFunction(([x,y])=>Math.hypot(HL.player.x-x,HL.player.y-y)>7,point.start);
    verified('Canvas tap starts existing walk route with small-ring marker');
    await page.evaluate(()=>HL.clearInput());
    assert.equal(await page.evaluate(()=>HL.WALK),null);
    verified('Clearing inputs cancels canvas walk');
    if(engine==='chromium'){
      const cdp=await page.context().newCDPSession(page);
      const send=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const box=await page.locator('#c').boundingBox();
      const at={x:Math.round(box.x+box.width*.208),y:Math.round(box.y+box.height*.659),id:1};
      await page.evaluate(()=>{HL.PS.cast=null;HL.PS.cd={};HL.PS.mp=HL.PS.maxMp});
      await send('touchStart',[at]);
      await page.waitForFunction(([x,y])=>HL.joy&&Math.abs(HL.joy.ox-x)<2&&Math.abs(HL.joy.oy-y)<2,[at.x-box.x,at.y-box.y]);
      const drag={...at,x:at.x+52};
      await send('touchMove',[drag]);
      await page.waitForFunction(()=>HL.inputDir()[0]>.5);
      verified('Floating joystick starts exactly at accepted area, then drives movement');
      const s={x:Math.round(skillBox.x+skillBox.width/2),y:Math.round(skillBox.y+skillBox.height/2),id:2};
      await send('touchStart',[drag,s]);
      await page.waitForFunction(()=>HL.joy&&HL.PS.cd[3]>0);
      verified('A second finger casts without taking ownership of the joystick');
      // Overlap an independent third touch on attack, then cancel all fingers.
      const a=await page.locator('#atk').boundingBox();
      const atk={x:Math.round(a.x+a.width/2),y:Math.round(a.y+a.height/2),id:3};
      await send('touchStart',[drag,s,atk]);
      await send('touchCancel');
      await page.waitForFunction(()=>HL.joy===null&&HL.inputDir().every(x=>x===0));
      await page.evaluate(()=>{HL.PS.cast=null;HL.PS.cd={};});
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(()=>!!HL.PS.cast||!!HL.PS.cd[3]||!!HL.PS.cd.b),false);
      verified('Three cancelled touches do not leave movement, skill or attack held');
      await send('touchStart',[at]);
      await send('touchMove',[drag]);
      await page.waitForFunction(()=>!!HL.joy);
      await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
      assert.deepEqual(await page.evaluate(()=>[HL.joy,HL.inputDir()]),[null,[0,0]]);
      await send('touchEnd');
      verified('Focus loss clears the active joystick');
      // Mobile navigation/cache can fire pagehide without a separate blur event.
      await send('touchStart',[at]);
      await send('touchMove',[drag]);
      await page.waitForFunction(()=>HL.inputDir()[0]>.5);
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
      assert.deepEqual(await page.evaluate(()=>[HL.joy,HL.inputDir()]),[null,[0,0]]);
      await send('touchEnd');
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
      await send('touchStart',[at]);
      await page.waitForFunction(()=>!!HL.joy);
      await send('touchCancel');
      await page.waitForFunction(()=>HL.joy===null);
      verified('Page hide clears stale touch and restore accepts a new touch');
    }
    assert.deepEqual(errors,[]);
    verified('No JavaScript errors');
    console.log(engine+': '+checks+'/'+checks+' checks');
  } finally {
    if(browser) await browser.close();
    await server.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(err=>{console.error(err);process.exitCode=1});
