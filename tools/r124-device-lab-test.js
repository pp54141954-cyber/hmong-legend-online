/* Smoke test of the exact R124 LAN launcher, exercised over loopback only. */
'use strict';
const { strict: assert } = require('node:assert');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const net = require('node:net');
const { WebSocket } = require('../server/node_modules/ws');
const launcher = path.join(__dirname, 'r124-device-lab.js');
const userA = {name:'R124TestA', pass:'local-only-a'};
const userB = {name:'R124TestB', pass:'local-only-b'};

async function sparePort() {
  const s = net.createServer();
  await new Promise(resolve => s.listen(0, '127.0.0.1', resolve));
  const {port} = s.address();
  await new Promise(resolve => s.close(resolve));
  return port;
}

function until(socket, predicate) {
  return new Promise((resolve, reject) => {
    const tidy = () => { clearTimeout(timer); socket.off('message', receive); socket.off('error', fail); socket.off('close', stopped); };
    const timer = setTimeout(() => fail(new Error('Timed out waiting for game state')), 5000);
    const fail = err => { tidy(); reject(err); };
    const stopped = () => fail(new Error('Game connection closed early'));
    const receive = raw => {
      const m = JSON.parse(raw.toString());
      if (predicate(m)) { tidy(); resolve(m); }
    };
    socket.on('message', receive); socket.on('error', fail); socket.on('close', stopped);
  });
}

async function launch(port) {
  const child = spawn(process.execPath, [launcher, '--port', String(port)], {
    env:{...process.env, DB_FILE: path.join(__dirname, 'must-not-open-test.db'), GAME_FILE:'must-not-read.html',
      ADMIN_USERS:userA.name, PORT:'1', ALLOW_DEBUG:'0', ALLOWED_ORIGIN:'http://wrong.invalid'},
    stdio:['ignore','pipe','pipe'],
  });
  const ended = once(child, 'exit');
  const ready = new Promise((resolve, reject) => {
    let out = '', errors = '';
    child.stderr.on('data', chunk=>{errors += chunk;});
    const timer = setTimeout(()=>{child.kill();reject(new Error('Lab startup timed out'));},10000);
    child.stdout.on('data', chunk=>{
      out += chunk;
      const match = out.match(/LAB_URL=(http:\/\/[^\s]+)\n/);
      if (match) {clearTimeout(timer);resolve(match[1]);}
    });
    ended.then(([code])=>{clearTimeout(timer);reject(new Error('Lab exited ('+code+'): '+errors));},reject);
  });
  const url = await ready;
  return {url, async close(){child.kill('SIGTERM'); const [code, sig] = await ended; assert.equal(sig,null); assert.equal(code,0);}};
}

async function main() {
  for (const host of ['0.0.0.0','8.8.8.8','127.0.0.1']){
    const bad = spawnSync(process.execPath,[launcher,'--lan',host],{encoding:'utf8',timeout:5000});
    assert.equal(bad.status,1);
    assert.match(bad.stderr,/private Wi-Fi IPv4/);
  }
  console.log('PASS Explicit LAN mode rejects wildcard, public and loopback addresses.');
  const port = await sparePort();
  let lab = await launch(port);
  const sockets = [];
  const api = (route, data) => fetch(new URL('/api/'+route, lab.url), {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(data),
  });
  try {
    assert.equal(lab.url,'http://127.0.0.1:'+port+'/?splash=1');
    const page = await fetch(lab.url);
    assert.equal(page.status,200);
    assert.match(await page.text(), /R85: the joystick starts wherever/);
    console.log('PASS Loopback serves the R124 test-branch HTML, not configured production HTML.');
    async function join(user) {
      const response = await api('register',user); assert.equal(response.status,200);
      const {token} = await response.json(); assert(token);
      const url = new URL('/ws',lab.url); url.protocol = 'ws:';
      const ws = new WebSocket(url,{origin:new URL(lab.url).origin});
      sockets.push(ws);
      await once(ws,'open');
      const welcome = until(ws,m=>m.t==='welcome');
      ws.send(JSON.stringify({t:'hello',token}));
      const m=await welcome; assert.equal(m.admin,false);return {ws,id:m.id,state:m.state};
    }
    const a=await join(userA),b=await join(userB);
    assert.notEqual(a.id,b.id); assert.equal(a.state.zone,b.state.zone);
    assert.equal((await (await fetch(new URL('/api/hello',lab.url))).json()).online,2);
    console.log('PASS Two separate non-admin test accounts join the same zone.');
    const debug=until(a.ws,m=>m.t==='dbg'||m.me?.job>=30);
    a.ws.send(JSON.stringify({t:'dbg'}));
    await debug;
    console.log('PASS Isolated lab enables Job 30 for manual skill testing.');
    await lab.close(); lab = await launch(port);
    assert.equal((await api('login',userA)).status,401);
    console.log('PASS After shutdown and restart, old lab credentials no longer exist.');
  } finally {
    for(const ws of sockets)ws.terminate();
    await lab.close();
  }
}

main().catch(err=>{console.error(err);process.exitCode=1});
