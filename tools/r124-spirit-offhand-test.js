'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {CFG,ZONES,T}=require('../shared/world.js'),{createSim}=require('../server/sim.js');
const SIDE='off_spirit_talisman',MAIN='L16_T5',B='L17_T5',C='L18_T5',OLD='staff_wood';
const e=(id,enh=0)=>({id,n:1,...(enh?{enh}:{})});
function fixture({main=MAIN,offhand=null,cls='ผู้สืบวิญญาณ',bag=[e(SIDE)],full=false}={}){
 const sim=createSim();let pos;
 for(let y=0;y<150&&!pos;y++)for(let x=0;x<150;x++)if(ZONES.village.safe(x,y)){pos={x:(x+.5)*T,y:(y+.5)*T};break}
 a.ok(pos);
 const p={id:'p',c:{...pos,zone:'village',cls,clsset:1,starter:1,lv:60,job:30,eq:{weapon:main,offhand},enh:{weapon:12,offhand:offhand?9:0},bag:bag.slice(),sk:{}}};
 if(full)while(p.c.bag.length<CFG.bag.slots)p.c.bag.push(e('ore'));
 sim.addPlayer(p);return {sim,p};
}
function equip({sim,p},i,snap){const s=p.c.bag[i];return sim.inv(p,'equip',i,1,[s.id,s.enh||0,s.n],snap)}
test('Spirit Heir alone can pair with the three approved ctha lines at all tiers',()=>{
 for (const l of ['L16','L17','L18']) for(let t=1;t<=7;t++)a.equal(CFG.canPairTrialOffhand('ผู้สืบวิญญาณ',l+'_T'+t,SIDE),true);
 for (const main of [null,OLD,'L10_T5','L19_T5','L07_T5','L01_T5','L04_T5']){
  const x=fixture({main});a.equal(equip(x,0),'offhand-pair');a.equal(x.p.c.eq.offhand,null);
 }
 for(const cls of ['ผู้รักษา','ผู้ใช้มนตรา','ผู้พิทักษ์','นักดาบ'])a.equal(equip(fixture({cls}),0),'wrong-class');
 a.equal(CFG.items[OLD].slot,'weapon');
});
test('talisman does not change current stats or inherited skill bonuses',()=>{
 for(const main of [MAIN,B,C]){
  const f=fixture({main});const p=f.p;
  const snapshot=()=>structuredClone([p.atk,p.def,p.maxHp,p.maxMp,p.bon,p.c.sk,p.c.enh.weapon]);
  const before=snapshot();a.equal(equip(f,0),'ok');a.deepEqual(snapshot(),before);a.equal(p.c.eq.offhand,SIDE);
 }
});
test('compatible swaps keep the talisman; bag-full and stale confirmation preserve both items',()=>{
 const f=fixture({offhand:SIDE,full:true,bag:[e(B,7),e(OLD,5)]});
 const {p}=f;
 a.equal(equip(f,0),'ok');a.equal(p.c.eq.offhand,SIDE);a.equal(p.c.enh.offhand,9);
 const snap=[B,7,SIDE,9],before=structuredClone(p.c);
 a.equal(equip(f,1,snap),'bag-full');a.deepEqual(p.c,before);
 p.c.bag.pop();
 a.equal(equip(f,1),'offhand-confirm');
 a.equal(equip(f,1,[B,7,SIDE,4]),'offhand-changed');
 a.equal(equip(f,1,snap),'ok');
 a.equal(p.c.eq.offhand,null);a.deepEqual(p.c.bag[1],e(B,7));a.deepEqual(p.c.bag.at(-1),e(SIDE,9));
});
test('standalone hand charm icon and tooltip do not replace the main staff icon',()=>{
 const x=fs.readFileSync(require.resolve('../game/index.html'),'utf8');
 for(const s of x.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(s[1]);
 const body=x.match(/off_spirit_talisman:r=>\{([\s\S]*?)\n  \},/)?.[1];a.ok(body);
 const pixels=[];vm.runInNewContext('r=>{'+body+'}')((c,x,y,w,h)=>pixels.push([c,x,y,w,h]));
 a.ok(pixels.some(p=>p[0]==='#7df0bf'));a.ok(pixels.every(([,x,y,w,h])=>x>=0&&y>=0&&x+w<=16&&y+h<=16));
 a.equal(CFG.items[SIDE].ico,undefined);a.match(CFG.items[SIDE].handHint,/คทาเรียกวิญญาณ.*คทายันต์.*คทาเดินทางจิต/);
 a.equal(CFG.items[MAIN].slot,'weapon');
});
