'use strict';
const test=require('node:test'), a=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const {CFG,ZONES,T}=require('../shared/world.js'), {createSim}=require('../server/sim.js');
const HAND='off_swordsman_dagger',OLD='sword_hmong',S1='L01_T5',S2='L02_T5',S3='L03_T5';
const e=(id,enh=0)=>({id,n:1,...(enh?{enh}:{})});
function fixture({main=S1,side=null,cls='นักดาบ',bag=[e(HAND)],full=false}={}){
 let pos;
 for(let y=0;y<150&&!pos;y++)for(let x=0;x<150;x++)if(ZONES.village.safe(x,y)){pos={x:(x+.5)*T,y:(y+.5)*T};break}
 a.ok(pos);const sim=createSim();
 const p={id:'test',c:{...pos,zone:'village',cls,clsset:1,starter:1,lv:60,job:30,eq:{weapon:main,offhand:side},enh:{weapon:12,offhand:side?9:0},bag:bag.slice(),sk:{}}};
 if(full)while(p.c.bag.length<CFG.bag.slots)p.c.bag.push(e('ore'));
 sim.addPlayer(p);return {p,sim};
}
function cmd({sim,p},i,snap){const s=p.c.bag[i];return sim.inv(p,'equip',i,1,[s.id,s.enh||0,s.n],snap)}
test('all 21 swords of the approved lines pair, while legacy, bows, dual daggers and other classes do not',()=>{
 for(const line of ['L01','L02','L03'])for(let t=1;t<=7;t++)a.equal(CFG.canPairTrialOffhand('นักดาบ',line+'_T'+t,HAND),true);
 for(const id of [null,OLD,'L04_T5','L07_T5','L14_T5','daggers_hmong','bow_hmong']){
  const f=fixture({main:id});a.equal(cmd(f,0),'offhand-pair');a.equal(f.p.c.eq.offhand,null);
 }
 for(const cls of ['นักฆ่า','ผู้พิทักษ์']){
  const f=fixture({cls});a.equal(cmd(f,0),'wrong-class');a.equal(f.p.c.eq.offhand,null);
 }
 a.equal(CFG.items.L07_T5.slot,'weapon');a.equal(CFG.items.daggers_hmong.slot,'weapon');
});
test('offhand does not add ATK, DEF, movement or sword bonuses for any of the three lines',()=>{
 for(const main of [S1,S2,S3]){
  const f=fixture({main});const p=f.p;
  const stats=()=>[p.atk,p.def,p.maxHp,p.maxMp,p.bon.spd,p.bon.crit,p.bon.critDmg];
  const before=stats();a.equal(cmd(f,0),'ok');a.equal(p.c.eq.weapon,main);a.equal(p.c.eq.offhand,HAND);a.equal(p.c.enh.weapon,12);a.deepEqual(stats(),before);
 }
 a.equal(CFG.swordPerk(HAND),null);
});
test('approved weapon swaps keep offhand even when bag is full; unsafe return leaves both items',()=>{
 const f=fixture({side:HAND,bag:[e(S2,7),e(OLD,5)],full:true});
 a.equal(cmd(f,0),'ok');a.equal(f.p.c.eq.offhand,HAND);
 const prior=structuredClone(f.p.c);
 a.equal(cmd(f,1,[S2,7,HAND,9]),'bag-full');a.deepEqual(f.p.c,prior);
 f.p.c.bag.pop();
 a.equal(cmd(f,1),'offhand-confirm');
 a.equal(cmd(f,1,[S2,7,HAND,4]),'offhand-changed');
 a.equal(cmd(f,1,[S2,7,HAND,9]),'ok');
 a.equal(f.p.c.eq.weapon,OLD);a.equal(f.p.c.eq.offhand,null);
 a.deepEqual(f.p.c.bag[1],e(S2,7));a.deepEqual(f.p.c.bag.at(-1),e(HAND,9));
});
test('separate icon renders a single pixel shape and tooltip points to the three supported swords',()=>{
 const html=fs.readFileSync(require.resolve('../game/index.html'),'utf8');
 for(const x of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(x[1]);
 const body=html.match(/off_swordsman_dagger:r=>\{([\s\S]*?)\n  \},/)?.[1];a.ok(body);
 let px=[];vm.runInNewContext('r=>{'+body+'}')((col,x,y,w,h)=>px.push({col,x,y,w,h}));
 a.ok(px.some(x=>x.col==='#eb5666'));a.ok(px.every(v=>v.x>=0&&v.y>=0&&v.x+v.w<=16&&v.y+v.h<=16));
 a.equal(CFG.items[HAND].ico,undefined);a.match(CFG.items[HAND].handHint,/ดาบภูเขา.*ดาบวิญญาณ.*ดาบยันต์/);
 a.ok(html.includes("it.handHint||'',weaponPerkText(id)"));
});
