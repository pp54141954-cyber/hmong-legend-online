'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
for(const [name,sha] of Object.entries({'shared/world.js':'b24e595ae88507d3618d35fda2b3ad17b3399703','server/sim.js':'bab6a1dde94c9216b7d1fd8904fd6c489062166b'})){
 const buf=fs.readFileSync(require('node:path').join(__dirname,'..',name));
 assert.equal(crypto.createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex'),sha,name+' changed');
}
const {CFG,ZONES,SKILL_TABLE}=require('../shared/world'),{createSim}=require('../server/sim'),sim=createSim({rand:()=>.6});
const a=SKILL_TABLE.filter(x=>x[0]==='นักสู้'&&x[3]==='a'&&x[2]!=='ท่าพื้นฐาน').slice(2);
assert.equal(a.length,9);
const p={id:999,c:{name:'stage',zone:'village2',x:ZONES.village2.start[0],y:ZONES.village2.start[1],dir:'S',lv:30,job:30,sk:Object.fromEntries(a.map(x=>[x[2],1])),st:{},starter:1,eq:{weapon:'fists_iron'},bag:[],cls:'นักสู้',clsset:1,extra:{ev:{}}}};
sim.addPlayer(p);assert.equal(p.maxMp,147);
for(let i=3;i<=11;i++){
 const cost=CFG.mp.costOf('นักสู้',i),now=10000+i;p.mp=cost-1;p.cd[i]=0;p.castUntil=0;
 assert.equal(sim.act(p,i,now,null),'nomp');assert.equal(p.mp,cost-1);
 p.mp=cost;assert.equal(sim.act(p,i,now,null),'ok');assert.equal(p.mp,0);
 assert.equal(sim.act(p,i,now,null),'cooldown');
 console.log('PASS Fighter slot '+i+' MP server and cooldown');
}
console.log('RESULT 9/9 SERVER R124 PASS (no online E2E)');