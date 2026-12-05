// ทดสอบท่าหลบพุ่ง (V2-R83)
// ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ (ระยะ ชนกำแพง คูลดาวน์ สถานะ ช่วงอมตะ) ไม่ใช้เบราว์เซอร์
// ส่วนที่ 2: เกมออฟไลน์ในเบราว์เซอร์ (Pixel 7) — ปุ่ม Shift / K / ปุ่ม 💨 บนจอ ตัวนับคูลดาวน์ อมตะ ภาพเงาจาง
// ส่วนที่ 3: ออนไลน์ 2 เครื่อง — เซิร์ฟเวอร์ย้ายตำแหน่ง อีกเครื่องเห็นตรงกัน คำขอรัวถูกปฏิเสธ
// รัน: node tools/dash-test.js
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
const { chromium, devices } = require('playwright');
const { createSim } = require('../server/sim.js');
const { createServer } = require('../server/server.js');
const W = require('../shared/world.js');

const ROOT = path.resolve(__dirname, '..');
const results = [];
const rec = (name, pass, detail) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const D = W.CFG.dash;
const run = (sim, sec, t0) => { for (let k = 0; k < Math.round(sec / .05); k++) sim.step(.05, t0 + k * .05); return t0 + sec; };
const mk = (zone, x, y, dir) => ({ id: 1, personal: [], c: { zone, x, y, dir, lv: 1, exp: 0, job: 1, jexp: 0, starter: 1 } });

// ---- ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ ----
{
  rec('ค่าท่าหลบอยู่ใน CFG และเซิร์ฟเวอร์ได้ค่าเดียวกัน (shared/world.js)', D && D.dist === 90 && D.inv === .25 && D.cd === 3 && D.t === .18, JSON.stringify(D));
  const PX = 752, PY = 464;
  const sim = createSim({ rand: () => .5 });
  const p = mk('village', PX, PY, 'E'); sim.addPlayer(p);
  rec('พุ่งไปทางที่หัน ระยะ 80–100 px', sim.dash(p, 100, null) === 'ok' && p.c.x - PX >= 80 && p.c.x - PX <= 100 && p.c.y === PY, 'dx=' + (p.c.x - PX));
  rec('ได้ช่วงอมตะเท่าค่าใน CFG', p.invT === D.inv);
  const x1 = p.c.x;
  rec('กดซ้ำระหว่างคูลดาวน์ → cooldown และไม่ขยับ', sim.dash(p, 101, null) === 'cooldown' && p.c.x === x1);
  rec('ครบคูลดาวน์แล้วพุ่งได้อีก (เปลี่ยนทิศตามคำขอ)', sim.dash(p, 100 + D.cd, 'W') === 'ok' && p.c.dir === 'W' && x1 - p.c.x >= 80, 'x=' + p.c.x);
  p.castUntil = 200;
  rec('กำลังร่ายท่า → busy', sim.dash(p, 199, null) === 'busy');
  p.dead = true;
  rec('ตายอยู่ → dead', sim.dash(p, 300, null) === 'dead');

  // ชนกำแพง: หาจุดว่างที่มีสิ่งกีดขวางทางขวาภายใน 20–80 px
  const z = sim.zones.village; let spot = null;
  for (let y = 120; y < W.H - 40 && !spot; y += 8) for (let x = 40; x < W.W - 140 && !spot; x += 8) {
    if (z.boxBlocked(x, y)) continue;
    let k = 4; while (k <= 88 && !z.boxBlocked(x + k, y)) k += 4;
    if (k >= 20 && k <= 80) spot = [x, y, k];
  }
  if (!spot) rec('ชนกำแพง: หาจุดทดสอบได้', false);
  else {
    const q = mk('village', spot[0], spot[1], 'E'); q.id = 2; sim.addPlayer(q);
    sim.dash(q, 100, null);
    rec('พุ่งเข้าหากำแพงแล้วหยุดก่อนชน ไม่ทะลุ', q.c.x < spot[0] + spot[2] && !z.boxBlocked(q.c.x, q.c.y) && z.boxBlocked(q.c.x + 4, q.c.y), 'เริ่ม ' + spot[0] + ' ชนที่ +' + spot[2] + ' หยุดที่ ' + q.c.x);
  }

  // ช่วงอมตะ: มอนสเตอร์ที่ไล่อยู่ตีไม่เข้าระหว่างอมตะ แต่หลังหมดช่วงอมตะโดนตามปกติ
  let found = null;
  for (const [id, zz] of Object.entries(sim.zones)) { const m = zz.mons.find(m => m.state !== 'dead' && !m.c.boss && m.c.atk > 0 && !zz.inSafe(m.x, m.y)); if (m) { found = [id, zz, m]; break; } }
  if (!found) rec('อมตะ: หามอนสเตอร์ทดสอบได้', false);
  else {
    const [id, zz, m] = found;
    const sim2 = createSim({ rand: () => .5 }); const z2 = sim2.zones[id], m2 = z2.mons.find(x => x.id === m.id) || z2.mons[zz.mons.indexOf(m)];
    const r = mk(id, m2.x - 10, m2.y, 'W'); r.id = 3; sim2.addPlayer(r);
    let t = 500; sim2.dash(r, t, 'W');
    Object.assign(r.c, { x: m2.x - 10, y: m2.y }); // จำลองมอนสเตอร์ตามทัน
    Object.assign(m2, { state: 'chase', target: r, atkT: 0 }); r.personal.length = 0;
    const hp0 = r.hp; t = run(sim2, .05, t);
    rec('ระหว่างอมตะ: มอนสเตอร์ตีแล้วไม่โดนดาเมจ (เหตุการณ์ dodge)', r.hp === hp0 && r.personal.some(e => e.k === 'dodge') && !r.personal.some(e => e.k === 'hurt'), id + ' ' + m2.type + ' hp ' + hp0 + '→' + r.hp);
    t = run(sim2, .3, t); Object.assign(r.c, { x: m2.x - 10, y: m2.y }); Object.assign(m2, { state: 'chase', target: r, atkT: 0 }); r.personal.length = 0;
    t = run(sim2, .05, t);
    rec('หลังหมดช่วงอมตะ: โดนดาเมจตามปกติ', r.hp < hp0 && r.personal.some(e => e.k === 'hurt'), 'hp ' + hp0 + '→' + r.hp);
  }
}

