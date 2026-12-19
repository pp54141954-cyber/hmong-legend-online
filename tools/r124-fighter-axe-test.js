'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{runInNewContext,Script}=require('node:vm');
const {CFG}=require('../shared/world'),{createSim}=require('../server/sim');
const cls='นักสู้', iron='อาคมหนังเหล็ก', counter='ตั้งกายรับแรง';
function lab(id='L23_T7',enh=0){
 const sim=createSim({rand:()=>.5}),z=sim.zones.field;
 const p={id:1,c:{zone:z.id,cls,lv:60,job:30,x:400,y:450,dir:'E',starter:1,eq:{weapon:id},enh:{weapon:enh},bag:[],sk:{[iron]:1,[counter]:1}}};
 sim.addPlayer(p);
 for(const v of Object.values(sim.zones))v.mons.length=0;
 z.inSafe=()=>false;z.pBlocked=z.boxBlocked=()=>false;
 const mons=[501,502].map((id,i)=>({id,c:{size:8,atk:16,hp:1e5,aggro:0,speed:0,leash:1000,atkRange:95,atkCd:99},state:'idle',hp:1e5,x:435+i*4,y:440.8,hx:435+i*4,hy:440.8,wx:435+i*4,wy:440.8,markT:0,t:100,atkT:100}));
 z.mons.push(...mons);
 let now=100;
 const tick=(s=.75)=>{for(let i=0;i<Math.round(s/.025);i++)sim.step(.025,now+=.025)};
 function incoming(){const m=mons[0];m.state='chase';m.target=p;m.atkT=0;const hp=p.hp;tick(.025);return hp-p.hp}
 function cast(key,{miss=false,swap=false,only=false}={}){
  p.c.x=400;p.c.y=450;p.c.dir='E';p.cd[key]=0;
  z.events.length=0;z.mons.splice(0,z.mons.length,...(miss?[]:only?[mons[0]]:mons));
  a.equal(sim.act(p,key,now),'ok');
  if(swap)swapOutAndBack();
  tick();
  z.mons.splice(0,z.mons.length,...mons);
  return z.events.filter(e=>e.k==='dmg');
 }
 function swapOutAndBack(){
  p.c.bag.push({id:'L22_T7',n:1});const i=p.c.bag.length-1;
  a.equal(sim.inv(p,'equip',i,now),'ok');a.equal(sim.inv(p,'equip',i,now),'ok');
 }
 return {p,sim,z,mons,tick,incoming,cast,swapOutAndBack};
}
test('only Spirit Axe tier 5–7 gets one counter bonus, on first target hit',()=>{
 for(const [t,pct] of [[5,10],[6,15],[7,20]]){
  const x=lab('L23_T'+t), y=lab('L22_T'+t);
  x.cast(6);y.cast(6);a.equal(x.incoming(),y.incoming());
  const acts=x.cast(7), base=y.cast(7);a.equal(acts.length,2);a.equal(base.length,2);
  a.deepEqual(acts.map(m=>m.axeProc),[true,undefined]);
  a.equal(acts[0].dmg,Math.round(x.p.atk*CFG.skillFor(cls,7).mult*(1+pct/100)));
  a.equal(acts[1].dmg,base[1].dmg);
 }
 for(const id of ['L23_T4','L22_T7','L24_T7','fists_hmong','L01_T7',null])a.equal(CFG.fighterAxePerk(id),null);
});
test('no bonus on generic guard, unguarded damage, dodges, or tier 4 at +15',()=>{
 for(const kind of ['generic','unguarded','dodge','low','no-hit']){
  const x=kind==='low'?lab('L23_T4',15):lab();
  if(kind==='generic')x.cast(2);
  else if(kind!=='unguarded')x.cast(6);
  if(kind==='dodge')x.p.invT=1;
  if(kind!=='no-hit'){const harm=x.incoming();a.equal(harm>0,kind!=='dodge')}
  a.equal(x.cast(7)[0].axeProc,undefined,kind);
 }
});
test('first hit while guarded starts the four-second timer and cannot be refreshed',()=>{
 const x=lab();x.cast(6);x.incoming();const first=x.p.axeCounter.until;
 x.tick(2.5);x.incoming();a.equal(x.p.axeCounter.until,first);
 x.tick(1.35);a.equal(x.cast(7)[0].axeProc,undefined);
});
test('a miss does not spend the charge, but the first landed counter spends it once',()=>{
 const x=lab();x.cast(6);x.incoming();a.deepEqual(x.cast(7,{miss:true}),[]);
 a.equal(x.cast(7)[0].axeProc,true);x.incoming();
 a.equal(x.cast(7)[0].axeProc,undefined);
});
test('swapping, changing zone, or dying clears pending bonus',()=>{
 for(const kind of ['swap','during','zone','death']){
  const x=lab();x.cast(6);x.incoming();
  if(kind==='swap')x.swapOutAndBack();
  if(kind==='zone'){const old=x.p.c.zone;x.p.c.zone='village2';x.tick(.025);x.p.c.zone=old}
  if(kind==='death'){x.p.hp=1;x.incoming();a.equal(x.p.dead,true);a.equal(x.p.axeCounter,null);continue}
  a.equal(x.cast(7,{swap:kind==='during'})[0].axeProc,undefined,kind);
 }
});
test('tooltip and proc feedback are wired and agree with all three server tiers',()=>{
 const html=readFileSync(require.resolve('../game/index.html'),'utf8');
 for(const [,s] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Script(s);
 const cfg=html.match(/CFG\.fighterAxePerk=id=>\{[\s\S]+?\n\};/)[0],ui=html.match(/const weaponPerkText=id=>\{[\s\S]+?\n\};/)[0];
 const c={CFG:{items:CFG.items},HL:{CFG:{swordPerk:CFG.swordPerk,bowPerk:CFG.bowPerk,fighterSpearPerk:CFG.fighterSpearPerk,skillFor:CFG.skillFor,fighterOccultPerk:CFG.fighterOccultPerk}}};
 runInNewContext(cfg+'\nHL.CFG.fighterAxePerk=CFG.fighterAxePerk;'+ui+'\nthis.tip=weaponPerkText;',c);
 for(const [t,n] of [[5,10],[6,15],[7,20]]){
  const id='L23_T'+t;a.equal(JSON.stringify(c.CFG.fighterAxePerk(id)),JSON.stringify(CFG.fighterAxePerk(id)));
  a.ok(c.tip(id).includes('ดาเมจ +'+n+'%'));
 }
 a.equal(c.tip('L23_T4'),'');a.match(html,/if\(e\.axeProc\)HL\.addNum[^\n]+สวนกลับ/);
});
