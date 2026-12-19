'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{runInNewContext,Script}=require('node:vm');
const {CFG}=require('../shared/world'),{createSim}=require('../server/sim');
const cls='นักสู้', name='หมัดเจาะเกราะ';
function lab(id,d,options={}){
 const {side=0,swap=false,key=3,enh=0,job=30}=options;
 const sim=createSim({rand:()=>.5}),z=sim.zones.field;
 const p={id:1,c:{zone:z.id,cls,lv:60,job,x:400,y:450,dir:'E',starter:1,eq:{weapon:id},enh:{weapon:enh},bag:[],sk:{[name]:1}}};
 sim.addPlayer(p);for(const v of Object.values(sim.zones))v.mons.length=0;z.inSafe=()=>false;
 const x=400+d,y=436+8*.6+side;
 const m={id:501,c:{size:8,hp:1e5,aggro:0,speed:0,leash:1000,atkRange:0},state:'idle',hp:1e5,x,y,hx:x,hy:y,wx:x,wy:y,markT:0,t:100,atkT:100};z.mons.push(m);
 const before={hp:p.maxHp,move:p.bon.spd,atk:p.atk,mp:p.mp};
 const code=sim.act(p,key,100),spent=before.mp-p.mp,cd=p.cd[key];
 if(swap){
   p.c.bag.push({id:'L24_T7',n:1});a.equal(sim.inv(p,'equip',0,100),'ok');
   if(swap==='return')a.equal(sim.inv(p,'equip',0,100),'ok');
 }
 for(let i=0;i<18;i++)sim.step(.025,100+i*.025);
 return {code,before,spent,cd,hit:z.events.find(e=>e.k==='dmg')};
}
test('only L22 tier 5–7 activates the named move bonus',()=>{
 a.equal(CFG.skillFor(cls,3).range,70);
 for(let t=1;t<=7;t++)a.deepEqual(CFG.fighterSpearPerk('L22_T'+t),t<5?null:{skillKey:3,reach:[6,9,12][t-5]});
 for(const id of ['L23_T7','L24_T7','L01_T7','L05_T7','fists_hmong',null,'constructor'])a.equal(CFG.fighterSpearPerk(id),null);
});
test('exact reach boundary applies to hit checks, not width',()=>{
 for(let t=5;t<=7;t++){
  const id='L22_T'+t, bound=70+8+[6,9,12][t-5]; // server adds target hitbox size
  a.ok(lab(id,bound).hit);
  a.equal(lab(id,bound+1).hit,undefined);
  a.equal(lab(id,bound-1,{side:25}).hit,undefined);
  a.equal(lab('L24_T'+t,bound).hit,undefined);
 }
});
test('same damage, MP, cooldown, and base stats as equal-tier Fighter weapon',()=>{
 const x=lab('L22_T7',60),y=lab('L23_T7',60);
 a.deepEqual([x.before,x.spent,x.cd,x.hit],[y.before,y.spent,y.cd,y.hit]);
 a.equal(lab('L22_T7',57,{key:'b'}).hit,undefined);
});
test('enhancement does not unlock lower tier; Job gate remains',()=>{
 a.equal(lab('L22_T4',83,{enh:15}).hit,undefined);
 a.equal(lab('L22_T7',83,{job:2}).code,'locked');
});
test('re-equipping during a cast does not carry the long range',()=>{
 for(const swap of [true,'return'])a.equal(lab('L22_T7',85,{swap}).hit,undefined);
});
test('browser config, preview and inventory tooltip match server',()=>{
 const html=readFileSync(require.resolve('../game/index.html'),'utf8');
 for(const [,s] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Script(s);
 const cfg=html.match(/CFG\.fighterSpearPerk=id=>\{[\s\S]+?\n\};/)[0];
 const text=html.match(/const weaponPerkText=id=>\{[\s\S]+?\n\};/)[0];
 const c={CFG:{items:CFG.items},HL:{CFG:{skillFor:CFG.skillFor,swordPerk:CFG.swordPerk,bowPerk:CFG.bowPerk,fighterAxePerk:CFG.fighterAxePerk,fighterOccultPerk:CFG.fighterOccultPerk}}};
 runInNewContext(cfg+'\nHL.CFG.fighterSpearPerk=CFG.fighterSpearPerk;'+text+'\nthis.tip=weaponPerkText',c);
 for(const [t,r] of [[5,76],[6,79],[7,82]])a.equal(c.tip('L22_T'+t),'หมัดเจาะเกราะ: ระยะ '+r+' (+'+(r-70)+')');
 a.equal(c.tip('L22_T4'),'');
 a.match(c.tip('L02_T7'),/โอกาสคริ/);a.match(c.tip('L05_T7'),/ดาเมจคริ/);
 a.match(html,/if\(spear\?\.skillKey===i&&sk\.shape==='line'\)sk=\{\.\.\.sk,range:sk\.range\+spear\.reach\}/);
});