// ---- ส่วนที่ 2 และ 3 ----
(async () => {
  const errors = [];
  const browser = await chromium.launch();
  // ส่วนที่ 2: ออฟไลน์
  {
    const file = path.join(ROOT, 'game/index.html');
    const srv = http.createServer((q, r) => {
      const f = path.join(ROOT, 'game', decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!f.startsWith(path.join(ROOT, 'game')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      const ext = path.extname(f); r.setHeader('content-type', { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.js': 'text/javascript', '.json': 'application/json' }[ext] || 'application/octet-stream');
      fs.createReadStream(f).pipe(r);
    }).listen(0);
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('offline: ' + e.message));
    await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
    await page.waitForFunction(() => window.HL && HL.player, null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    // ปิดหน้าต่าง/แผงที่บังจอ (ถ้ามี) แล้ววางตัวละครในจุดที่ทางขวาว่าง 100 px
    const setFree = () => page.evaluate(() => {
      const { player, boxBlocked, Z } = HL;
      for (let y = 200; y < 900; y += 16) for (let x = 120; x < 1300; x += 16) {
        let ok = true; for (let k = 0; k <= 100 && ok; k += 4) ok = !boxBlocked(x + k, y); if (!ok) continue;
        player.x = x; player.y = y; player.dir = 'E'; return { zone: Z.id, x, y };
      }
      return null;
    });
    const at = await setFree();
    rec('ออฟไลน์: หาจุดว่างให้ทดสอบได้', !!at, JSON.stringify(at));
    const btn = await page.evaluate(() => { const b = document.getElementById('dash'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0 && getComputedStyle(b).visibility !== 'hidden', inView: r.bottom <= innerHeight && r.right <= innerWidth && r.top >= 0 }; });
    rec('ปุ่ม 💨 แสดงบนจอมือถือ อยู่ในจอ', btn && btn.vis && btn.inView, JSON.stringify(btn));
    const pos = () => page.evaluate(() => ({ x: HL.player.x, y: HL.player.y, cd: HL.PS.dashCd || 0, inv: HL.PS.invT || 0, dashing: !!HL.PS.dash }));
    let a = await pos();
    await page.keyboard.press('Shift');
    await page.waitForTimeout(60);
    const mid = await pos();
    await page.screenshot({ path: path.join(ROOT, 'docs/evidence/dash_r83_mid.png') });
    await page.waitForTimeout(400);
    let b = await pos();
    rec('ปุ่ม Shift: พุ่งไปทางขวา 80–100 px', b.x - a.x >= 80 && b.x - a.x <= 100 && Math.abs(b.y - a.y) < 1, 'dx=' + Math.round(b.x - a.x));
    rec('พุ่งแบบต่อเนื่อง (ระหว่างทาง ตัวละครอยู่กลางทาง + อมตะ)', mid.dashing && mid.x > a.x && mid.x < b.x && mid.inv > 0, JSON.stringify(mid));
    const cdTxt = await page.evaluate(() => document.getElementById('dash').dataset.cd || '');
    rec('ปุ่มแสดงตัวนับคูลดาวน์', /^\d\.\d$/.test(cdTxt), 'แสดง "' + cdTxt + '"');
    await page.keyboard.press('Shift'); await page.waitForTimeout(300);
    const c = await pos();
    rec('กดซ้ำระหว่างคูลดาวน์ → ไม่ขยับ', Math.abs(c.x - b.x) < 1);
    await page.waitForTimeout(D.cd * 1000);
    rec('หมดคูลดาวน์แล้วตัวนับหายไป', await page.evaluate(() => !('cd' in document.getElementById('dash').dataset)));
    await setFree(); a = await pos();
    await page.keyboard.press('k'); await page.waitForTimeout(400); b = await pos();
    rec('ปุ่ม K: พุ่งได้', b.x - a.x >= 80, 'dx=' + Math.round(b.x - a.x));
    await page.waitForTimeout(D.cd * 1000 + 100);
    await setFree(); a = await pos();
    await page.tap('#dash'); await page.waitForTimeout(400); b = await pos();
    rec('แตะปุ่ม 💨 บนจอ: พุ่งได้', b.x - a.x >= 80, 'dx=' + Math.round(b.x - a.x));

    // อมตะ: ยืนติดมอนสเตอร์ที่ไล่อยู่ แล้วพุ่ง
    await page.waitForTimeout(D.cd * 1000 + 100);
    const inv = await page.evaluate(async cd => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      for (const id of Object.keys(HL.ZONES)) {
        HL.enterZone(id, HL.ZONES[id].start[0], HL.ZONES[id].start[1]); await wait(80);
        const m = HL.mons.find(m => m.state !== 'dead' && !m.c.boss && m.c.atk > 0 && !HL.inSafe(m.x - 12, m.y) && !HL.boxBlocked(m.x - 12, m.y));
        if (!m) continue;
        HL.PS.hp = HL.PS.maxHp; HL.player.x = m.x - 12; HL.player.y = m.y; HL.player.dir = 'W';
        const hp0 = HL.PS.hp; HL.dash(); HL.PS.dash = null; HL.player.x = m.x - 12; HL.player.y = m.y; // จำลองมอนสเตอร์ตามทันระหว่างอมตะ
        Object.assign(m, { state: 'chase', atkT: 0 });
        await wait(120);
        const during = { hp: HL.PS.hp, inv: HL.PS.invT, attacked: m.atkT > 0 };
        HL.player.x = m.x - 12; HL.player.y = m.y; await wait(400);
        Object.assign(m, { state: 'chase', atkT: 0 }); HL.player.x = m.x - 12; HL.player.y = m.y; await wait(150);
        return { zone: id, type: m.type, hp0, during, after: HL.PS.hp };
      }
      return null;
    }, D.cd);
    rec('ออฟไลน์ ระหว่างอมตะ: มอนสเตอร์ตีแล้ว HP ไม่ลด', inv && inv.during.attacked && inv.during.hp === inv.hp0, JSON.stringify(inv));
    rec('ออฟไลน์ หลังหมดอมตะ: โดนดาเมจตามปกติ', inv && inv.after < inv.hp0);
    await ctx.close(); srv.close();
  }

  // ส่วนที่ 3: ออนไลน์ 2 เครื่อง
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-dash-'));
  const srv = createServer({ dbFile: path.join(dir, 'dash.db'), quiet: true, saveEverySec: 2, startZone: 'village' });
  const port = await srv.listen(0);
  const join = async (dev, acc, cname) => {
    const ctx = await browser.newContext({ ...devices[dev] });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(acc + ': ' + e.message));
    await page.goto('http://127.0.0.1:' + port + '/');
    await page.waitForSelector('#net:not([hidden])', { timeout: 10000 });
    await page.fill('#netn', acc); await page.fill('#netp', 'secret123'); await page.click('#netreg');
    await page.waitForSelector('#cstart #nmin', { timeout: 15000 });
    await page.fill('#cstart #nmin', cname); await page.click('#cstart #nmgo');
    await page.waitForSelector('#cstart button[aria-label="อาชีพ นักดาบ"]', { timeout: 8000 });
    await page.click('#cstart button[aria-label="อาชีพ นักดาบ"]'); await page.click('#cstart [data-g="m"]'); await page.click('#csgo');
    await page.waitForSelector('#atgo', { timeout: 8000 }); await page.click('#atgo');
    await page.waitForFunction(() => { const c = document.getElementById('cstart'); return !c || c.hidden || getComputedStyle(c).display === 'none'; }, null, { timeout: 20000 });
    await page.waitForFunction(() => HLNET.state === 'online', null, { timeout: 15000 });
    return page;
  };
  const A = await join('Pixel 7', 'Dash_A', 'DashA');
  const B = await join('iPhone 13', 'Dash_B', 'DashB');
  await sleep(1500);
  const pA = [...srv.online.values()].find(p => p.c.name === 'Dash_A' || p.c.cname === 'DashA');
  // หาทิศที่ว่างอย่างน้อย 100 px จากจุดเกิดจริง (ไม่วาร์ปตัวละคร — เซิร์ฟเวอร์จะดึงกลับ)
  const dirOk = await A.evaluate(() => { const { player, boxBlocked } = HL, V = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
    for (const d of ['E', 'W', 'S', 'N']) { let ok = true; for (let k = 4; k <= 100 && ok; k += 4) ok = !boxBlocked(player.x + V[d][0] * k, player.y + V[d][1] * k); if (ok) { player.dir = d; return d; } } return null; });
  await sleep(300);
  const s0 = { x: pA.c.x, y: pA.c.y };
  await A.keyboard.press('Shift');
  await sleep(1200);
  const moved = Math.hypot(pA.c.x - s0.x, pA.c.y - s0.y);
  rec('ออนไลน์: เซิร์ฟเวอร์ย้ายตำแหน่งตามท่าหลบ 80–100 px', !!dirOk && moved >= 80 && moved <= 100, 'ทิศ ' + dirOk + ' ระยะ ' + Math.round(moved));
  const aPos = await A.evaluate(() => ({ x: HL.player.x, y: HL.player.y }));
  rec('ออนไลน์: ตำแหน่งในเครื่อง A ตรงกับเซิร์ฟเวอร์ (คลาดไม่เกิน 4 px)', Math.hypot(aPos.x - pA.c.x, aPos.y - pA.c.y) <= 4, JSON.stringify({ a: aPos, server: { x: pA.c.x, y: pA.c.y } }));
  const seen = await B.evaluate(id => { const o = HLNET.others.find(o => o.id === id); return o ? { x: o.x, y: o.y } : null; }, pA.id);
  rec('ออนไลน์: เครื่อง B เห็น A ที่ตำแหน่งใหม่ (คลาดไม่เกิน 4 px)', seen && Math.hypot(seen.x - pA.c.x, seen.y - pA.c.y) <= 4, JSON.stringify(seen));
  // ส่งคำขอพุ่งรัวโดยข้ามการตรวจในเครื่อง → เซิร์ฟเวอร์ต้องปฏิเสธ
  const d0 = await A.evaluate(() => HLNET.stats.denied); const s1 = { x: pA.c.x, y: pA.c.y };
  await A.evaluate(() => { HLNET.send({ t: 'dash', dir: HL.player.dir }); HLNET.send({ t: 'dash', dir: HL.player.dir }); });
  await sleep(800);
  const d1 = await A.evaluate(() => HLNET.stats.denied);
  rec('ออนไลน์: คำขอพุ่งรัวระหว่างคูลดาวน์ถูกปฏิเสธ ตำแหน่งบนเซิร์ฟเวอร์ไม่เปลี่ยน', d1 - d0 === 2 && pA.c.x === s1.x && pA.c.y === s1.y, 'ปฏิเสธ ' + (d1 - d0) + ' ครั้ง');
  await B.screenshot({ path: path.join(ROOT, 'docs/evidence/dash_r83_online_B.png') });
  rec('ไม่มี JavaScript error', errors.length === 0, errors.slice(0, 3).join(' | ') || 'ไม่มี');
  await browser.close(); await srv.close();
  const pass = results.filter(Boolean).length;
  console.log('\nสรุป: ' + pass + '/' + results.length + ' ผ่าน');
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
