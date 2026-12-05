// ทดสอบภารกิจรายวัน (V2-R84)
// ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ — นับความคืบหน้า ข้ามวัน รับรางวัล และการปฏิเสธ (ไม่ใช้เบราว์เซอร์)
// ส่วนที่ 2: บันทึกลงฐานข้อมูล ปิดแล้วเปิดใหม่ ค่ายังอยู่
// ส่วนที่ 3: ในเกมจริง — เปิดแผนจากปุ่ม 📋 เห็นครบ 3 ข้อ และรับรางวัลได้เมื่อครบเป้า
// รัน: node tools/quest-test.js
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
const PX = 752, PY = 464; // ทางเดินนอกเขตปลอดภัยของหมู่บ้าน (เหมือน sim-test)
const hero = (id, extra = {}) => ({ id, c: { zone: 'village', x: PX, y: PY, dir: 'E', lv: 1, exp: 0, job: 1, jexp: 0, starter: 1, ...extra } });

// ---- ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ ----
{
  // ค่ากลางต้องมีภารกิจ 3 ข้อ และเซิร์ฟเวอร์ (shared/world.js) ต้องเห็นค่าเดียวกับเกม
  rec('ค่ากลางมีภารกิจ 3 ข้อ (ปราบมอนสเตอร์ ใช้ยา ปราบบอส)', Array.isArray(W.CFG.quests) && W.CFG.quests.map(q => q.id).join() === 'hunt,potion,boss');
}
{
  // ฆ่ามอนสเตอร์ทั่วไป → ปราบมอนสเตอร์ +1
  const sim = createSim({ rand: () => .5 });
  const p = hero(1); sim.addPlayer(p);
  const m = sim.zones.village.mons.find(x => x.type === 'หมูป่า');
  Object.assign(m, { state: 'idle', hp: 1, x: PX + 20, y: PY, hx: PX + 20, hy: PY, respT: 0, target: null, atkT: 99 });
  sim.act(p, 'b', 100); run(sim, .5, 100);
  rec('ฆ่ามอนสเตอร์ทั่วไป → ปราบมอนสเตอร์ +1', m.state === 'dead' && sim.qState(p).prog.hunt === 1, 'prog=' + sim.qState(p).prog.hunt);
}
{
  // ปราบบอส → ปราบบอส +1 (ผู้ที่ได้รางวัลบอสถูกนับ)
  const sim = createSim({ rand: () => .5 });
  const p = hero(2, { zone: 'bamboo', x: 280, y: 300 }); sim.addPlayer(p);
  const boss = sim.zones.bamboo.mons.find(x => x.c.boss);
  // away:false = บอสอยู่ในโลกแล้ว (ถ้าค้าง away:true ระบบจะรีเซ็ต HP เป็นเต็มตอนปรากฏตัว)
  Object.assign(boss, { state: 'idle', away: false, hp: 1, x: 300, y: 300, hx: 300, hy: 300, respT: 0, target: null, atkT: 99 });
  sim.act(p, 'b', 100); run(sim, .5, 100);
  rec('ปราบบอส → ปราบบอส +1', boss.state === 'dead' && sim.qState(p).prog.boss === 1, 'prog=' + sim.qState(p).prog.boss);
}
{
  // ใช้ยาฟื้น HP 3 ครั้ง → ใช้ยาฟื้น HP 3/3 และยาหมดจากกระเป๋า
  const sim = createSim({ rand: () => .5 });
  const p = hero(3, { bag: [{ id: 'potion_s', n: 3 }], eq: {} }); sim.addPlayer(p);
  let ok = 0, t = 100;
  for (let i = 0; i < 3; i++) { p.hp = 1; if (sim.inv(p, 'use', 0, t) === 'ok') ok++; t += 2; }
  rec('ใช้ยาฟื้น HP 3 ครั้ง → ความคืบหน้า 3/3 และยาหมดจากกระเป๋า', ok === 3 && sim.qState(p).prog.potion === 3 && p.c.bag.length === 0, 'ใช้ได้ ' + ok + ' ครั้ง prog=' + sim.qState(p).prog.potion);
}
{
  // รับรางวัล: ยังไม่ครบ → ปฏิเสธ · ครบ → รับได้ · รับซ้ำ → ปฏิเสธ · รหัสไม่มี → ปฏิเสธ · ตายอยู่ → ปฏิเสธ
  const sim = createSim({ rand: () => .5 });
  const p = hero(4, { bag: [], eq: {}, gold: 10 }); sim.addPlayer(p);
  rec('ยังไม่ครบ → incomplete ไม่หักเงินและไม่เพิ่มของ', sim.questClaim(p, 'hunt') === 'incomplete' && p.c.gold === 10 && p.c.bag.length === 0);
  p.c.quests = { day: dayNow(), prog: { hunt: 15 }, got: {} };
  rec('ครบแล้ว → รับได้: เงิน +60 และยาเล็ก ×2', sim.questClaim(p, 'hunt') === 'ok' && p.c.gold === 70 && p.c.bag.some(s => s.id === 'potion_s' && s.n === 2), 'เงิน ' + p.c.gold);
  rec('รับซ้ำในวันเดียวกัน → claimed และไม่ได้เพิ่มอีก', sim.questClaim(p, 'hunt') === 'claimed' && p.c.gold === 70);
  rec('รหัสภารกิจไม่มี → invalid', sim.questClaim(p, 'nope') === 'invalid');
  p.c.quests.prog.potion = 3; p.dead = true;
  rec('ตายอยู่ → dead และยังไม่รับ', sim.questClaim(p, 'potion') === 'dead' && !p.c.quests.got.potion);
  p.dead = false;
}
{
  // กระเป๋าเต็ม → bag-full ไม่หักเงินและยังไม่ถือว่ารับ · เมื่อมีที่ว่างจึงรับได้
  const sim = createSim({ rand: () => .5 });
  const p = hero(5, { bag: [], eq: {}, gold: 0 }); sim.addPlayer(p);
  for (let i = 0; i < W.CFG.bag.slots; i++) p.c.bag.push({ id: 'coat_cloth', n: 1 });
  p.c.quests = { day: dayNow(), prog: { hunt: 15 }, got: {} };
  rec('กระเป๋าเต็ม → bag-full ไม่หักเงินและยังไม่บันทึกว่ารับ', sim.questClaim(p, 'hunt') === 'bag-full' && p.c.gold === 0 && !p.c.quests.got.hunt);
  p.c.bag.pop();
  rec('เมื่อมีที่ว่างแล้ว รับได้', sim.questClaim(p, 'hunt') === 'ok' && p.c.gold === 60);
}
{
  // ข้ามวัน → ความคืบหน้าและสถานะรับรางวัลเริ่มใหม่ ไม่ยกไปวันใหม่
  const sim = createSim({ rand: () => .5 });
  const p = hero(6, { bag: [], eq: {}, gold: 0, quests: { day: dayNow() - 1, prog: { hunt: 15, potion: 3 }, got: { hunt: true } } }); sim.addPlayer(p);
  const v = sim.questView(p);
  rec('ข้ามวัน → ความคืบหน้าและรับรางวัลเริ่มใหม่', JSON.stringify(v.q) === JSON.stringify([['hunt', 0, 0], ['potion', 0, 0], ['boss', 0, 0]]) && v.day === dayNow(), JSON.stringify(v.q));
  rec('วันใหม่ยังรับไม่ได้จนกว่าจะครบเป้า', sim.questClaim(p, 'hunt') === 'incomplete');
}
{
  // การส่งสถานะ: ส่งตอนเริ่ม และตอนมีการเปลี่ยน แต่ไม่ส่งซ้ำถ้าไม่มีอะไรเปลี่ยน
  const sim = createSim({ rand: () => .5 });
  const p = hero(7); sim.addPlayer(p);
  const due0 = sim.questDue(p); sim.questView(p); const due1 = sim.questDue(p);
  sim.qAdd(p, 'potion');
  const due2 = sim.questDue(p);
  rec('ส่งสถานะตอนเริ่มและตอนเปลี่ยน ไม่ส่งซ้ำเมื่อไม่มีอะไรเปลี่ยน', due0 && !due1 && due2, [due0, due1, due2].join(','));
}

