'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {CFG}=require('../shared/world');
const {createSim}=require('../server/sim');
const CLASS='นักดาบ', HEAVY=CFG.skillFor(CLASS,8);
function lab(id,{enh=0,cls=CLASS}={}) {
  const sim=createSim({rand:()=>.5}), z=sim.zones.field;
  const p={id:1,c:{zone:z.id,x:400,y:450,dir:'E',cls,lv:60,job:30,eq:{weapon:id},enh:{weapon:enh},bag:[],starter:1,sk:{[HEAVY.name]:1}}};
  sim.addPlayer(p); z.inSafe=()=>false;
  const m={id:1001,c:{...z.mons.find(m=>!m.c.boss).c,size:8,aggro:0,speed:0,leash:9999,atkRange:0,hp:1e6},
    state:'idle',hp:1e6,x:420,y:441,hx:420,hy:441,wx:420,wy:441,markT:0,t:1e6,atkT:1e6};
  for(const zone of Object.values(sim.zones))zone.mons.length=0;
  z.mons.push(m);
  let now=100;
  function hit(key='b',roll=.5,swap){
    let rolls=0;sim.setRand(()=>rolls++===1?roll:.5);z.events.length=0;
    p.cd={};assert.equal(sim.act(p,key,now),'ok');
    if(swap)swap();
    for(let i=0;i<14;i++)sim.step(.05,now+=.05);
    const hits=z.events.filter(e=>e.k==='dmg');
    assert.equal(hits.length,1);return hits[0];
  }
  function swap(id){p.c.bag.push({id,n:1});assert.equal(sim.inv(p,'equip',p.c.bag.length-1,now),'ok')}
  return {sim,p,hit,swap};
}
test('nine sword perks, only item tier 5–7; legacy items and bows excluded',()=>{
  for(const [n,kind] of [[1,'heavy'],[2,'agile'],[3,'crit']]){
    for(let i=1;i<=7;i++)assert.equal(CFG.swordPerk('L0'+n+'_T'+i)?.kind,i<5?undefined:kind);
  }
  for(const id of ['sword_hmong','L04_T7','constructor','',null])assert.equal(CFG.swordPerk(id),null);
});
test('mountain sword boosts only the named heavy skill, not basic hits or HP',()=>{
  for(const [i,n] of [[5,.12],[6,.18],[7,.24]]){
    const x=lab('L01_T'+i), other=lab('L02_T'+i);
    assert.equal(x.p.maxHp,other.p.maxHp);
    assert.equal(x.hit().dmg,x.p.atk);
    assert.equal(x.hit(8).dmg,Math.round(x.p.atk*HEAVY.mult*(1+n)));
  }
});
test('spirit sword increases movement and basic crit chance, not skill crit chance',()=>{
  for(const [i,n] of [[5,.02],[6,.03],[7,.04]]){
    const x=lab('L02_T'+i), base=lab('L01_T'+i), edge=.10+n-.005;
    assert.ok(Math.abs(x.p.bon.spd-base.p.bon.spd-n)<1e-9);
    assert.equal(x.p.bon.cdr,base.p.bon.cdr);
    assert.equal(x.hit('b',edge).crit,true);
    assert.equal(x.hit('b',.10+n+.005).crit,false);
    assert.equal(x.hit(8,edge).crit,false);
  }
});
test('talisman sword only boosts basic crit damage, not chance or noncrit damage',()=>{
  for(const [i,n] of [[5,.10],[6,.15],[7,.20]]){
    const x=lab('L03_T'+i);
    assert.equal(x.hit().dmg,x.p.atk);
    assert.equal(x.hit('b',.105).crit,false);
    assert.equal(x.hit('b',.01).dmg,Math.round(x.p.atk*(1.5+n)));
    assert.equal(x.hit(8,.01).dmg,Math.round(x.p.atk*HEAVY.mult*1.5));
  }
});
test('enhancement on tier 4, another class, and mid-cast swap do not grant a perk',()=>{
  const weak=lab('L01_T4',{enh:15});
  assert.equal(weak.hit(8).dmg,Math.round(weak.p.atk*HEAVY.mult));
  const wrong=lab('L02_T7',{cls:'ผู้พิทักษ์'});
  assert.equal(wrong.p.bon.spd,lab('L01_T7',{cls:'ผู้พิทักษ์'}).p.bon.spd);
  const x=lab('L01_T7');
  const r=x.hit(8,.5,()=>{x.swap('L02_T7');x.swap('L01_T7')});
  assert.equal(r.dmg,Math.round(x.p.atk*HEAVY.mult));
  const base=x.p.bon.spd;
  x.swap('L02_T7');assert.ok(Math.abs(x.p.bon.spd-base-.04)<1e-9);
  x.swap('L03_T7');assert.equal(x.p.bon.spd,base);
});
test('browser tooltip mirrors exactly the server data; preserves existing bow text',()=>{
  const html=readFileSync(require.resolve('../game/index.html'),'utf8');
  const sword=html.match(/CFG\.swordPerk=id=>\{[\s\S]+?\n\};/)[0];
  const ui=html.match(/const weaponPerkText=id=>\{[\s\S]+?\n\};/)[0];
  const ctx={CFG:{items:CFG.items},HL:{CFG:{bowPerk:CFG.bowPerk,skillFor:CFG.skillFor,fighterSpearPerk:CFG.fighterSpearPerk,fighterAxePerk:CFG.fighterAxePerk,fighterOccultPerk:CFG.fighterOccultPerk}}};
  runInNewContext(sword+'\nHL.CFG.swordPerk=CFG.swordPerk;\n'+ui+'\nthis.getText=weaponPerkText;',ctx);
  for(const id of Object.keys(CFG.items)){
    assert.equal(JSON.stringify(ctx.CFG.swordPerk(id)),JSON.stringify(CFG.swordPerk(id)));
  }
  assert.equal(ctx.getText('L01_T7'),HEAVY.name+': ดาเมจ +24%');
  assert.match(ctx.getText('L02_T6'),/เคลื่อนที่ \+3%.*โอกาสคริ \+3/);
  assert.match(ctx.getText('L03_T5'),/ดาเมจคริ \+10/);
  assert.match(ctx.getText('L06_T7'),/ยิงปกติโดนเป้าเดิม 4 นัดติด/);
  assert.equal(ctx.getText('L02_T4'),'');
});
