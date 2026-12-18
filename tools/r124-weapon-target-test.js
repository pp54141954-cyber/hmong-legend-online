'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createSim}=require('../server/sim');
const W=require('../shared/world');
const s=W.CFG.npcs.find(n=>n.role==='smith');
const item=(id,n=1,enh=0)=>({id,n,enh});
const mk=(bag,eq={},enh={})=>({personal:[],c:{zone:s.zone,x:s.tx*W.T,y:s.ty*W.T,
  bag,eq,enh,gold:100000,lv:30,cls:'นักดาบ',st:{},sk:{}}});
const success=()=>createSim({rand:()=>0});
const go=(sim,p,options,t=100)=>sim.enhance(p,{rid:'fixture',...options},t);
test('last stone before selected weapon does not upgrade following weapon',()=>{
  const chosen=item('sword_iron'), other=item('sword_wood',1,2);
  const p=mk([item('enh_stone'),chosen,other]);
  const r=go(success(),p,{src:'bag',i:1,expect:['sword_iron',0]});
  assert.equal(r.ok,true);assert.equal(chosen.enh,1);assert.equal(other.enh,2);
  assert.equal(r.item,'sword_iron');assert.equal(p.c.gold,98000);assert.deepEqual(p.c.bag,[chosen,other]);
});
test('last stone before the only weapon does not throw after charging',()=>{
  const chosen=item('sword_iron'),p=mk([item('enh_stone'),chosen]);
  const r=go(success(),p,{src:'bag',i:1});
  assert.equal(r.ok,true);assert.deepEqual(p.c.bag,[item('sword_iron',1,1)]);assert.equal(p.c.gold,98000);
});
test('stone after weapon still works and duplicate request does not charge twice',()=>{
  const p=mk([item('sword_iron'),item('enh_stone',2)]), engine=success();
  const req={src:'bag',i:0,expect:['sword_iron',0]};
  assert.equal(go(engine,p,req).ok,true);
  assert.equal(go(engine,p,req,103),'dup');
  assert.deepEqual(p.c.bag,[item('sword_iron',1,1),item('enh_stone',1)]);assert.equal(p.c.gold,98000);
});
test('stale weapon in bag or equipped, including changed level, is refused before charging',()=>{
  for(const q of [
    {p:mk([item('sword_wood'),item('enh_stone')]),src:'bag'},
    {p:mk([item('sword_iron',1,2),item('enh_stone')]),src:'bag'},
    {p:mk([item('enh_stone')],{weapon:'sword_wood'}),src:'eq'},
    {p:mk([item('enh_stone')],{weapon:'sword_iron'},{weapon:2}),src:'eq'},
    {p:mk([item('enh_stone')]),src:'bag',i:2},
  ]){
    const before=JSON.stringify(q.p.c);
    assert.equal(go(success(),q.p,{src:q.src,i:q.i??0,expect:['sword_iron',0]}),'weapon-changed');
    assert.equal(JSON.stringify(q.p.c),before);assert.equal(q.p.personal.length,0);
  }
});
test('failure keeps the same weapon and level and uses one stone',()=>{
  const chosen=item('sword_iron',1,10),p=mk([item('enh_stone'),chosen]);
  const r=go(createSim({rand:()=>.99}),p,{src:'bag',i:1,expect:['sword_iron',10]});
  assert.equal(r.ok,false);assert.equal(r.to,10);assert.deepEqual(p.c.bag,[item('sword_iron',1,10)]);
  assert.equal(p.c.gold,60000);assert.equal(r.stone,1);
});
test('equipping, swapping and unequipping preserve the enhancement on each weapon',()=>{
  const p=mk([item('sword_iron',1,9)],{weapon:'sword_wood'},{weapon:5});
  const sim=success();
  assert.equal(sim.inv(p,'equip',0,100,['sword_iron',9,1]),'ok');
  assert.equal(p.c.enh.weapon,9);assert.deepEqual(p.c.bag,[item('sword_wood',1,5)]);
  assert.equal(sim.inv(p,'unequip','weapon',102,['sword_iron',9,1]),'ok');
  assert.equal(p.c.enh.weapon,0);assert.deepEqual(p.c.bag,[item('sword_wood',1,5),item('sword_iron',1,9)]);
});