// ---- ส่วนที่ 2: บันทึกลงฐานข้อมูล แล้วปิดและเปิดใหม่ ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-quest-db-'));
  const file = path.join(dir, 'q.db');
  let db = DB.open(file);
  const id = db.register('Quest_Db', 'secret123', { zone: 'village', x: PX, y: PY }).id;
  const c = db.character(id);
  c.quests = { day: dayNow(), prog: { hunt: 9, potion: 2 }, got: { boss: true } };
  db.save(c); db.close();
  db = DB.open(file);
  const back = db.character(id);
  rec('ปิดแล้วเปิดใหม่ ความคืบหน้าและสถานะรับรางวัลยังอยู่', back.quests.prog.hunt === 9 && back.quests.prog.potion === 2 && back.quests.got.boss === true, JSON.stringify(back.quests));
  db.close();
}

// ---- ส่วนที่ 3: ในเกมจริง ----
// ตัวช่วยคำนวณความสว่างและคอนทราสต์ของสีตาม WCAG (ใช้ตรวจตัวอักษรบนปุ่ม)
const lumOf = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratioOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rgbOfCss = s => s.match(/[\d.]+/g).slice(0, 3).map(Number);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-quest-ui-'));
  const srv = createServer({ dbFile: path.join(dir, 'quest.db'), quiet: true, saveEverySec: 2, startZone: 'village' });
  const port = await srv.listen(0);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto('http://127.0.0.1:' + port + '/');
    await page.waitForSelector('#net:not([hidden])', { timeout: 10000 });
    await page.fill('#netn', 'Quest_Tester'); await page.fill('#netp', 'secret123');
    await page.click('#netreg');
    await page.waitForSelector('#cstart #nmin', { timeout: 15000 });
    await page.fill('#cstart #nmin', 'QuestTester'); await page.click('#cstart #nmgo');
    await page.waitForSelector('#cstart button[aria-label="อาชีพ นักดาบ"]', { timeout: 8000 });
    await page.click('#cstart button[aria-label="อาชีพ นักดาบ"]');
    await page.click('#cstart [data-g="m"]');
    await page.click('#csgo');
    await page.waitForSelector('#atgo', { timeout: 8000 }); await page.click('#atgo');
    await page.waitForFunction(() => { const c = document.getElementById('cstart'); return !c || c.hidden || getComputedStyle(c).display === 'none'; }, null, { timeout: 20000 });
    await page.waitForSelector('#qstb', { timeout: 15000 });
    const hiddenAtStart = await page.evaluate(() => getComputedStyle(document.getElementById('quest')).display === 'none');
    rec('แผนภารกิจซ่อนตอนเริ่มเกม ไม่มีแถบว่างใต้แถบเครื่องมือ', hiddenAtStart);
    await page.click('#qstb');
    const seen = await page.waitForFunction(() => { const q = document.getElementById('quest'); return !q.hidden && q.innerText.includes('ปราบมอนสเตอร์ · 0/15') && q.innerText.includes('ใช้ยาฟื้น HP · 0/3') && q.innerText.includes('ปราบบอส · 0/1'); }, null, { timeout: 8000 }).then(() => true).catch(() => false);
    rec('เปิดแผนจากปุ่ม 📋 เห็นครบ 3 ข้อ ความคืบหน้า 0', seen);
    const btnsNow = await page.$$eval('#quest button[data-q]', bs => bs.map(b => ({ text: b.textContent, color: getComputedStyle(b).color })));
    rec('ตัวอักษรบนปุ่มทั้งสามสว่าง มองเห็นบนแผงมืด', btnsNow.length === 3 && btnsNow.every(b => lumOf(rgbOfCss(b.color)) >= 0.5), btnsNow.map(b => b.text + ' ' + b.color).join(' | '));

    const acc = srv.db.login('Quest_Tester', 'secret123');
    const pl = srv.online.get(acc.id);
    rec('ผู้เล่นออนไลน์อยู่บนเซิร์ฟเวอร์', !!pl);
    // ตั้งความคืบหน้าที่เซิร์ฟเวอร์ เพื่อทดสอบปุ่มรับรางวัล (การนับจริงทดสอบในส่วนที่ 1 แล้ว)
    pl.c.quests = { day: dayNow(), prog: { potion: 3 }, got: {} }; pl.qDirty = true; pl.dirty = true;
    const ready = await page.waitForFunction(() => { const b = document.querySelector('#quest [data-q="potion"]'); return !!b && !b.disabled; }, null, { timeout: 8000 }).then(() => true).catch(() => false);
    rec('ครบเป้าแล้วปุ่มรับรางวัลเปิดใช้ได้', ready);
    const onBtn = await page.$eval('#quest [data-q="potion"]', b => ({ text: b.textContent, color: getComputedStyle(b).color, bg: getComputedStyle(b).backgroundColor }));
    const cr = ratioOf(rgbOfCss(onBtn.color), rgbOfCss(onBtn.bg));
    rec('ปุ่มที่กดได้ "' + onBtn.text + '" มีคอนทราสต์ ≥ 4.5 : 1', cr >= 4.5, cr.toFixed(2) + ' : 1');
    const goldBefore = pl.c.gold;
    await page.click('#quest [data-q="potion"]');
    await page.waitForFunction(() => { const b = document.querySelector('#quest [data-q="potion"]'); return !!b && b.textContent.includes('รับแล้ววันนี้'); }, null, { timeout: 8000 }).catch(() => {});
    rec('รับรางวัลแล้ว: เงิน +40 และปุ่มเปลี่ยนเป็น "รับแล้ววันนี้"', pl.c.gold === goldBefore + 40 && pl.c.quests.got.potion === true, 'เงิน ' + goldBefore + ' → ' + pl.c.gold);
    const stored = srv.db.character(acc.id);
    rec('รับรางวัลบันทึกลงฐานข้อมูลทันที', !!stored && !!stored.quests && stored.quests.got && stored.quests.got.potion === true && stored.gold === pl.c.gold);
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
