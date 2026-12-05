// ทดสอบค่าหัว (V2-R85)
// ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ — รับ ยกเลิก นับความคืบหน้า รับรางวัล คูลดาวน์ หมดเวลา ข้ามวัน (ไม่ใช้เบราว์เซอร์)
// ส่วนที่ 2: บันทึกลงฐานข้อมูล ปิดแล้วเปิดใหม่ ค่ายังอยู่
// ส่วนที่ 3: ในเกมจริง (จำลอง Pixel 7) — รับใบ เห็นเวลาถอยหลัง รับรางวัล และตัวอักษรบนปุ่มอ่านออก
// รัน: node tools/bounty-test.js
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium, devices } = require('playwright');
const { createSim } = require('../server/sim.js');
const { createServer } = require('../server/server.js');
const DB = require('../server/db.js');
const W = require('../shared/world.js');

const results = [];
const rec = (name, pass, detail) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
const run = (sim, sec, t0) => { for (let k = 0; k < sec / .05; k++) sim.step(.05, t0 + k * .05); };
const dayNow = () => Math.floor((Date.now() + 7 * 3600e3) / 864e5); // วันตามเวลาไทย เหมือนในเซิร์ฟเวอร์
const PX = 752, PY = 464; // ทางเดินนอกเขตปลอดภัยของหมู่บ้าน (เหมือน quest-test)
const hero = (id, extra = {}) => ({ id, c: { zone: 'village', x: PX, y: PY, dir: 'E', lv: 1, exp: 0, job: 1, jexp: 0, starter: 1, ...extra } });
const MIN = 60e3;
const near = (a, b, tol) => typeof a === 'number' && Math.abs(a - b) <= tol;
// ความสว่างและคอนทราสต์ตาม WCAG (เหมือน quest-test)
const lumOf = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratioOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rgbOfCss = s => s.match(/[\d.]+/g).slice(0, 3).map(Number);

