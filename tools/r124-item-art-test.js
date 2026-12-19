'use strict';
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {createServer}=require('../server/server');
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {CFG,T}=require('../shared/world');
const dir=mkdtempSync(join(tmpdir(),'hl-item-art-'));
const archer=process.env.ITEM_TEST_CLASS==='archer';
const first=archer?'L04':'L01', eq=first+'_T7', shopId=first+'_T2';
const shop=CFG.npcs.find(n=>n.zone==='village2'&&n.role!=='smith');
const smith=CFG.npcs.find(n=>n.zone==='village2'&&n.role==='smith');
const s=createServer({dbFile:join(dir,'fixture.db'),quiet:true,admins:[],startZone:shop.zone});
const preview=process.env.ITEM_PREVIEW_DIR;
const ios=process.env.ITEM_TEST_ENGINE==='webkit';
const gearIds=(archer?['L04','L05','L06']:['L01','L02','L03']).flatMap(line=>Array.from({length:7},(_,i)=>line+'_T'+(i+1)));
const bagIds=[eq,'potion_s','ore','enh_stone',first+'_T4',first+'_T5','potion_m',...gearIds.filter(id=>![eq,first+'_T4',first+'_T5'].includes(id))];
(async()=>{
let b;
try{
  await new Promise((r,j)=>{s.server.once('error',j);s.server.listen(0,'127.0.0.1',r)});
  const base='http://127.0.0.1:'+s.server.address().port;
  const res=await fetch(base+'/api/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'ItemArtFixture',pass:'local-preview-fixture'})});
  assert.equal(res.status,200);const {token}=await res.json(),id=s.db.session(token).account_id;
  const start=s.db.character(id);s.db.save({...start,x:shop.tx*T,y:shop.ty*T,cname:'ตัวอย่างไอเทม',cls:CFG.items[eq].cls,clsset:1,starter:1,lv:60,gold:2500,look:{g:'m'},
    eq:{weapon:first+'_T1',armor:'coat_leather'},enh:{weapon:2},
    bag:bagIds.map((id,i)=>({id,n:([1,12,7,3,1,1,3][i]??1),...(id===eq?{enh:4}:{})}))});
  b=await (ios?webkit:chromium).launch();
  const p=await b.newPage({...devices[ios?'iPhone 13':'Pixel 7'],viewport:{width:430,height:940},deviceScaleFactor:2});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(t=>localStorage.setItem('hl_token',t),token);
  await p.goto(base);
  await p.waitForFunction(id=>window.HLNET?.state==='online'&&HLNET.bag.some(i=>i.id===id),eq);
  if(await p.locator('#splash').isVisible())await p.locator('#splgo').tap({timeout:15000});
  await p.locator('#bagb').tap();
  const bag=p.locator('#bag');
  const legacySrc=await bag.locator('img').evaluateAll(images=>images.map(i=>i.src));
  const matchingSrc=await p.evaluate(id=>HL.itemIcon(id),eq);
  assert.ok(legacySrc.includes(matchingSrc),'legacy bag renders the new exact-ID icon');
  console.log('PASS legacy bag renders new exact-ID weapon art');
  await bag.getByRole('button',{name:'ลองกระเป๋าแบบใหม่'}).tap();
  const cells=bag.locator('.grid [data-slot]');
  const art=async locator=>locator.evaluate(x=>x.querySelector('img').src);
  const awaitIcons=()=>p.waitForFunction(()=>[...document.querySelectorAll('#bag .grid img')].every(x=>x.complete&&x.naturalWidth>0));
  await awaitIcons();
  const byIndex=n=>cells.nth(n).locator('.itemmark');
  const weapon=await art(byIndex(0)),potion=await art(byIndex(1)),ore=await art(byIndex(2)),ward=await art(byIndex(3));
  assert.equal(new Set([weapon,potion,ore,ward]).size,4);
  assert.ok([weapon,potion,ore,ward].every(src=>src.startsWith('data:image/png;base64,')));
  assert.deepEqual(await Promise.all([0,1,2,3].map(n=>byIndex(n).getAttribute('data-kind'))),['weapon','use','material','ward']);
  assert.equal(await byIndex(0).getAttribute('data-tier'),'7');assert.equal(await byIndex(0).locator('.itemrank').innerText(),'7');
  const iconById=Object.fromEntries(await Promise.all(gearIds.map(async id=>{
    const mark=byIndex(bagIds.indexOf(id));
    const src=await art(mark);
    assert.equal(await mark.getAttribute('data-tier'),id.slice(-1),id);
    assert.equal(await mark.locator('img').evaluate(img=>img.naturalWidth),44,id);
    assert.equal(src,await p.evaluate(id=>HL.itemIcon(id),id),id);
    return [id,src];
  })));
  assert.equal(new Set(Object.values(iconById)).size,21);
  assert.equal(weapon,matchingSrc);
  const unaffected=await p.evaluate(()=>[HL.itemIcon('L14_T7'),HL.itemIcon('sword_hmong')]);
  assert.equal(unaffected[0],unaffected[1],'Guardian alias unchanged');
  assert.equal(await byIndex(4).locator('.itemrank').innerText(),'4');assert.equal(await byIndex(5).locator('.itemrank').innerText(),'5');
  console.log('PASS all 21 weapon IDs use distinct loaded art with correct tier badges; Guardian fallback unchanged');
  await cells.nth(0).tap();assert.match(await bag.locator('.dtl').innerText(),/ระดับ 7\/7/);
  assert.match(await bag.locator('.dtl').innerText(),/ต้องการ Lv 60/);
  assert.match(await bag.locator('.dtl').innerText(),/\+4/);
  assert.equal(await art(bag.locator('.dtl .itemmark')),weapon);
  console.log('PASS bag details tie tier, required level and enhancement to the selected item');
  if(archer){
    assert.match(await bag.locator('.dtl').innerText(),/ยิงปกติใส่บอส: ดาเมจ \+4%/);
    for (const [id,expected] of [['L05_T7',/ดาเมจคริ \+16 จุดเปอร์เซ็นต์/],['L06_T7',/4 นัดติด: นัดที่ 4 ดาเมจ \+20%/]]) {
      await cells.nth(bagIds.indexOf(id)).tap();
      assert.match(await bag.locator('.dtl').innerText(),expected);
    }
    console.log('PASS distinct in-game bow perk descriptions on tier 7');
  }
  if(preview){await p.evaluate(()=>document.fonts.ready);await bag.evaluate(el=>{const g=el.querySelector('.grid');el.scrollTop+=g.getBoundingClientRect().top-el.querySelector('h3').getBoundingClientRect().bottom-12});await bag.screenshot({path:join(preview,(archer?'R124-Archer-':'R124-Swordsman-')+(ios?'iPhone':'Android')+'.png')})}
  await bag.locator('h3 button').tap();

  const nearby=p.locator('#shb');
  await nearby.waitFor({state:'visible'});await nearby.tap();
  const shopUI=p.locator('#shop');
  const potRow=shopUI.locator('[data-shop="potion_s"]');
  assert.equal(await art(potRow),potion);
  const wRow=shopUI.locator(`[data-shop="${shopId}"]`);
  assert.equal(await art(wRow),iconById[shopId]);
  assert.equal(await wRow.locator('.itemrank').innerText(),'2');
  assert.match(await wRow.innerText(),/ราคา 150 เงิน/);
  assert.match(await wRow.innerText(),/ระดับ 2\/7/);
  await shopUI.locator('h3 button').tap();
  console.log('PASS shop uses the same potion art and original server price, and exposes weapon tier');

  const player=s.online.get(id),x=smith.tx*T,y=smith.ty*T;
  player.c.x=x;player.c.y=y;await p.evaluate(([x,y])=>{HL.player.x=x;HL.player.y=y},[x,y]);
  await p.waitForFunction(()=>document.querySelector('#shb').dataset.role==='smith');
  await nearby.tap();
  const smithUI=p.locator('#enh');
  const row=smithUI.getByRole('button',{name:'เลือก '+CFG.items[eq].name});
  assert.equal(await art(row),weapon);
  assert.match(await row.innerText(),/ระดับ 7\/7/);
  assert.equal(await art(smithUI.locator('.enhbuy')),ward);
  assert.match(await smithUI.locator('.enhbuy').innerText(),/500 เงิน/);
  assert.equal(player.c.gold,2500);assert.equal(player.c.bag.find(o=>o.id===eq).enh,4);
  assert.deepEqual(errs,[]);
  console.log('PASS smith uses the same weapon and protection art; viewing changes no gold or enhancement');
}finally{if(b)await b.close();await s.close();rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
