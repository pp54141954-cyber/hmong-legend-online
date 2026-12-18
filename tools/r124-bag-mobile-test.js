'use strict';
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {tmpdir}=require('node:os');
const {createServer}=require('../server/server');
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const tmp=mkdtempSync(join(tmpdir(),'hl-bag-test-'));
const s=createServer({dbFile:join(tmp,'game.db'),quiet:true,admins:[],gameFile:resolve(process.env.TEST_GAME_FILE||join(__dirname,'../game/index.html'))});
const item=(id,n=1,enh=0)=>({id,n,enh});
(async()=>{
  let b;
  try{
    await new Promise((r,j)=>{s.server.once('error',j);s.server.listen(0,'127.0.0.1',r)});
    const base='http://127.0.0.1:'+s.server.address().port;
    const name='BagFixture',pass='local-test-only';
    const a=await fetch(base+'/api/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,pass})});
    assert.equal(a.status,200);const {token}=await a.json();
    const id=s.db.session(token).account_id;
    s.db.save({...s.db.character(id),starter:1,clsset:1,lv:30,bag:[item('sword_iron',1,3),item('potion_s',2),item('potion_m',3),item('ore',5)],
      eq:{weapon:'sword_wood'},enh:{weapon:2}});
    b=await chromium.launch();
    const p=await b.newPage({...devices['Pixel 7'],viewport:{width:360,height:680}});
    const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.route(/\/(maps|sprites|icons)\//,r=>r.fulfill({status:404,body:''}));
    await p.addInitScript(({token,mode})=>{localStorage.setItem('hl_token',token);if(!localStorage.getItem('hl_bag_test_setup')&&mode){localStorage.setItem('hl_bagv2',mode);localStorage.setItem('hl_bag_test_setup','1')}},{token,mode:process.env.TEST_BAG_MODE||''});
    let inject=false;
    await p.routeWebSocket('**/ws',ws=>{
      const target=ws.connectToServer();
      ws.onMessage(raw=>{
        const m=JSON.parse(raw);
        if(inject&&m.t==='inv'&&m.op==='use'){inject=false;s.online.get(id).c.bag[1]=item('potion_m',3);}
        target.send(raw);
      });
    });
    await p.goto(base);await p.waitForFunction(()=>HLNET?.state==='online'&&HLNET.bag.length===4);
    const splash=p.locator('#splash');if(await splash.isVisible())await p.locator('#splgo').tap({timeout:10000});
    await p.locator('#bagb').tap();
    const panel=p.locator('#bag'), v2=p.locator('#bag.v2');
    if(!process.env.TEST_BAG_MODE){
      assert.equal(await v2.count(),0);
      await panel.getByRole('button',{name:'ลองกระเป๋าแบบใหม่'}).tap();
      await v2.waitFor();assert.equal(await p.evaluate(()=>localStorage.getItem('hl_bagv2')),'1');
      console.log('PASS original default and explicit preview opt-in');
    }
    const slot=i=>panel.locator('.grid [data-slot="'+i+'"]'), dt=panel.locator('.dtl');
    const choose=async i=>{await slot(i).tap();assert.equal(await dt.locator('.t>b').count(),1)};
    await slot(1).scrollIntoViewIfNeeded();const before=await panel.evaluate(e=>e.scrollTop);assert.ok(before>70);
    await choose(1);assert.match(await dt.textContent(),/ยาสมุนไพรเล็ก/);
    assert.ok(Math.abs(await panel.evaluate(e=>e.scrollTop)-before)<12);
    await dt.getByRole('button',{name:'ปิดรายละเอียด'}).tap();
    assert.equal(await dt.getByRole('button',{name:'ใช้',exact:true}).count(),0);
    assert.match(await dt.textContent(),/ดูรายละเอียด/);
    console.log('PASS tapping and dismissing details keeps scroll and clears actions');

    await choose(1);
    const player=s.online.get(id);player.c.bag.splice(1,1);player.bagDirty=true;
    await p.waitForFunction(()=>HLNET.bag[1]?.id==='potion_m');
    assert.equal(await dt.getByRole('button',{name:'ใช้',exact:true}).count(),0);
    console.log('PASS incoming inventory change clears a stale selection');

    player.c.bag=[item('sword_iron',1,3),item('potion_s',2),item('potion_m',3),item('ore',5)];player.bagDirty=true;
    player.hp=20;
    await p.waitForFunction(()=>HLNET.bag[1]?.id==='potion_s');
    await choose(1);inject=true;
    await dt.getByRole('button',{name:'ใช้',exact:true}).tap();
    await p.waitForFunction(()=>HLNET.stats.denied>0&&HLNET.bag[1]?.id==='potion_m');
    assert.ok(player.hp<65);assert.equal(player.c.bag[1].n,3);
    console.log('PASS changed slot is refused by server even before browser update');

    await choose(0);await dt.getByRole('button',{name:'ใส่',exact:true}).tap();
    await p.waitForFunction(()=>HLNET.eq.weapon==='sword_iron'&&HLNET.enh.weapon===3);
    assert.equal(player.c.bag[0].id,'sword_wood');assert.equal(player.c.bag[0].enh,2);
    await panel.locator('.dol [data-eq="weapon"]').tap();await dt.getByRole('button',{name:'ถอด',exact:true}).tap();
    await p.waitForFunction(()=>!HLNET.eq.weapon&&HLNET.bag.some(i=>i.id==='sword_iron'&&i.enh===3));
    console.log('PASS equipping and unequipping retains both enhancement levels');

    await panel.getByRole('button',{name:'กลับไปกระเป๋าเดิม'}).tap();
    assert.equal(await v2.count(),0);assert.equal(await p.evaluate(()=>localStorage.getItem('hl_bagv2')),'0');
    assert.deepEqual(errs,[]);
    console.log('PASS restoring legacy layout without changing inventory');
  } finally {if(b)await b.close();await s.close();rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
