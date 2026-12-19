'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {createSim}=require('../server/sim.js');
const {CFG,ZONES,T}=require('../shared/world.js');
const {open}=require('../server/db.js');

const side='off_guardian_mountain', main='L14_T5', other='L14_T6', legacy='L13_T5';
const E=(id,enh=0)=>({id,n:1,...(enh?{enh}:{})});
const seen=p=>[p.c.eq.weapon,p.c.enh.weapon||0,p.c.eq.offhand,p.c.enh.offhand||0];
const cmd=(sim,p,op,i,snap)=>{const s=op==='equip'?p.c.bag[i]:E(p.c.eq[i],p.c.enh[i]);return sim.inv(p,op,i,10,[s.id,s.enh||0,s.n],snap)};
function fixture({cls='ผู้พิทักษ์',weapon=main,offhand=null,extras=[E(side)],full=false}={}){
  const sim=createSim(); let pos;
  for(let y=0;y<150&&!pos;y++)for(let x=0;x<150;x++)if(ZONES.village.safe(x,y)){pos={x:(x+.5)*T,y:(y+.5)*T};break}
  assert.ok(pos);
  const p={id:'p',c:{...pos,zone:'village',cls,clsset:1,starter:1,lv:60,job:30,eq:{weapon,offhand},enh:{weapon:12,offhand:offhand?9:0},sk:{},bag:extras.slice()}};
  if(full)while(p.c.bag.length<CFG.bag.slots)p.c.bag.push(E('ore'));
  sim.addPlayer(p);
  return {sim,p,pos};
}
test('trial shield pairs with Guardian L14 only; legacy shields unchanged and no bonus added',()=>{
 const {sim,p}=fixture();
 const before=[p.atk,p.def,p.maxHp,p.maxMp];
 assert.equal(cmd(sim,p,'equip',0),'ok');
 assert.equal(p.c.eq.weapon,main);assert.equal(p.c.eq.offhand,side);assert.equal(p.c.enh.weapon,12);
 assert.deepEqual([p.atk,p.def,p.maxHp,p.maxMp],before);
 assert.equal(CFG.items[legacy].slot,'weapon');assert.equal(CFG.items.shield_hmong.slot,'weapon');
 assert.equal(CFG.canPairTrialOffhand('ผู้พิทักษ์',other,side),true);
 for(const w of [legacy,'shield_hmong','L04_T5','L07_T5',null]){
  const f=fixture({weapon:w});assert.equal(cmd(f.sim,f.p,'equip',0),'offhand-pair');assert.equal(f.p.c.eq.offhand,null);
 }
 const f=fixture({cls:'นักธนู',weapon:'L04_T5'});assert.equal(cmd(f.sim,f.p,'equip',0),'wrong-class');
});
test('compatible sword swap keeps offhand and its original enhancement, even in a full bag',()=>{
 const {sim,p}=fixture({offhand:side,extras:[E(other,7)],full:true});
 assert.equal(cmd(sim,p,'equip',0),'ok');
 assert.deepEqual(seen(p),[other,7,side,9]);
 assert.deepEqual(p.c.bag[0],E(main,12));
 assert.equal(p.c.bag.length,CFG.bag.slots);
});
test('incompatible switch is a single transaction; missing/stale confirmation leaves everything unchanged',()=>{
 const {sim,p}=fixture({offhand:side,extras:[E(legacy,5)]});const old=structuredClone(p.c);
 assert.equal(cmd(sim,p,'equip',0),'offhand-confirm');assert.deepEqual(p.c,old);
 assert.equal(cmd(sim,p,'equip',0,[main,12,side,8]),'offhand-changed');assert.deepEqual(p.c,old);
 assert.equal(cmd(sim,p,'equip',0,seen(p)),'ok');assert.deepEqual(seen(p),[legacy,5,null,0]);
 assert.deepEqual(p.c.bag,[E(main,12),E(side,9)]);
 assert.equal(sim.inv(p,'equip',0,10,[legacy,5,1],seen(p)),'bag-changed');
});
test('full bag refuses a switch or removing main; one free slot is not enough when removing both',()=>{
 const {sim,p}=fixture({offhand:side,extras:[E(legacy,5)],full:true});
 const old=structuredClone(p.c);assert.equal(cmd(sim,p,'equip',0,seen(p)),'bag-full');
 assert.equal(cmd(sim,p,'unequip','weapon',seen(p)),'bag-full');assert.deepEqual(p.c,old);
 p.c.bag.pop();assert.equal(cmd(sim,p,'unequip','weapon',seen(p)),'bag-full');
 assert.equal(cmd(sim,p,'equip',0,seen(p)),'ok');assert.deepEqual(p.c.bag.at(-1),E(side,9));assert.equal(p.c.bag.length,CFG.bag.slots);
 const f=fixture({offhand:side,extras:[]});assert.equal(cmd(f.sim,f.p,'unequip','weapon',seen(f.p)),'ok');
 assert.deepEqual(f.p.c.bag,[E(main,12),E(side,9)]);
});
test('class switch requires manually unequipping the trial shield first',()=>{
 const {sim,p}=fixture({offhand:side,extras:[]});const old=structuredClone(p.c);
 assert.equal(sim.setClass(p,'นักธนู',false),'offhand-remove-first');assert.deepEqual(p.c,old);
 assert.equal(cmd(sim,p,'unequip','offhand'),'ok');assert.equal(sim.setClass(p,'นักธนู',false),'ok');
 assert.deepEqual(p.c.bag,[E(side,9),E(main,12)]);
});
test('SQLite roundtrip keeps both slots and both enhancement values',()=>{
 const {p,pos}=fixture({offhand:side,extras:[E(other,7)]});const db=open(':memory:');
 try{const {id}=db.register('shieldfixture','local-fixture-only',{zone:'village',...pos});
 db.save({...db.character(id),...p.c});
 const row=db.character(id);assert.equal(row.eq.weapon,main);assert.equal(row.eq.offhand,side);
 assert.equal(row.enh.weapon,12);assert.equal(row.enh.offhand,9);assert.deepEqual(row.bag,[E(other,7)]);}
 finally{db.close()}
});
test('both inventory modes send the same confirmation wrapper; cancellation sends nothing',()=>{
 const page=fs.readFileSync(require.resolve('../game/index.html'),'utf8');const scripts=[...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
 for(const s of scripts)new vm.Script(s[1]);
 const fn=page.slice(page.indexOf('function requestInv('),page.indexOf('function bag2Item('));
 const sent=[];let confirmCount=0,agree=false;
 const ctx={HL:{CFG,curCls:()=> 'ผู้พิทักษ์'},NET:{eq:{weapon:main,offhand:side},enh:{weapon:12,offhand:9},bag:[E(legacy),E(other)]},window:{confirm:()=>{confirmCount++;return agree}},send:(m)=>sent.push(JSON.parse(JSON.stringify(m)))};
 const call=vm.runInNewContext(fn+';requestInv',ctx);
 call('equip',0,[legacy,0,1]);assert.equal(confirmCount,1);assert.equal(sent.length,0);
 agree=true;call('equip',0,[legacy,0,1]);assert.deepEqual(sent[0].offExpect,[main,12,side,9]);
 call('equip',1,[other,0,1]);assert.equal(confirmCount,2);assert.equal(sent[1].offExpect,undefined);
 call('unequip','weapon',[main,12,1]);assert.deepEqual(sent[2].offExpect,[main,12,side,9]);
 assert.ok(page.includes('requestInv(op,sel.eq??sel.bag,sel.item)'));
 assert.ok(page.includes("requestInv('equip',i,[s.id,s.enh||0,s.n])"));
});
