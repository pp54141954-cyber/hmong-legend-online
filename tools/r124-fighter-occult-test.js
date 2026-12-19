'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{runInNewContext,Script}=require('node:vm');
const {CFG}=require('../shared/world'),{createSim}=require('../server/sim');
const cls='นักสู้', form='แปลงร่างสัตว์ร้าย', pounce='จู่โจมสัตว์ร้าย';
function lab(id='L24_T7',{enh=0,job=30}={}){
 const sim=createSim({rand:()=>.5}),z=sim.zones.field;
 const p={id:1,c:{zone:z.id,cls,lv:60,job,x:400,y:450,dir:'E',starter:1,eq:{weapon:id},enh:{weapon:enh},bag:[],sk:{[form]:1,[pounce]:1}}};
 sim.addPlayer(p);
 for(const v of Object.values(sim.zones))v.mons.length=0;
 z.inSafe=()=>false;z.pBlocked=z.boxBlocked=()=>false;
 const mons=[501,502].map((id,i)=>({id,c:{size:8,atk:20,hp:1e5,aggro:0,speed:0,leash:1000,atkRange:95,atkCd:99},state:'idle',hp:1e5,x:435+i*4,y:440.8,hx:435+i*4,hy:440.8,wx:435+i*4,wy:440.8,markT:0,t:100,atkT:100}));
 z.mons.push(...mons);
 let now=100;
 const tick=(s=.75)=>{for(let i=0;i<Math.round(s/.025);i++)sim.step(.025,now+=.025)};
 function swap(){
   p.c.bag.push({id:'L22_T7',n:1});const i=p.c.bag.length-1;
   a.equal(sim.inv(p,'equip',i,now),'ok');a.equal(sim.inv(p,'equip',i,now),'ok');
 }
 function cast(key,{miss=false,mutate,expect='ok'}={}){
   p.c.x=400;p.c.y=450;p.c.dir='E';p.cd[key]=0;
   z.events.length=0;z.mons.splice(0,z.mons.length,...(miss?[]:mons));
   const mp=p.mp,code=sim.act(p,key,now),spent=mp-p.mp,cd=p.cd[key];
   a.equal(code,expect);
   if(mutate)mutate();
   tick();
   z.mons.splice(0,z.mons.length,...mons);
   return {hits:z.events.filter(e=>e.k==='dmg'),spent,cd,mp:p.mp};
 }
 return {p,sim,z,mons,cast,tick,swap};
}
test('Occult Spear refund on first pounce hit only, exactly 2/3/4 MP',()=>{
 for(const t of [5,6,7]){
  const x=lab('L24_T'+t), y=lab('L22_T'+t),n=t-3;
  x.cast(9);y.cast(9);
  const v=x.cast(10),w=y.cast(10);a.equal(v.hits.length,2);a.equal(w.hits.length,2);
  a.deepEqual(v.hits.map(x=>x.occultMp),[n,undefined]);
  a.deepEqual(v.hits.map(x=>x.dmg),w.hits.map(x=>x.dmg));
  a.equal(v.spent,w.spent);a.equal(v.cd,w.cd);a.ok(Math.abs(v.mp-w.mp-n)<1e-9);
  a.equal(x.cast(10).hits[0].occultMp,undefined);
 }
});
test('tier 4 +15, other weapons, no form, and locked job do not refund',()=>{
 for(const id of ['L24_T4','L22_T7','L23_T7','fists_hmong','L03_T7',null])a.equal(CFG.fighterOccultPerk(id),null);
 const x=lab('L24_T4',{enh:15});x.cast(9);a.equal(x.cast(10).hits[0].occultMp,undefined);
 a.equal(lab().cast(10).hits[0].occultMp,undefined);
 lab('L24_T7',{job:2}).cast(9,{expect:'locked'});
});
test('miss or basic attack does not consume the refund; a new form grants one again',()=>{
 const x=lab();x.cast(9);a.deepEqual(x.cast(10,{miss:true}).hits,[]);
 a.equal(x.cast('b').hits[0].occultMp,undefined);
 a.equal(x.cast(10).hits[0].occultMp,4);
 a.equal(x.cast(10).hits[0].occultMp,undefined);
 x.tick(22);x.cast(9);a.equal(x.cast(10).hits[0].occultMp,4);
});
test('form expiry, weapon swaps, zone changes and death clear eligibility',()=>{
 for(const type of ['expiry','swap','during','form-swap','zone','dead']){
   const x=lab();x.cast(9,{mutate:type==='form-swap'?x.swap:undefined});
   if(type==='expiry')x.tick(12);
   if(type==='swap')x.swap();
   if(type==='zone'){const z=x.p.c.zone;x.p.c.zone='village2';x.tick(.025);x.p.c.zone=z}
   if(type==='dead'){
    const m=x.mons[0];x.p.hp=1;m.state='chase';m.target=x.p;m.atkT=0;x.tick(.025);
    a.equal(x.p.dead,true);a.equal(x.p.occultForm,null);continue;
   }
   a.equal(x.cast(10,{mutate:type==='during'?x.swap:undefined}).hits[0].occultMp,undefined,type);
 }
});
test('refund does not exceed max MP, even on multiple targets',()=>{
 const x=lab();x.cast(9);
 const r=x.cast(10,{mutate:()=>{x.p.mp=x.p.maxMp-1}});
 a.ok(r.mp<=x.p.maxMp);
 a.deepEqual(r.hits.map(x=>x.occultMp),[1,undefined]);
 a.equal(x.cast(10).hits[0].occultMp,undefined);
});
test('browser parses, mirrors the tier data and shows inventory/refund text',()=>{
 const html=readFileSync(require.resolve('../game/index.html'),'utf8');
 for(const [,s] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Script(s);
 const cfg=html.match(/CFG\.fighterOccultPerk=id=>\{[\s\S]+?\n\};/)[0],ui=html.match(/const weaponPerkText=id=>\{[\s\S]+?\n\};/)[0];
 const c={CFG:{items:CFG.items},HL:{CFG:{...CFG}}};
 runInNewContext(cfg+'\nHL.CFG.fighterOccultPerk=CFG.fighterOccultPerk;'+ui+'\nthis.tip=weaponPerkText;',c);
 for(const t of [5,6,7]){
   const id='L24_T'+t;a.equal(JSON.stringify(c.CFG.fighterOccultPerk(id)),JSON.stringify(CFG.fighterOccultPerk(id)));
   a.ok(c.tip(id).includes('คืน MP '+(t-3)));
 }
 a.equal(c.tip('L24_T4'),'');a.match(html,/if\(e\.occultMp\)HL\.addNum/);
});
