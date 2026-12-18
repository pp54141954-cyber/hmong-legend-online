/* Browser smoke test against the exact local game files. No production accounts. */
'use strict';
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,webkit,devices}=require('playwright');

const dir=path.resolve(__dirname,'../game');
const pageHtml=fs.readFileSync(path.join(dir,'index.html'));
const maps=new Map(['village2','field','field2'].map(id=>[id,fs.readFileSync(path.join(dir,'maps',id+'.webp'))]));
const engine=process.env.MOBILE_BROWSER||'chromium';
assert(['chromium','webkit'].includes(engine));
let count=0;
const pass=s=>{count++;console.log('PASS '+s)};

async function run() {
  let mode='once', requests=0, nonce=[];
  const server=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://127.0.0.1');
    if(u.pathname==='/'){res.setHeader('content-type','text/html; charset=utf-8');return res.end(pageHtml)}
    const m=/^\/maps\/(village2|field|field2)\.webp$/.exec(u.pathname);
    if(!m){res.statusCode=404;return res.end()}
    if(m[1]==='village2'){
      requests++;nonce.push(u.searchParams.get('mapRetry'));
      if(mode==='hang'&&requests===1)return; // timeout, then next request can succeed
      if((mode==='once'&&requests===1)||mode==='down'){
        res.writeHead(503,{'cache-control':'no-store'});return res.end('temporary fixture failure');
      }
    }
    res.writeHead(200,{'content-type':'image/webp','cache-control':'no-store'});
    res.end(maps.get(m[1]));
  });
  let browser;
  try{
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const url='http://127.0.0.1:'+server.address().port+'/';
    browser=await ({chromium,webkit})[engine].launch();
    const errors=[];
    const open=async ()=>{
      const pg=await browser.newPage(devices[engine==='webkit'?'iPhone 13':'Pixel 7']);
      pg.on('pageerror',e=>errors.push(e.message));
      await pg.goto(url,{waitUntil:'domcontentloaded'});
      await pg.waitForFunction(()=>window.HL&&HL.Z?.id==='village2');
      return pg;
    };
    const width=(pg,timeout=15000)=>pg.waitForFunction(()=>HL.mapImg('village2')?.naturalWidth===1536,null,{timeout});
    let p=await open();
    await width(p);
    assert.equal(requests,2);
    assert.equal(nonce[0],null);
    assert(nonce[1]);
    pass('One failed image request recovers without a reload.');
    await p.close();

    mode='hang';requests=0;nonce=[];p=await open();
    await width(p,33000);
    assert.equal(requests,2);
    pass('An image request that never finishes stops waiting and recovers.');
    await p.close();

    mode='down';requests=0;nonce=[];p=await open();
    await p.locator('#mmap').tap();
    const retry=p.getByRole('button',{name:'โหลดภาพแผนที่ใหม่'});
    await retry.waitFor({timeout:12000});
    await p.waitForTimeout(1700);
    assert.equal(requests,3);
    assert.match(await p.locator('#fmap .fmload').innerText(),/แผนที่สำรอง/);
    pass('Persistent errors stop at three attempts; fallback and reload message are shown.');
    mode='up';await retry.tap();await width(p);
    await p.locator('#fmap .fmload').waitFor({state:'hidden'});
    assert.equal(requests,4);
    pass('Reload button restores the original map without leaving the zone or page.');

    const points=await p.evaluate(()=>{
      HL.setMons([]);
      const {T,COLS,ROWS}=HL;
      const outside=(x,y)=>!(HL.Z.D.exits||[]).some(e=>x>=e.x-1&&x<=e.x+e.w&&y>=e.y-1&&y<=e.y+e.h);
      const cell=(x,y)=>x>=0&&y>=0&&x<COLS&&y<ROWS&&!HL.boxBlocked((x+.5)*T,(y+.5)*T);
      let failed=null,valid=null;
      for(let y=0;y<ROWS&&!failed;y++)for(let x=0;x<COLS&&!failed;x++){
        if(!outside(x,y))continue;
        let walkable=false;
        for(let gy=y-3;gy<=y+3&&!walkable;gy++)for(let gx=x-3;gx<=x+3&&!walkable;gx++) walkable=cell(gx,gy);
        if(!walkable)failed=[(x+.5)*T,(y+.5)*T];
      }
      for(let y=4;y<ROWS-4&&!valid;y++)for(let x=4;x<COLS-4&&!valid;x++){
        const px=(x+.5)*T,py=(y+.5)*T;
        if(outside(x,y)&&cell(x,y)&&Math.hypot(px-HL.player.x,py-HL.player.y)>390&&HL.walkTo(px,py)==='ok')valid=[px,py];
      }
      return {failed,valid,w:COLS*T,h:ROWS*T};
    });
    assert(points.failed&&points.valid);
    assert(await p.evaluate(()=>!!HL.WALK));
    const tapAt=async ([x,y])=>{
      const r=await p.locator('#fmap canvas').boundingBox();
      await p.touchscreen.tap(r.x+x*r.width/points.w,r.y+y*r.height/points.h);
    };
    await tapAt(points.failed);
    assert.equal(await p.evaluate(()=>HL.WALK),null);
    await p.locator('#fmap .fmt').filter({hasText:'เลือกจุดใหม่'}).waitFor();
    pass('Unreachable tap stops the old route and the map shows guidance.');
    await tapAt(points.valid);
    await p.locator('#fmap').waitFor({state:'hidden'});
    assert(await p.evaluate(()=>!!HL.WALK));
    pass('A reachable tap replaces the failed choice and starts a fresh route.');
    await p.close();
    assert.deepEqual(errors,[]);
    pass('No JavaScript errors.');
    console.log(engine+': '+count+'/'+count+' checks passed.');
  }finally{
    if(browser)await browser.close();
    server.closeAllConnections();
    await new Promise(r=>server.close(r));
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