// ---- ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ ----
{
  // ประกาศ 4 ใบ · ทุกใบล่ามอนสเตอร์ทั่วไปที่มีจุดเกิดอยู่จริงในโซน
  const list = W.CFG.bounties || [];
  const spawns = type => Object.values(W.ZONES).some(z => (z.spawns || []).some(s => s.type === type));
  rec('มีประกาศค่าหัว 4 ใบ และทุกใบล่ามอนสเตอร์ทั่วไปที่มีจุดเกิดจริง', list.length === 4 && list.every(b => W.CFG.monsters[b.monster] && !W.CFG.monsters[b.monster].boss && spawns(b.monster)), list.map(b => b.id + ':' + b.monster).join(' '));
}
{
  // รับใบแรก → ความคืบหน้า 0 และเวลาหมดอายุ = เวลารับ + นาทีที่กำหนด · รับใบที่สองขณะมีใบอยู่ → busy
  const sim = createSim({ rand: () => .5 });
  const p = hero(1); sim.addPlayer(p);
  const t0 = Date.now();
  const r1 = sim.bountyAct(p, 'accept', 'b_boar');
  const a = sim.qState(p).bn.act;
  rec('รับใบแรกได้ → ความคืบหน้า 0 และเวลาหมดอายุตามที่กำหนด', r1 === 'ok' && !!a && a.id === 'b_boar' && a.prog === 0 && near(a.exp, t0 + 15 * MIN, 2000), r1);
  const r2 = sim.bountyAct(p, 'accept', 'b_wolf');
  rec('รับใบที่สองขณะมีใบอยู่ → busy และใบเดิมไม่เปลี่ยน', r2 === 'busy' && sim.qState(p).bn.act.id === 'b_boar', r2);
}
{
  // นับเฉพาะมอนสเตอร์ทั่วไปที่ชนิดตรงกับใบ · ชนิดอื่นไม่นับ · บอสไม่นับ
  const sim = createSim({ rand: () => .5 });
  const p = hero(2); sim.addPlayer(p);
  sim.bountyAct(p, 'accept', 'b_boar');
  const kill = (type, t) => {
    const m = sim.zones.village.mons.find(x => x.type === type);
    Object.assign(m, { state: 'idle', hp: 1, x: PX + 20, y: PY, hx: PX + 20, hy: PY, respT: 0, target: null, atkT: 99 });
    sim.act(p, 'b', t); run(sim, .5, t);
    return m.state === 'dead';
  };
  const k1 = kill('หมูป่า', 100);
  const prog1 = sim.qState(p).bn.act.prog;
  const k2 = kill('กระต่ายมีเขา', 200);
  const prog2 = sim.qState(p).bn.act.prog;
  rec('ฆ่าหมูป่า (ชนิดที่ตรง) → +1 · ฆ่ากระต่าย (ชนิดอื่น) → ไม่เปลี่ยน', k1 && k2 && prog1 === 1 && prog2 === 1, 'prog ' + prog1 + ' → ' + prog2);
  const sim2 = createSim({ rand: () => .5 });
  const p2 = hero(3, { zone: 'bamboo', x: 280, y: 300 }); sim2.addPlayer(p2);
  sim2.bountyAct(p2, 'accept', 'b_boar');
  const boss = sim2.zones.bamboo.mons.find(x => x.c.boss);
  // away:false = บอสอยู่ในโลกแล้ว (เหมือน quest-test)
  Object.assign(boss, { state: 'idle', away: false, hp: 1, x: 300, y: 300, hx: 300, hy: 300, respT: 0, target: null, atkT: 99 });
  sim2.act(p2, 'b', 100); run(sim2, .5, 100);
  rec('ฆ่าบอสขณะถือใบค่าหัว → ความคืบหน้าไม่เปลี่ยน', boss.state === 'dead' && sim2.qState(p2).bn.act.prog === 0, 'prog=' + sim2.qState(p2).bn.act.prog);
}
{
  // ยังไม่ครบ: รับรางวัลไม่ได้ · ยกเลิกได้ และใบที่ยกเลิกพัก 5 นาที · ใบอื่นยังรับได้
  const sim = createSim({ rand: () => .5 });
  const p = hero(4, { bag: [], eq: {}, gold: 0 }); sim.addPlayer(p);
  sim.bountyAct(p, 'accept', 'b_wolf');
  const c1 = sim.bountyAct(p, 'claim', 'b_wolf');
  const c2 = sim.bountyAct(p, 'cancel');
  const cdAfter = sim.qState(p).bn.cd.b_wolf;
  const r3 = sim.bountyAct(p, 'accept', 'b_wolf');
  const r4 = sim.bountyAct(p, 'accept', 'b_boar');
  rec('ยังไม่ครบ → incomplete · ยกเลิกได้ · ใบที่ยกเลิกพัก 5 นาที (รับซ้ำไม่ได้) · ใบอื่นรับได้', c1 === 'incomplete' && c2 === 'ok' && near(cdAfter, Date.now() + 5 * MIN, 3000) && r3 === 'cooldown' && r4 === 'ok', [c1, c2, r3, r4].join(' '));
}
{
  // ครบแล้ว: ยกเลิกไม่ได้ (ต้องรับรางวัล) · รับได้: เงิน +70 และใบนั้นพัก 60 นาที · รับซ้ำและรับใบที่พักไม่ได้
  const sim = createSim({ rand: () => .5 });
  const p = hero(5, { bag: [], eq: {}, gold: 10 }); sim.addPlayer(p);
  sim.bountyAct(p, 'accept', 'b_wolf');
  sim.qState(p).bn.act.prog = 10;
  const cx = sim.bountyAct(p, 'cancel');
  const c = sim.bountyAct(p, 'claim', 'b_wolf');
  const cd = sim.qState(p).bn.cd.b_wolf;
  const again = sim.bountyAct(p, 'claim', 'b_wolf');
  const reaccept = sim.bountyAct(p, 'accept', 'b_wolf');
  rec('ครบแล้ว → ยกเลิกไม่ได้ · รับรางวัล: เงิน +70 · พัก 60 นาที · รับซ้ำ/รับใบพักไม่ได้', cx === 'claim-first' && c === 'ok' && p.c.gold === 80 && near(cd, Date.now() + 60 * MIN, 3000) && again === 'none' && reaccept === 'cooldown', [cx, c, 'เงิน ' + p.c.gold, again, reaccept].join(' '));
}
{
  // รางวัลเป็นไอเทม: กระเป๋าเต็ม → bag-full และยังเก็บใบกับความคืบหน้าไว้ · มีที่ว่างแล้วรับได้ (เงิน +90 และยาสมุนไพรเล็ก ×2)
  const sim = createSim({ rand: () => .5 });
  const p = hero(6, { bag: [], eq: {}, gold: 0 }); sim.addPlayer(p);
  sim.bountyAct(p, 'accept', 'b_gob');
  sim.qState(p).bn.act.prog = 12;
  for (let i = 0; i < W.CFG.bag.slots; i++) p.c.bag.push({ id: 'coat_cloth', n: 1 });
  const full = sim.bountyAct(p, 'claim', 'b_gob');
  const kept = sim.qState(p).bn.act.id === 'b_gob' && sim.qState(p).bn.act.prog === 12 && p.c.gold === 0;
  p.c.bag.length = 0;
  const ok = sim.bountyAct(p, 'claim', 'b_gob');
  rec('รางวัลไอเทม: กระเป๋าเต็ม → bag-full และยังเก็บใบ/ความคืบหน้า · มีที่ว่างแล้วรับได้', full === 'bag-full' && kept && ok === 'ok' && p.c.gold === 90 && p.c.bag.some(s => s.id === 'potion_s' && s.n === 2), [full, ok, 'เงิน ' + p.c.gold].join(' '));
}
{
  // ตายอยู่ → รับค่าหัวและรับรางวัลไม่ได้
  const sim = createSim({ rand: () => .5 });
  const p = hero(7); sim.addPlayer(p); p.dead = true;
  const a = sim.bountyAct(p, 'accept', 'b_boar');
  p.dead = false; sim.bountyAct(p, 'accept', 'b_boar'); p.dead = true;
  const c = sim.bountyAct(p, 'claim', 'b_boar');
  rec('ตายอยู่ → รับค่าหัวไม่ได้ (dead) และรับรางวัลไม่ได้', a === 'dead' && c === 'dead', [a, c].join(' '));
}
{
  // หมดเวลา: ใบที่ยังไม่ครบถูกยกเลิก พัก 5 นาที และส่งเหตุการณ์แจ้ง · ใบที่ครบแล้วไม่หมดอายุ
  const sim = createSim({ rand: () => .5 });
  const p = hero(8); sim.addPlayer(p);
  sim.bountyAct(p, 'accept', 'b_boar');
  sim.qState(p).bn.act.exp = Date.now() - 1;
  sim.step(.05, 100);
  const bn = sim.qState(p).bn;
  const expired = bn.act === null && near(bn.cd.b_boar, Date.now() + 5 * MIN, 3000) && p.personal.some(e => e.k === 'bexp' && e.id === 'b_boar');
  sim.bountyAct(p, 'accept', 'b_wolf');
  sim.qState(p).bn.act.prog = 10;
  sim.qState(p).bn.act.exp = Date.now() - 1;
  sim.step(.05, 100);
  const completeKept = !!sim.qState(p).bn.act && sim.qState(p).bn.act.id === 'b_wolf';
  rec('หมดเวลา → ใบยกเลิก พัก 5 นาที และแจ้งเหตุการณ์ · ใบที่ครบแล้วไม่หมดอายุ', expired && completeKept, 'ใบแรก ' + (expired ? 'ยกเลิก' : 'ยังอยู่') + ' · ใบครบ ' + (completeKept ? 'ยังอยู่' : 'หายไป'));
}
{
  // ข้ามวัน: ค่าหัวที่กำลังทำยังอยู่ ส่วนความคืบหน้าภารกิจรายวันเริ่มใหม่ตามปกติ
  const sim = createSim({ rand: () => .5 });
  const p = hero(9); sim.addPlayer(p);
  sim.bountyAct(p, 'accept', 'b_gob');
  p.c.quests.day = dayNow() - 1;
  sim.questView(p);
  const a = p.c.quests.bn.act;
  rec('ข้ามวัน → ค่าหัวที่รับอยู่ยังอยู่ และความคืบหน้าภารกิจรายวันเริ่มใหม่', !!a && a.id === 'b_gob' && p.c.quests.day === dayNow() && Object.keys(p.c.quests.prog).length === 0);
}
{
  // มุมมองที่ส่งให้ไคลเอนต์: ใบ ความคืบหน้า เวลาที่เหลือ (วินาที) และคูลดาวน์
  const sim = createSim({ rand: () => .5 });
  const p = hero(10); sim.addPlayer(p);
  sim.bountyAct(p, 'accept', 'b_boar');
  const v = sim.questView(p).b;
  rec('มุมมองค่าหัวส่งใบ ความคืบหน้า และเวลาที่เหลือ (วินาที) ให้ไคลเอนต์', v.a === 'b_boar' && v.p === 0 && v.l > 890 && v.l <= 900 && typeof v.cd === 'object', JSON.stringify(v));
}

