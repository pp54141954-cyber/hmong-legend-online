'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {createServer}=require('../server/server'),{CFG,SKILL_TABLE}=require('../shared/world'),{chromium,webkit,devices}=require('playwright');
const mode=process.env.CAST19_BROWSER==='webkit'?'webkit':'chromium';
const ok=(n,v)=>{assert.ok(v,n);console.log('PASS '+n)};
const sleep=t=>new Promise(r=>setTimeout(r,t));
async function until(f,n){for(let i=0;i<300;i++){if(await f())return;await sleep(40)}throw Error('TIMEOUT '+n)}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fighter-r124-staging-'));let server,br,ctx;
 try{
  ok('approved 19 frame artwork',crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../game/sprites/fighter_cast19_user.webp'))).digest('hex')==='414161a85092355712e6ad1b3522c0497bbce950bfa16431055c92bfde3bff1e');
  server=createServer({dbFile:path.join(dir,'local.sqlite'),quiet:true,startZone:'village2'});
  const start=server.sim.zones.village2.G.D.start;
  const reg=server.db.register('FighterStage','testpass123',{zone:'village2',x:start[0],y:start[1]});assert.ok(reg.id);
  const c=server.db.character(reg.id);c.cls='นักสู้';c.clsset=1;c.starter=1;c.job=30;c.lv=30;c.eq={weapon:'fists_iron',armor:'coat_cloth'};
  const skills=SKILL_TABLE.filter(r=>r[0]==='นักสู้'&&r[3]==='a'&&r[2]!=='ท่าพื้นฐาน');
  assert.equal(skills.length,11);c.sk=Object.fromEntries(skills.slice(2).map(r=>[r[2],1]));server.db.save(c);
  const port=await server.listen(0),url='http://127.0.0.1:'+port;
  const plain=await(await fetch(url+'/?splash=0')).text(),stage=await(await fetch(url+'/?splash=0&fightercast19=1')).text();
  ok('regular R124 route isolated',!plain.includes('HLFighter19Cast'));
  ok('five staging modules injected',stage.includes('HLGrandStage')&&stage.includes('HLFighter19Cast')&&(stage.match(/<\/script>/g)||[]).length>=(plain.match(/<\/script>/g)||[]).length+5);
  br=await(mode==='webkit'?webkit:chromium).launch();
  ctx=await br.newContext({...devices[mode==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:915,height:412}});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/?splash=0&fightercast19=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.HL?.confirmFighterStageSkill&&window.HLFighter19Cast?.installed&&window.HLGrandStage,{timeout:30000});
  try { await page.locator('#net:not([hidden])').waitFor({timeout:16000}); }
  catch(e){
   const state=await page.evaluate(async()=>{
     let probe;try{const res=await fetch('/api/hello',{cache:'no-store'});probe={status:res.status,body:await res.text()}}catch(e){probe={error:String(e)}}
     return {netHidden:document.getElementById('net')?.hidden,splashHidden:document.getElementById('splash')?.hidden,
       splash:window.SND?.splash,webdriver:navigator.webdriver,
       netState:window.HLNET?.state,auth:window.HLNET?.auth,readyState:document.readyState,probe};
   }).catch(e=>({error:String(e)}));
   console.log('WEBKIT_LOGIN_DIAGNOSTICS',JSON.stringify(state));
   const out=path.join(__dirname,'test-artifacts');fs.mkdirSync(out,{recursive:true});
   await page.screenshot({path:path.join(out,'fighter-r124-'+mode+'-login-diagnostic.png')}).catch(()=>{});
   throw e;
  }
  await page.locator('#netn').fill('FighterStage');await page.locator('#netp').fill('testpass123');await page.locator('#netlogin').click();
  await page.waitForFunction(()=>window.HLNET?.joined&&window.HLNET?.auth&&window.HL.curCls()==='นักสู้'&&window.HLNET?.sk?.['หมัดเจาะเกราะ']>0,{timeout:30000});
  await page.waitForFunction(()=>window.HLFighter19Cast?.ready&&window.HLGrandStage?.fighterApprovedAtlasReady&&window.HLGrandStage?.fighterDirectionalAtlasReady,{timeout:30000});
  const p=server.online.get(reg.id);ok('Fighter websocket connected',p&&p.maxMp===147);
  async function cast(slot,face,costume){
   await page.waitForFunction(()=>!window.HL.PS.cast,{timeout:15000});
   p.mp=p.maxMp;p.cd[slot]=0;p.castUntil=0;
   const prev=await page.evaluate(({slot,face})=>{
    window.HL.setSlot(0,slot);window.HL.player.dir=face;window.HL.PS.mp=window.HL.PS.maxMp;window.HL.PS.cd[slot]=0;
    return {cast:window.HLFighter19Cast.draws,vfx:window.HLGrandStage.fighterAtlasFrames}
   },{slot,face});
   const denied=p.denied||0;
   await page.locator('#skills button.sk[data-i="'+slot+'"]').tap({timeout:12000});
   await until(()=>p.cd[slot]>0,'server accepted '+slot);
   // Assert on the server's MP immediately upon acceptance; WebKit rendering
   // can take seconds, during which normal server regen restores MP.
   const cost=CFG.mp.costOf('นักสู้',slot),mpAccepted=p.mp;
   assert.ok(mpAccepted>=p.maxMp-cost-.2&&mpAccepted<=p.maxMp-cost+1.5,
     'server MP debit mismatch '+JSON.stringify({slot,face,cost,mpAccepted,maxMp:p.maxMp}));
   await page.waitForFunction(({slot,face,prev})=>
    window.HLGrandStage.fighterAtlasFrames>prev.vfx&&window.HLGrandStage.fighterLastFrame?.slot===slot&&window.HLGrandStage.fighterLastFrame?.dir===face,
    {slot,face,prev},{timeout:16000});
   const now=await page.evaluate(()=>({draw:window.HLFighter19Cast.draws,pending:window.HL.fighterStagePending}));
   assert.equal(now.pending,null);assert.equal(p.denied||0,denied);
   if(costume)assert.equal(now.draw,prev.cast,'Costume should preserve native character sprite');
   else assert.ok(now.draw>prev.cast,'Cast19 not drawn');
   assert.ok(p.mp>=0&&p.mp<=p.maxMp,'server MP remains within valid range');
  }
  for(const face of ['S','N','W','E'])for(let slot=3;slot<=11;slot++)await cast(slot,face,false);
  console.log('PASS 36 HUD + server + Cast19 + VFX');
  for(const costume of ['knight','sage','dragon']){
   const id=Object.keys(CFG.items).find(k=>CFG.items[k]?.cos===costume);assert.ok(id);
   p.c.eq.costume=id;p.bagDirty=true;
   await page.waitForFunction(c=>window.HL.myCos()?.costume===c,costume,{timeout:10000});
   for(const face of ['S','N','W','E'])await cast(3,face,true);
  }
  console.log('PASS 12 costume directions');
  p.c.eq.costume=null;p.bagDirty=true;
  await page.waitForFunction(()=>!window.HL.myCos()?.costume,{timeout:10000});
  await cast(3,'S',false);
  await page.waitForFunction(()=>!window.HL.PS.cast,{timeout:15000});
  p.mp=0;p.cd[3]=0;p.castUntil=0;const den=p.denied||0;
  const race=await page.evaluate(()=>{
   window.HL.PS.mp=147;window.HL.PS.cd[3]=0;window.HL.setSlot(0,3);
   const draws=window.HLFighter19Cast.draws;
   document.querySelector('#skills button.sk[data-i="3"]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch'}));
   return {draws,cast:window.HL.PS.cast,pending:window.HL.fighterStagePending};
  });
  ok('stale MP does not start visual before ACK',!race.cast&&race.pending?.k===3);
  await until(()=>(p.denied||0)>den,'server MP denial');
  await page.waitForFunction(()=>window.HL.fighterStagePending===null,{timeout:10000});
  ok('server denied skill has no Cast19 visual',(await page.evaluate(()=>window.HLFighter19Cast.draws))===race.draws);
  ok('no browser JS errors',errors.length===0);
  const out=path.join(__dirname,'test-artifacts');fs.mkdirSync(out,{recursive:true});
  await page.screenshot({path:path.join(out,'fighter-r124-'+mode+'.png')});
  console.log('RESULT PASS EMULATOR '+mode+'; physical devices NOT tested');
 }finally{if(ctx)await ctx.close().catch(()=>{});if(br)await br.close().catch(()=>{});if(server)await server.close().catch(()=>{});fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error('FAIL FIGHTER staging '+mode,e.stack||e);process.exitCode=1});