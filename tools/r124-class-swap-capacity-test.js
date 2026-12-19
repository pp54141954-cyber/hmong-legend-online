'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createSim}=require('../server/sim.js');
const {CFG,ZONES,T}=require('../shared/world.js');

function fixture({filled=0, first=false, cls='ผู้พิทักษ์', id='L14_T5', enh=12, safe=true}={}) {
  const sim=createSim();
  const zone=Object.keys(ZONES).find(k=>/village/.test(k));
  let pos;
  for(let y=0; y<200&&!pos; y++) for(let x=0;x<200;x++) {
    if (!!ZONES[zone].safe(x,y)===safe) {pos={x:(x+.5)*T,y:(y+.5)*T};break;}
  }
  assert.ok(pos);
  const p={id:'fixture',c:{...pos,zone,lv:60,job:30,cls,clsset:first?0:1,
    starter:1,eq:id?{weapon:id}:{},enh:{weapon:enh},sk:{},st:{},extra:{},
    bag:Array.from({length:filled},()=>({id:'ore',n:1}))}};
  sim.addPlayer(p);
  p.bagDirty=p.skDirty=p.dirty=false;
  p.personal=[];
  return {sim,p};
}

test('bag full: reject class change without moving weapon, changing class, stats, or enhancement',()=>{
  const {sim,p}=fixture({filled:CFG.bag.slots});
  const before=structuredClone(p.c);
  const stats=[p.hp,p.mp,p.atk,p.def,p.weaponRev];
  assert.equal(sim.setClass(p,'นักธนู',false),'bag-full');
  assert.deepEqual(p.c,before);
  assert.deepEqual([p.hp,p.mp,p.atk,p.def,p.weaponRev],stats);
  assert.deepEqual([p.personal,p.dirty,p.bagDirty,p.skDirty],[[],false,false,false]);
});
test('one place available: previous +12 weapon stored, new class receives existing starter weapon',()=>{
  const {sim,p}=fixture({filled:CFG.bag.slots-1});
  assert.equal(sim.setClass(p,'นักธนู',false),'ok');
  assert.equal(p.c.cls,'นักธนู');
  assert.equal(p.c.eq.weapon,'bow_wood');
  assert.equal(p.c.enh.weapon,0);
  assert.equal(p.c.bag.length,CFG.bag.slots);
  assert.deepEqual(p.c.bag.at(-1),{id:'L14_T5',n:1,enh:12});
});
test('first pick with no slot preserves clsset=0 and old equipped weapon',()=>{
  const {sim,p}=fixture({filled:CFG.bag.slots,first:true});
  assert.equal(sim.setClass(p,'นักธนู',true),'bag-full');
  assert.equal(p.c.clsset,0);
  assert.equal(p.c.cls,'ผู้พิทักษ์');
  assert.equal(p.c.eq.weapon,'L14_T5');
  p.c.bag.pop();
  assert.equal(sim.setClass(p,'นักธนู',true),'ok');
  assert.equal(p.c.clsset,1);
});
test('old shield weapon is not remapped to offhand; keeps enhancement when stored',()=>{
  const {sim,p}=fixture({id:'L13_T5',enh:9,filled:CFG.bag.slots-1});
  assert.equal(sim.setClass(p,'นักธนู',false),'ok');
  assert.deepEqual(p.c.bag.at(-1),{id:'L13_T5',n:1,enh:9});
  assert.equal(p.c.eq.offhand,null);
});
test('no weapon needs no bag capacity and old class eligibility rules are preserved',()=>{
  const {sim,p}=fixture({id:null,enh:0,filled:CFG.bag.slots});
  assert.equal(sim.setClass(p,'ผู้พิทักษ์',false),'same');
  assert.equal(sim.setClass(p,'นักธนู',false),'ok');
  assert.equal(p.c.eq.weapon,null);
  const f=fixture({safe:false,filled:CFG.bag.slots});
  assert.equal(f.sim.setClass(f.p,'นักธนู',false),'not-safe');
});
