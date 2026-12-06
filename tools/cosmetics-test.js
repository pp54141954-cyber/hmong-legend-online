// ทดสอบระบบแต่งกาย Modular (V2-R113): ช่องชุด/ปีก/เครื่องประดับหัว · ค่าพลัง · ผู้เล่นอื่นเห็น · การวาด
// ทะเบียนลักษณะในเกม (COS) ยังว่าง (รอเจ้าของอนุมัติภาพ) — ชุดทดสอบนี้ลงทะเบียนไอเทม/ลักษณะทดสอบเองตอนรัน (ภาพทดสอบวาดด้วยโค้ด ไม่ใช่ภาพจริง)
// รัน: node tools/cosmetics-test.js
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const W = require('../shared/world.js');
const results = []; const rec = (n, p, d) => { results.push(!!p); console.log((p ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TEST_ITEMS = {
  test_cos: { name: 'ชุดทดสอบ', type: 'eq', slot: 'costume', def: 3, hp: 30, cos: 't_cos' },
  test_wing: { name: 'ปีกทดสอบ', type: 'eq', slot: 'wings', spd: .05, cos: 't_wing' },
  test_head: { name: 'มงกุฎทดสอบ', type: 'eq', slot: 'head', hp: 10, cos: 't_head' },
  test_bad: { name: 'ช่องผิด', type: 'eq', slot: 'tail', hp: 999 },
};
Object.assign(W.CFG.items, TEST_ITEMS); // เซิร์ฟเวอร์ใช้ CFG ชุดเดียวกัน (โหลดก่อน server.js)
const { createServer } = require('../server/server.js');

// ---- ไฟล์เกม: ทะเบียนว่าง + ช่องครบ ----
const G = fs.readFileSync(path.join(__dirname, '..', 'game/index.html'), 'utf8');
rec('ทะเบียนลักษณะในเกมยังว่าง (ยังไม่ใส่ภาพที่ไม่ได้อนุมัติ)', G.includes('const COS={costume:{},wings:{},head:{}};/*COS*/'));
rec('ช่องอุปกรณ์ 6 ช่อง (เดิม 3 + ชุด ปีก เครื่องประดับหัว)', JSON.stringify(W.CFG.eqSlots) === JSON.stringify(['weapon', 'armor', 'acc', 'costume', 'wings', 'head']));
rec('ไม่มีไอเทมแต่งกายในเกม (ร้าน/ดรอป) จนกว่าภาพผ่าน', !Object.entries(require('../shared/world.js').CFG.items).some(([k, it]) => !TEST_ITEMS[k] && it.cos));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-cos-'));
  const srv = createServer({ dbFile: path.join(dir, 'cos.db'), quiet: true, saveEverySec: 2, admins: ['cos_a'] });
  const port = await srv.listen(0);
  const browser = await chromium.launch(); const errors = [];
  const join = async (dev, acc, cname) => {
    const page = await (await browser.newContext({ ...devices[dev] })).newPage(); page.on('pageerror', e => errors.push(acc + ': ' + e.message));
    await page.goto('http://127.0.0.1:' + port + '/'); await page.waitForSelector('#net:not([hidden])', { timeout: 10000 });
    await page.fill('#netn', acc); await page.fill('#netp', 'secret123'); await page.click('#netreg');
    await page.waitForSelector('#cstart #nmin', { timeout: 15000 }); await page.fill('#cstart #nmin', cname); await page.click('#cstart #nmgo');
    await page.waitForSelector('#cstart button[aria-label="อาชีพ นักสู้"]', { timeout: 8000 }); await page.click('#cstart button[aria-label="อาชีพ นักสู้"]'); await page.click('#cstart [data-g="m"]'); await page.click('#csgo');
    await page.waitForSelector('#atgo', { timeout: 8000 }); await page.click('#atgo');
    await page.waitForFunction(() => HLNET.state === 'online' && HL.Z, null, { timeout: 20000 });
    // ไอเทมทดสอบฝั่งเครื่องผู้เล่น (ชื่อ/ช่อง) + ลักษณะทดสอบ (วาดด้วยโค้ด)
    await page.evaluate(items => { Object.assign(HL.CFG.items, items);
      const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c.toDataURL(); };
      HL.COS.costume.t_cos = { cloth: [96, 108, 132], clothHi: [176, 188, 210], acc: [232, 182, 64], metal: [250, 214, 110], light: 0 };
      HL.COS.wings.t_wing = { kind: 'wing1', src: mk(32, 32, k => { k.fillStyle = '#ff00ff'; k.fillRect(2, 4, 28, 24); }), cs: 32, nf: 1 };
      HL.COS.head.t_head = { src: mk(20, 12, k => { k.fillStyle = '#00ffff'; k.fillRect(0, 0, 20, 12); }), w: 30 }; }, TEST_ITEMS);
    return page;
  };
  const A = await join('Pixel 7', 'Cos_A', 'CosA');
  const B = await join('iPhone 13', 'Cos_B', 'CosB');
  await sleep(800);
  const me = p => p.evaluate(() => ({ atk: HLNET.me.atk, def: HLNET.me.def, maxHp: HLNET.me.maxHp, spd: (HLNET.bon || {}).spd || 0, eq: Object.assign({}, HLNET.eq), bag: HLNET.bag.map(s => s.id) }));
  const give = async id => { await A.evaluate(id => HLNET.send({ t: 'adm', op: 'item', id, n: 1 }), id); await A.waitForFunction(id => HLNET.bag.some(s => s.id === id), id, { timeout: 5000 }); };
  const equip = async id => { await A.evaluate(id => HLNET.send({ t: 'inv', op: 'equip', slot: HLNET.bag.findIndex(s => s.id === id) }), id); await sleep(600); };
  for (const id of Object.keys(TEST_ITEMS)) await give(id);
  const s0 = await me(A);
  rec('ตัวละครเดิม/ใหม่มีช่องแต่งกายว่างครบ', ['costume', 'wings', 'head'].every(k => k in s0.eq && s0.eq[k] === null), JSON.stringify(s0.eq));
  await equip('test_cos'); const s1 = await me(A);
  rec('ใส่ชุด → DEF +3 · HP สูงสุด +30 (คิดฝั่งเซิร์ฟเวอร์)', s1.eq.costume === 'test_cos' && s1.def - s0.def === 3 && s1.maxHp - s0.maxHp === 30, JSON.stringify([s0.def, s1.def, s0.maxHp, s1.maxHp]));
  await equip('test_wing'); const s2 = await me(A);
  rec('ใส่ปีก → ความเร็ว +5%', s2.eq.wings === 'test_wing' && Math.abs(s2.spd - s1.spd - .05) < 1e-9, JSON.stringify([s1.spd, s2.spd]));
  await equip('test_head'); const s3 = await me(A);
  rec('ใส่เครื่องประดับหัว → HP สูงสุด +10', s3.eq.head === 'test_head' && s3.maxHp - s2.maxHp === 10);
  const deny = await A.evaluate(async () => { let r = null; const ws = HLNET.ws, f = e => { try { const m = JSON.parse(e.data); if (m.t === 'deny' && m.k === 'inv') r = m.r; } catch (x) {} }; ws.addEventListener('message', f);
    HLNET.send({ t: 'inv', op: 'equip', slot: HLNET.bag.findIndex(s => s.id === 'test_bad') }); await new Promise(r => setTimeout(r, 600)); ws.removeEventListener('message', f); return r; });
  const s4 = await me(A);
  rec('ไอเทมช่องที่ไม่มีในระบบถูกปฏิเสธ (bad-slot) ค่าพลังไม่เปลี่ยน', deny === 'bad-slot' && s4.maxHp === s3.maxHp && !('tail' in s4.eq), deny);
  // กระเป๋า: แสดง 6 ช่อง ชื่อไทย
  await A.click('#bagb'); await A.waitForSelector('#bag:not([hidden])', { timeout: 5000 });
  const ui = await A.evaluate(() => [...document.querySelectorAll('#bag .eqs [data-eq]')].map(b => b.dataset.eq + ':' + b.querySelector('small').textContent + ':' + b.textContent.replace(b.querySelector('small').textContent, '')));
  rec('กระเป๋าแสดงช่องอุปกรณ์ 6 ช่อง รวม ชุดแต่งกาย/ปีก/เครื่องประดับหัว พร้อมของที่ใส่', ui.length === 6 && ui.some(t => t.startsWith('wings:ปีก:ปีกทดสอบ')) && ui.some(t => t.startsWith('costume:ชุดแต่งกาย:ชุดทดสอบ')), ui.join(' | '));
  await A.screenshot({ path: path.join(__dirname, '..', 'docs/evidence/cosmetics_r112_bag.png') });
  await A.click('#bag h3 button');
  // ผู้เล่นอื่นเห็น
  const seen = async () => B.evaluate(() => { const o = HLNET.others.find(o => o.name === 'Cos_A'); return o && o.look && o.look.cos ? Object.assign({}, o.look.cos) : null; });
  let c1 = null; for (let i = 0; i < 20 && !(c1 && c1.wings); i++) { await sleep(250); c1 = await seen(); }
  rec('ผู้เล่นอื่นได้รับลักษณะแต่งกายของเรา (ชุด/ปีก/หัว)', c1 && c1.costume === 't_cos' && c1.wings === 't_wing' && c1.head === 't_head', JSON.stringify(c1));
  await A.evaluate(() => HLNET.send({ t: 'inv', op: 'unequip', slot: 'wings' })); await sleep(700); const s5 = await me(A);
  let c2 = null; for (let i = 0; i < 20; i++) { await sleep(250); c2 = await seen(); if (c2 && c2.wings === null) break; }
  rec('ถอดปีก → ความเร็วกลับเท่าเดิม และผู้เล่นอื่นเห็นปีกหายไป', s5.eq.wings === null && Math.abs(s5.spd - s1.spd) < 1e-9 && c2 && c2.wings === null, JSON.stringify([s5.spd, c2]));
  await equip('test_wing');
  // การวาด: ชั้นแต่งกาย (วาดลงผืนแยก)
  await A.evaluate(async () => { const c = document.createElement('canvas').getContext('2d'); for (let i = 0; i < 2; i++) { HL.drawCos(c, { wings: 't_wing', head: 't_head' }, 50, 90, 'N', 'after', null); await new Promise(r => setTimeout(r, 300)); } }); // โหลดภาพทดสอบก่อน
  const draw = await A.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 200; const K = c.getContext('2d');
    const n = () => { const a = K.getImageData(0, 0, 200, 200).data; let mag = 0, cy = 0; for (let i = 0; i < a.length; i += 4) { if (a[i] > 200 && a[i + 1] < 60 && a[i + 2] > 200) mag++; if (a[i] < 60 && a[i + 1] > 200 && a[i + 2] > 200) cy++; } return [mag, cy]; };
    const out = {}; HL.drawCos(K, {}, 100, 170, 'S', 'before', null); HL.drawCos(K, {}, 100, 170, 'S', 'after', null); out.empty = n();
    HL.drawCos(K, { wings: 't_wing', head: 't_head' }, 100, 170, 'S', 'before', null); out.sBefore = n();
    K.clearRect(0, 0, 200, 200); HL.drawCos(K, { wings: 't_wing', head: 't_head' }, 100, 170, 'N', 'before', null); out.nBefore = n();
    HL.drawCos(K, { wings: 't_wing', head: 't_head' }, 100, 170, 'N', 'after', null); out.nAfter = n();
    K.clearRect(0, 0, 200, 200); HL.drawCos(K, { wings: 'unknown', head: 'unknown' }, 100, 170, 'S', 'before', null); HL.drawCos(K, { wings: 'unknown', head: 'unknown' }, 100, 170, 'S', 'after', null); out.unknown = n();
    return out; });
  rec('ไม่มีของแต่งกาย → ไม่วาดอะไรเพิ่ม', draw.empty[0] === 0 && draw.empty[1] === 0, JSON.stringify(draw.empty));
  rec('ปีก: หันหน้าวาดก่อนตัว (อยู่หลังตัว) · หันหลังวาดหลังตัว (ทับตัว)', draw.sBefore[0] > 100 && draw.nBefore[0] === 0 && draw.nAfter[0] > 100, JSON.stringify(draw));
  rec('เครื่องประดับหัววาดหลังตัว (อยู่บนหัว)', draw.sBefore[1] === 0 && draw.nAfter[1] > 50, JSON.stringify(draw));
  rec('รหัสลักษณะที่ไม่มีในทะเบียน → ไม่วาด ไม่ error', draw.unknown[0] === 0 && draw.unknown[1] === 0);
  // ชุด: ทาสีผ้าใหม่ คงผิว/ตา
  const cs = await A.evaluate(async () => { const im = new Image(); im.src = 'sprites/pcl_fighter_m.webp'; await im.decode();
    const out = HL.costumeSheet(im, HL.COS.costume.t_cos, 96, 124), g = c => { const k = document.createElement('canvas'); k.width = 384; k.height = 496; const x = k.getContext('2d'); x.drawImage(c, 0, 0); return x.getImageData(0, 0, 384, 496).data; };
    const a = g(im), b = g(out); let skin = 0, skinCh = 0, cloth = 0, clothCh = 0, eye = 0, eyeCh = 0;
    for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 200) continue; const r = a[i], gg = a[i + 1], bb = a[i + 2], L = .3 * r + .59 * gg + .11 * bb, y = (i / 4 / 384 | 0) % 124, ch = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30;
      if (r > 200 && gg > 150 && bb > 120 && r > bb) { skin++; skinCh += ch; } else if (y >= 64 && L < 70 && L > 25 && Math.max(r, gg, bb) - Math.min(r, gg, bb) < 40) { cloth++; clothCh += ch; } else if ((i / 4 / 384 | 0) < 124 && (i / 4 % 96) >= 34 && (i / 4 % 96) < 62 && y >= 50 && y < 62 && r > 180 && gg < 110) { eye++; eyeCh += ch; } } // ตา: เฉพาะแถวหันหน้า กลางหน้า
    return { skin, skinCh, cloth, clothCh, eye, eyeCh }; });
  rec('ชุด: ผ้าเปลี่ยนสี ≥ 80% · ผิวเปลี่ยน ≤ 5% · ตาเปลี่ยน ≤ 20%', cs.clothCh / cs.cloth >= .8 && cs.skinCh / cs.skin <= .05 && cs.eyeCh / Math.max(1, cs.eye) <= .2, JSON.stringify(cs));
  // ภาพในเกมจริง: ตัวเราใส่ครบ + ผู้เล่นอื่น (B มอง A)
  const own = await A.evaluate(() => { const b = HL.classBody(HL.curCls ? HL.curCls() : 'นักสู้', HL.PS.look); return b ? b.tagName : null; });
  const other = await B.evaluate(() => { const o = HLNET.others.find(o => o.name === 'Cos_A'); const b = o && HL.classBody(o.look.cls, o.look); return b ? b.tagName : null; });
  rec('ภาพตัวละครใส่ชุดแล้ว: ตัวเราและที่ผู้เล่นอื่นเห็นเป็นภาพทาสีใหม่ (CANVAS ไม่ใช่ภาพต้นฉบับ IMG)', own === 'CANVAS' && other === 'CANVAS', own + ' / ' + other);
  await B.evaluate(() => { const o = HLNET.others.find(o => o.name === 'Cos_A'); if (o) HL.enterZone(HL.Z.id, o.x + 40, o.y); }); await sleep(1500);
  await B.screenshot({ path: path.join(__dirname, '..', 'docs/evidence/cosmetics_r112_other.png') });
  await B.evaluate(() => HLNET.send({ t: 'warp', zone: 'field2' })); await B.waitForFunction(() => HL.Z.id === 'field2', null, { timeout: 8000 }); await sleep(800); // B ไปที่อื่นก่อน (เกิดจุดเดียวกัน ภาพจะทับกัน)
  await A.screenshot({ path: path.join(__dirname, '..', 'docs/evidence/cosmetics_r112_self.png') });
  rec('ไม่มีข้อผิดพลาดในหน้าเว็บ', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); await srv.close();
  const n = results.filter(Boolean).length; console.log('สรุป: ' + n + '/' + results.length + ' ผ่าน'); process.exit(n === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
