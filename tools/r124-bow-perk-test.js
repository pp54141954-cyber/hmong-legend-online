'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {CFG}=require('../shared/world');
const {createSim}=require('../server/sim');
function lab(id) {
  const sim=createSim({rand:()=>.5}), z=sim.zones.field;
  const original=z.mons.find(m=>!m.c.boss), boss=Object.values(CFG.monsters).find(m=>m.boss);
  const p={id:1,c:{zone:z.id,x:400,y:450,dir:'E',cls:'นักธนู',lv:60,job:30,eq:{weapon:id},bag:[],starter:1}};
  sim.addPlayer(p);
  z.inSafe=()=>false;
  const mon=(id,kind,x,y)=>({id,c:{...kind,size:8,aggro:0,speed:0,leash:9999,atkRange:0,hp:100000},state:'idle',hp:100000,markT:0,t:1e6,atkT:1e6,x,y,hx:x,hy:y,wx:x,wy:y});
  const a=mon(1001,original.c,490,440.8), b=mon(1002,boss,490,459.8);
  z.mons.splice(0,z.mons.length,a,b);
  let now=100;
  const tick=n=>{for(let j=0;j<n;j++){now+=.05;sim.step(.05,now)}};
  function fire({target=a,crit=false,miss=false,swap}={}) {
    p.c.y=miss?390:target.y+9.2;
    // Keep the unused target beyond the collision radius of this shot.
    z.mons[0]=target;
    z.mons.length=1;
    sim.setRand(()=>crit?0:.5);
    z.events.length=0;
    assert.equal(sim.act(p,'b',now),'ok');
    if(swap)swap();
    tick(13);
    return z.events.find(e=>e.k==='dmg');
  }
  return {sim,p,a,b,fire,tick};
}
test('three exclusive bow lines unlock only at tiers 5–7',()=>{
  for(const [i,kind,values] of [[4,'boss',[2,3,4]],[5,'crit',[8,12,16]],[6,'streak',[10,15,20]]]){
    for(let tier=1;tier<=7;tier++){
      const got=CFG.bowPerk('L0'+i+'_T'+tier);
      if(tier<5)assert.equal(got,null);
      else assert.deepEqual([got.kind,got.pct],[kind,values[tier-5]]);
    }
  }
  for(const id of ['bow_hmong','L01_T7','L14_T7','constructor','',null])assert.equal(CFG.bowPerk(id),null);
});
test('hunting bow adds tier bonus to boss hits only; tier 4 does not proc even at +15',()=>{
  for(const [id,n] of [['L04_T4',0],['L04_T5',.02],['L04_T6',.03],['L04_T7',.04]]){
    const x=lab(id);
    if(!n){x.p.c.enh.weapon=15;x.sim.stats(x.p)}
    assert.equal(x.fire().dmg,x.p.atk);
    assert.equal(x.fire({target:x.b}).dmg,Math.round(x.p.atk*(1+n)));
  }
});
test('spirit bow raises critical damage but not normal damage or chance',()=>{
  for(const [id,n] of [['L05_T5',.08],['L05_T6',.12],['L05_T7',.16]]){
    const x=lab(id), normal=x.fire(), crit=x.fire({crit:true});
    assert.equal(normal.crit,false);assert.equal(normal.dmg,x.p.atk);
    assert.equal(crit.crit,true);assert.equal(crit.dmg,Math.round(x.p.atk*.9*(1.5+n)));
  }
});
test('wind bow procs on the fourth consecutive normal arrow, then starts over',()=>{
  for(const [id,n] of [['L06_T5',.10],['L06_T6',.15],['L06_T7',.20]]){
    const x=lab(id);
    for(let i=1;i<=8;i++){
      const r=x.fire();
      assert.equal(r.dmg,Math.round(x.p.atk*(i%4===0?1+n:1)));
      assert.equal(r.bowProc,i%4===0?'streak':undefined);
    }
  }
});
test('wind resets on target change, miss, timeout or unequip / requip',()=>{
  const x=lab('L06_T7');for(let i=0;i<3;i++)x.fire();
  assert.equal(x.fire({target:x.b}).bowProc,undefined);
  for(let i=0;i<2;i++)x.fire({target:x.b});
  assert.equal(x.fire({miss:true}),undefined);
  assert.equal(x.fire({target:x.b}).bowProc,undefined);
  for(let i=0;i<2;i++)x.fire({target:x.b});
  x.tick(90);assert.equal(x.fire({target:x.b}).bowProc,undefined);
  x.fire();x.fire();x.fire();
  assert.equal(x.fire({swap:()=>{
    assert.equal(x.sim.inv(x.p,'unequip','weapon',100),'ok');
    const j=x.p.c.bag.findIndex(i=>i.id==='L06_T7');assert.equal(x.sim.inv(x.p,'equip',j,100),'ok');
  }}).bowProc,undefined);
  assert.equal(x.fire().bowProc,undefined);
});
