'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {createServer}=require('../server/server');
const {CFG,T}=require('../shared/world');
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const isIos=process.env.ITEM_TEST_ENGINE==='webkit';
const temp=fs.mkdtempSync(join(tmpdir(),'hl-weapon-glow-'));
const smith=CFG.npcs.find(n=>n.zone==='village2'&&n.role==='smith');
const server=createServer({dbFile:join(temp,'game.db'),quiet:true,startZone:smith.zone,admins:[]});
const inventory=[
  {id:'L04_T1',n:1,enh:14},{id:'L04_T2',n:1,enh:15},{id:'L04_T3',n:1},
  {id:'L04_T4',n:1},{id:'L05_T5',n:1},{id:'L06_T6',n:1},{id:'L06_T7',n:1},
  {id:'L04_T7',n:1,enh:15},{id:'coat_leather',n:1},{id:'enh_stone',n:3}
];
const rank=[0,15,0,4,5,6,7,15,0,0];
(async()=>{
 let browser;
 try{
  assert.deepEqual(inventory.map(i=>CFG.weaponFxRank(i.id,i.enh)),rank);
  assert.equal(CFG.weaponFxRank('L04_T1',16),0);
  assert.equal(CFG.weaponFxRank('coat_leather',15),0);
  const port=await server.listen(0), url='http://localhost:'+port;
  const users=await Promise.all(['GlowOwner','GlowViewer'].map(async(name,i)=>{
    const res=await fetch(url+'/api/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,pass:'local-fixture-only'})});
    assert.equal(res.status,200);const {token}=await res.json(), id=server.db.session(token).account_id;
    server.db.save({...server.db.character(id),starter:1,clsset:1,cls:'นักธนู',lv:60,gold:100000,
      x:(smith.tx+(i?.45:0))*T,y:smith.ty*T,look:{g:'m'},eq:{weapon:'L04_T1'},enh:{weapon:14},bag:inventory});
    return {id,token};
  }));
  browser=await (isIos?webkit:chromium).launch();
  const errors=[];
  const [p,q]=await Promise.all(users.map(async({token})=>{
    const page=await browser.newPage({...devices[isIos?'iPhone 13':'Pixel 7'],viewport:{width:430,height:940},reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(t=>{
      localStorage.setItem('hl_token',t);
      window.weaponGlowDraws={};
      const original=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(src,...args){
        if(this.canvas.id==='c'&&src.dataset?.weaponGlow)window.weaponGlowDraws[src.dataset.weaponGlow]=(window.weaponGlowDraws[src.dataset.weaponGlow]||0)+1;
        return original.call(this,src,...args);
      };
    },token);
    await page.goto(url);
    await page.waitForFunction(()=>window.HLNET?.state==='online'&&HLNET.bag?.length>=10);
    if(await page.locator('#splash').isVisible())await page.locator('#splgo').tap({timeout:12000});
    return page;
  }));
  await q.waitForFunction(()=>HLNET.others.some(o=>o.look?.wfx===0));
  await p.locator('#bagb').tap();
  const bag=p.locator('#bag');
  const read=()=>bag.locator('[data-slot]').evaluateAll(ls=>ls.map(e=>+(e.querySelector('.itemmark')?.dataset.weaponFx||0)));
  assert.deepEqual(await read(),rank);
  await bag.getByRole('button',{name:'ลองกระเป๋าแบบใหม่'}).tap();
  assert.deepEqual(await read(),rank);
  const appearance=await bag.locator('[data-weapon-fx]').evaluateAll(ls=>Object.fromEntries(ls.map(e=>[e.dataset.weaponFx,[
    getComputedStyle(e).getPropertyValue('--weapon-glow').trim(),
    getComputedStyle(e,'::after').content
  ]])));
  assert.deepEqual([appearance[5],appearance[6],appearance[7],appearance[15]],[
    ['#ffab69','"◈"'],['#75dff8','""'],['#ff5375','"✷"'],['#ffd873','"✦✦"']
  ]);
  const pixels=await p.evaluate(()=>[5,6,7,15].map(rank=>{
    const ctx=document.createElement('canvas').getContext('2d');
    HL.drawWeaponHalo(ctx,rank,42,48,'E',0);
    const {data}=ctx.getImageData(43,18,34,24);
    let r=0,g=0,b=0;
    for(let i=0;i<data.length;i+=4){r+=data[i]*data[i+3];g+=data[i+1]*data[i+3];b+=data[i+2]*data[i+3]}
    return [r,g,b];
  }));
  assert.ok(pixels[0][1]>pixels[0][2]*1.25,'tier 5 reads copper rather than pink');
  assert.ok(pixels[1][2]>pixels[1][0]*1.8,'tier 6 reads icy blue rather than ruby');
  assert.ok(pixels[2][0]>pixels[2][1]*2.4,'tier 7 reads ruby rather than blue');
  assert.ok(pixels[2][2]>pixels[2][1]*1.2,'tier 7 reads ruby rather than copper');
  assert.ok(pixels[3][1]>pixels[2][1]*2,'max-enhanced retains bright gold');
  console.log('PASS copper 5, ice-blue 6, ruby 7 and gold +15 have distinct art and symbols');
  const slot=bag.locator('[data-slot="6"]');
  await slot.tap();
  assert.equal(await bag.locator('.dtl [data-weapon-fx]').getAttribute('data-weapon-fx'),'7');
  if(process.env.ITEM_PREVIEW_DIR){
    await bag.evaluate(el=>{const g=el.querySelector('.grid');el.scrollTop+=g.getBoundingClientRect().top-el.querySelector('h3').getBoundingClientRect().bottom-12});
    await bag.screenshot({path:join(process.env.ITEM_PREVIEW_DIR,'R124-Weapon-Glow.png')});
  }
  await bag.locator('.dtl button.go').tap();
  await p.waitForFunction(()=>HL.myWeaponFx()===7);
  await q.waitForFunction(()=>HLNET.others.some(o=>o.look?.wfx===7));
  await bag.locator('h3 button').tap();
  // Both viewpoints actually draw a glow on the main game canvas.
  await p.waitForFunction(()=>window.weaponGlowDraws[7]>0);
  await q.waitForFunction(()=>window.weaponGlowDraws[7]>0);
  // Equip the low-tier +14 weapon, then use the real smith control to reach cap.
  await p.locator('#bagb').tap();
  const old=await p.evaluate(()=>HLNET.bag.findIndex(e=>e.id==='L04_T1'&&e.enh===14));
  assert.ok(old>=0);
  await bag.locator('[data-slot="'+old+'"]').tap();
  await bag.locator('.dtl button.go').tap();
  await p.waitForFunction(()=>HLNET.eq?.weapon==='L04_T1'&&HLNET.enh?.weapon===14&&HL.myWeaponFx()===0);
  await q.waitForFunction(()=>HLNET.others.some(o=>o.look?.wfx===0));
  await bag.locator('h3 button').tap();
  server.sim.setRand(()=>0);
  await p.locator('#shb').tap();
  await p.locator('#enh').getByRole('button',{name:'ตีบวกเป็น +15',exact:true}).tap();
  await p.waitForFunction(()=>HLNET.enh?.weapon===15&&HL.myWeaponFx()===15);
  await q.waitForFunction(()=>HLNET.others.some(o=>o.look?.wfx===15));
  await p.waitForFunction(()=>window.weaponGlowDraws[15]>0);
  await q.waitForFunction(()=>window.weaponGlowDraws[15]>0);
  assert.deepEqual(errors,[]);
  console.log('PASS tier split, inventory glow, real +14→+15, equipped and nearby view updates, reduced-motion profile');
 }finally{if(browser)await browser.close();await server.close();fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;});
