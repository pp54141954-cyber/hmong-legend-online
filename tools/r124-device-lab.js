#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

function isPrivateIPv4(host) {
  if (!net.isIPv4(host)) return false;
  const [a, b] = host.split('.').map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function config(argv) {
  let host = '127.0.0.1', port = 8785;
  const seen = new Set();
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i], value = argv[i + 1];
    if (seen.has(key) || !value) throw new Error('Usage: node tools/r124-device-lab.js [--lan PRIVATE_IPV4] [--port PORT]');
    seen.add(key);
    if (key === '--lan') {
      if (!isPrivateIPv4(value)) throw new Error('Use the private Wi-Fi IPv4 address assigned to this computer.');
      host = value;
    } else if (key === '--port') {
      if (!/^\d+$/.test(value) || +value < 1024 || +value > 65535) throw new Error('Port must be 1024–65535.');
      port = +value;
    } else throw new Error('Unknown option: ' + key);
  }
  return {host, port};
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 1 && argv[0] === '--help') {
    console.log('Usage: node tools/r124-device-lab.js [--lan PRIVATE_IPV4] [--port PORT]');
    try {
      for (const [name, entries] of Object.entries(os.networkInterfaces())) {
        for (const ip of entries || []) if (!ip.internal && isPrivateIPv4(ip.address)) console.log(name + ': ' + ip.address);
      }
    } catch {
      console.log('Network interfaces unavailable. Find this computer’s IPv4 in its Wi-Fi settings.');
    }
    return;
  }
  const {host, port} = config(argv);
  const origin = 'http://' + host + ':' + port;
  const { createServer } = require('../server/server');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hmong-r124-device-lab-'));
  let app, closing;
  const close = () => closing ||= (async () => {
    try { if (app) await app.close(); }
    finally { fs.rmSync(dir, {recursive:true, force:true}); }
  })();
  try {
    app = createServer({
      dbFile: path.join(dir, 'lab.sqlite'),
      gameFile: path.resolve(__dirname, '../game/index.html'),
      admins: [], allowDebug: true, quiet: true, trustProxy: false,
      authPerMin: 20, wsPerIp: 8, allowedOrigin: origin,
    });
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(port, host, () => {
        app.server.removeListener('error', reject);
        resolve();
      });
    });
    const stop = () => close().catch(err => { console.error(err.message); process.exitCode = 1; });
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    console.log('Hmong Legend R124 LAB · NOT PRODUCTION');
    console.log('LAB_URL=' + origin + '/?splash=1');
    console.log('Use disposable accounts only; test data is deleted when stopped.');
    if (host === '127.0.0.1') console.log('For phones on trusted Wi-Fi, rerun with --lan and this computer’s private IPv4.');
  } catch (err) {
    await close();
    throw err;
  }
}

main().catch(err => { console.error('Cannot start R124 lab: ' + err.message); process.exitCode = 1; });