// ---- ส่วนที่ 2: บันทึกลงฐานข้อมูล ปิดแล้วเปิดใหม่ ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-bounty-db-'));
  const file = path.join(dir, 'b.db');
  let db = DB.open(file);
  const id = db.register('Bounty_Db', 'secret123', { zone: 'village', x: PX, y: PY }).id;
  const c = db.character(id);
  const until = Date.now() + 3600e3;
  c.quests = { day: dayNow(), prog: {}, got: {}, bn: { act: { id: 'b_gob', prog: 3, exp: Date.now() + 1200e3 }, cd: { b_wolf: until } } };
  db.save(c); db.close();
  db = DB.open(file);
  const back = db.character(id);
  const bn = back.quests && back.quests.bn;
  rec('ปิดแล้วเปิดใหม่ ใบค่าหัว ความคืบหน้า เวลาหมดอายุ และคูลดาวน์ยังอยู่', !!bn && !!bn.act && bn.act.id === 'b_gob' && bn.act.prog === 3 && bn.cd.b_wolf === until, JSON.stringify(bn));
  db.close();
}

// ---- ส่วนที่ 3: ในเกมจริง ----
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-bounty-ui-'));
  const srv = createServer({ dbFile: path.join(dir, 'bounty.db'), quiet: true, saveEverySec: 2, startZone: 'village' });
  const port = await srv.listen(0);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto('http://127.0.0.1:' + port + '/');
    await page.waitForSelector('#net:not([hidden])', { timeout: 10000 });
    await page.fill('#netn', 'Bounty_Tester'); await page.fill('#netp', 'secret123');
    await page.click('#netreg');
    await page.waitForSelector('#cstart #nmin', { timeout: 15000 });
    await page.fill('#cstart #nmin', 'BountyTester'); await page.click('#cstart #nmgo');
    await page.waitForSelector('#cstart button[aria-label="อาชีพ นักดาบ"]', { timeout: 8000 });
    await page.click('#cstart button[aria-label="อาชีพ นักดาบ"]');
    await page.click('#cstart [data-g="m"]');
    await page.click('#csgo');
    await page.waitForSelector('#atgo', { timeout: 8000 }); await page.click('#atgo');
    await page.waitForFunction(() => { const c = document.getElementById('cstart'); return !c || c.hidden || getComputedStyle(c).display === 'none'; }, null, { timeout: 20000 });
    await page.waitForSelector('#qstb', { timeout: 15000 });
    await page.click('#qstb');
    await page.waitForFunction(() => document.querySelectorAll('#quest button[data-b]').length === 4, null, { timeout: 8000 });
    const shown = await page.$$eval('#quest button[data-b]', bs => bs.map(b => b.textContent));
    rec('เปิดแผนเห็นค่าหัว 4 ใบ และทุกใบเริ่มที่ "รับค่าหัว"', shown.length === 4 && shown.every(t => t === 'รับค่าหัว'), shown.join(' | '));

    await page.click('#quest button[data-b="b_boar"]');
    await page.waitForFunction(() => { const b = document.querySelector('#quest button[data-b="b_boar"]'); return !!b && b.textContent === 'ยกเลิกค่าหัว'; }, null, { timeout: 8000 }).catch(() => {});
    const acc = srv.db.login('Bounty_Tester', 'secret123');
    const pl = srv.online.get(acc.id);
    rec('กดรับใบแล้วเซิร์ฟเวอร์บันทึกใบนั้น', !!pl && !!pl.c.quests && !!pl.c.quests.bn && !!pl.c.quests.bn.act && pl.c.quests.bn.act.id === 'b_boar');
    const timer = await page.$eval('#quest [data-bl]', s => s.textContent).catch(() => '');
    rec('แสดงเวลาถอยหลังของใบที่กำลังทำ', /^\d+:\d{2}$/.test(timer), timer);

    // ตั้งความคืบหน้าให้ครบผ่านเซิร์ฟเวอร์ แล้วรับรางวัล
    pl.c.quests.bn.act.prog = 10; pl.qDirty = true; pl.dirty = true;
    await page.waitForFunction(() => { const b = document.querySelector('#quest button[data-b="b_boar"]'); return !!b && b.textContent === 'รับรางวัล' && !b.disabled; }, null, { timeout: 8000 }).catch(() => {});
    const btns = await page.$$eval('#quest button[data-b]', bs => bs.map(b => ({ id: b.dataset.b, text: b.textContent, disabled: b.disabled, color: getComputedStyle(b).color, bg: getComputedStyle(b).backgroundColor })));
    const enabled = btns.find(b => !b.disabled && b.text === 'รับรางวัล');
    const cr = enabled ? ratioOf(rgbOfCss(enabled.color), rgbOfCss(enabled.bg)) : 0;
    rec('ปุ่มรับรางวัลกดได้และอ่านออก (คอนทราสต์ ≥ 4.5 : 1)', !!enabled && cr >= 4.5, cr.toFixed(2) + ' : 1');
    rec('ตัวอักษรบนปุ่มค่าหัวทั้งสี่สว่าง มองเห็นบนแผงมืด', btns.length === 4 && btns.every(b => lumOf(rgbOfCss(b.color)) >= 0.5), btns.map(b => b.text).join(' | '));

    const goldBefore = pl.c.gold;
    await page.click('#quest button[data-b="b_boar"]');
    await page.waitForFunction(() => { const b = document.querySelector('#quest button[data-b="b_boar"]'); return !!b && b.textContent === 'พักอยู่'; }, null, { timeout: 8000 }).catch(() => {});
    const afterText = await page.$eval('#quest button[data-b="b_boar"]', b => b.textContent);
    rec('รับรางวัลแล้ว: เงิน +50 และใบนั้นขึ้น "พักอยู่"', pl.c.gold === goldBefore + 50 && afterText === 'พักอยู่', 'เงิน ' + goldBefore + ' → ' + pl.c.gold + ' · ปุ่ม "' + afterText + '"');
    await page.waitForTimeout(2500);
    const stored = srv.db.character(acc.id);
    rec('รับรางวัลบันทึกลงฐานข้อมูลทันที (เงินและคูลดาวน์)', !!stored && stored.gold === pl.c.gold && !!stored.quests && !!stored.quests.bn && stored.quests.bn.cd.b_boar > Date.now());
    rec('ไม่มี JavaScript error', errors.length === 0, errors.slice(0, 3).join(' | ') || 'ไม่มี');
  } catch (e) {
    rec('ส่วนที่ 3 ทำงานจนจบ', false, e.message.slice(0, 200));
  } finally {
    await browser.close();
    await srv.close();
  }
  const passed = results.filter(Boolean).length;
  console.log('\nสรุป: ' + passed + '/' + results.length + ' ผ่าน');
  process.exit(passed === results.length ? 0 : 1);
})();
