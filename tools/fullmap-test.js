// ทดสอบแผนที่เต็มจอ + แตะเพื่อเดินไป (V2-R98)
// ส่วนที่ 1 ออฟไลน์ (Pixel 7): แตะมินิแมพเปิดแผนที่ · แตะจุดไกลข้ามสิ่งกีดขวาง → เดินถึง ไม่เข้าช่องชน · แตะหิน → ไปจุดใกล้สุด
//   แตะทางออก → ย้ายโซน · กดปุ่มเดินระหว่างทาง → ยกเลิก · ปุ่มปิด
// ส่วนที่ 2 ออนไลน์: เดินไปจุดที่เลือก เซิร์ฟเวอร์รับตำแหน่งตาม (ไม่ถูกดึงกลับ)
// รัน: node tools/fullmap-test.js
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
const { createServer } = require('../server/server.js');
const GAME = path.resolve(__dirname, '..', 'game');
const TY = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const results = []; const rec = (n, p, d) => { results.push(!!p); console.log((p ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(GAME, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); if (!f.startsWith(GAME) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TY[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await chromium.launch(); const errs = [];
  const p = await (await b.newContext({ ...devices['Pixel 7'] })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForFunction(() => window.HL && HL.player); await p.waitForTimeout(1200);
  // ทุ่งมอนสเตอร์: มอนสเตอร์ไม่ไล่ (ทดสอบการเดินอย่างเดียว)
  const calm = () => p.evaluate(() => { for (const m of HL.mons) { m.c = Object.assign({}, m.c, { aggro: 0 }); m.state = 'idle'; } HL.PS.hp = HL.PS.maxHp; });
  await p.evaluate(() => HL.enterZone('field', 2.5 * 32, 15.5 * 32)); await sleep(600); await calm();
  await p.tap('#mmap'); await sleep(300);
  const open = await p.evaluate(() => { const f = document.getElementById('fmap'), c = f.querySelector('canvas').getBoundingClientRect(); return { open: !f.hidden, w: Math.round(c.width), h: Math.round(c.height), inView: c.right <= innerWidth && c.bottom <= innerHeight }; });
  rec('แตะมินิแมพ → เปิดแผนที่เต็มจอ อยู่ในจอ สัดส่วน 3:2 ไม่ยืด', open.open && open.w > 300 && open.inView && Math.abs(open.w / open.h - 1.5) < .03, JSON.stringify(open));
  const tapMap = async (wx, wy) => { const r = await p.evaluate(() => { const c = document.querySelector('#fmap canvas').getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; }); await p.tap('#fmap canvas', { position: { x: wx / 1536 * r.w, y: wy / 1024 * r.h } }); };
  // จุดไกลฝั่งขวาล่าง (ต้องอ้อมกลุ่มต้นไม้/หินกลางแผนที่)
  await tapMap(1290, 860); await sleep(200);
  const st = await p.evaluate(() => ({ closed: document.getElementById('fmap').hidden, walk: !!HL.WALK, n: HL.WALK && HL.WALK.path.length }));
  rec('แตะจุดบนแผนที่ → ปิดแผนที่และเริ่มเดิน', st.closed && st.walk, JSON.stringify(st));
  const trip = await p.evaluate(async () => { const t0 = performance.now(); let bad = 0, min = 1e9;
    while (HL.WALK && performance.now() - t0 < 30000) { await new Promise(r => setTimeout(r, 100)); if (HL.boxBlocked(HL.player.x, HL.player.y)) bad++; }
    return { done: !HL.WALK, sec: +((performance.now() - t0) / 1000).toFixed(1), x: Math.round(HL.player.x), y: Math.round(HL.player.y), bad }; });
  rec('เดินถึงจุดที่เลือก (คลาด ≤ 24 px) ไม่เข้าช่องชนเลย', trip.done && Math.hypot(trip.x - 1290, trip.y - 860) <= 24 && trip.bad === 0, JSON.stringify(trip));
  // แตะกลางกลุ่มหินใหญ่ → ไปช่องเดินได้ที่ใกล้สุด
  await p.evaluate(() => HL.fullMapOpen()); await tapMap(1220, 620); await sleep(200);
  const rock = await p.evaluate(() => { const w = HL.WALK; if (!w) return null; const g = w.path[w.path.length - 1]; return { gx: Math.round(g[0]), gy: Math.round(g[1]), blocked: HL.boxBlocked(g[0], g[1]) }; });
  rec('แตะบนกลุ่มหิน → เดินไปช่องที่ใกล้ที่สุดซึ่งเดินได้', rock && !rock.blocked && Math.hypot(rock.gx - 1220, rock.gy - 620) < 140, JSON.stringify(rock));
  // ยกเลิกด้วยปุ่มเดิน
  await p.keyboard.down('ArrowUp'); await sleep(150); await p.keyboard.up('ArrowUp');
  rec('กดปุ่มเดินระหว่างทาง → ยกเลิกการเดินไปเอง', await p.evaluate(() => !HL.WALK));
  // ปิดด้วยปุ่ม ×
  await p.evaluate(() => HL.fullMapOpen()); await p.tap('#fmap .x'); rec('ปุ่ม × ปิดแผนที่', await p.evaluate(() => document.getElementById('fmap').hidden));
  // แตะทางออก → ย้ายไปทุ่งน้ำตก
  await p.evaluate(() => HL.fullMapOpen()); await tapMap(10, 16 * 32); await calm();
  const ex = await p.evaluate(async () => { const t0 = performance.now(); while (HL.Z.id === 'field' && performance.now() - t0 < 30000) await new Promise(r => setTimeout(r, 100)); return HL.Z.id; });
  rec('แตะทางออก → เดินไปและย้ายไปทุ่งน้ำตก', ex === 'field2', ex);
  await p.screenshot({ path: path.join(__dirname, '..', 'docs/evidence/fullmap_r98_arrive.png') });
  await p.evaluate(() => HL.fullMapOpen()); await sleep(300); await p.screenshot({ path: path.join(__dirname, '..', 'docs/evidence/fullmap_r98_open.png') }); await p.evaluate(() => HL.fullMapClose());
  srv.close();
  // ---- ออนไลน์ ----
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-fmap-')); const gs = createServer({ dbFile: path.join(dir, 'f.db'), quiet: true }); const port = await gs.listen(0);
  const q = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); q.on('pageerror', e => errs.push('online: ' + e.message));
  await q.goto('http://127.0.0.1:' + port + '/'); await q.waitForSelector('#net:not([hidden])', { timeout: 10000 });
  await q.fill('#netn', 'Map_A'); await q.fill('#netp', 'secret123'); await q.click('#netreg');
  await q.waitForSelector('#cstart #nmin', { timeout: 15000 }); await q.fill('#cstart #nmin', 'MapA'); await q.click('#cstart #nmgo');
  await q.waitForSelector('#cstart button[aria-label="อาชีพ นักดาบ"]', { timeout: 8000 }); await q.click('#cstart button[aria-label="อาชีพ นักดาบ"]'); await q.click('#cstart [data-g="m"]'); await q.click('#csgo');
  await q.waitForSelector('#atgo', { timeout: 8000 }); await q.click('#atgo');
  await q.waitForFunction(() => HLNET.state === 'online' && HL.Z && HL.Z.id === 'village2', null, { timeout: 20000 }); await sleep(800);
  const fix0 = await q.evaluate(() => HLNET.stats.fixes);
  const on = await q.evaluate(async () => { const r = HL.walkTo(13.4 * 32, 19.6 * 32); const t0 = performance.now(); while (HL.WALK && performance.now() - t0 < 30000) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 800)); return { r, x: HL.player.x, y: HL.player.y }; });
  const me = [...gs.online.values()].find(x => x.c.name === 'Map_A');
  const fix1 = await q.evaluate(() => HLNET.stats.fixes);
  rec('ออนไลน์: เดินไปช่างตีเหล็กด้วยแผนที่ เซิร์ฟเวอร์รับตำแหน่ง (ไม่ถูกดึงกลับ)', on.r === 'ok' && Math.hypot(me.c.x - on.x, me.c.y - on.y) <= 4 && Math.hypot(on.x - 13.4 * 32, on.y - 19.6 * 32) < 40 && fix1 === fix0, JSON.stringify({ client: [Math.round(on.x), Math.round(on.y)], server: [Math.round(me.c.x), Math.round(me.c.y)], fixes: fix1 - fix0 }));
  rec('ไม่มี JavaScript error', errs.length === 0, errs.slice(0, 3).join(' | ') || 'ไม่มี');
  await b.close(); await gs.close();
  const pass = results.filter(Boolean).length; console.log('\nสรุป: ' + pass + '/' + results.length + ' ผ่าน'); process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
