// ทดสอบระบบแต่งกาย Modular (V2-R113): ช่องชุด/ปีก/เครื่องประดับหัว · ค่าพลัง · ผู้เล่นอื่นเห็น · การวาด
// ของจริงที่อนุมัติ (V2-R115) + ไอเทม/ลักษณะทดสอบที่ลงทะเบียนเองตอนรัน (ภาพทดสอบวาดด้วยโค้ด ไม่ใช่ภาพจริง)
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
  test_bad: { name: 'ช่องผิด', type: 'eq', slot: 'no_such_slot', hp: 999 },
};
Object.assign(W.CFG.items, TEST_ITEMS); // เซิร์ฟเวอร์ใช้ CFG ชุดเดียวกัน (โหลดก่อน server.js)
const { createServer } = require('../server/server.js');

// ---- ไฟล์เกม: ทะเบียนว่าง + ช่องครบ ----
const G = fs.readFileSync(path.join(__dirname, '..', 'game/index.html'), 'utf8');
const REAL = Object.entries(W.CFG.items).filter(([k, it]) => !TEST_ITEMS[k] && it.cos);
rec('ของแต่งกายที่อนุมัติแล้ว: ปีก 4 · มงกุฎ 3 · ชุด 3 (V2-R115)', REAL.filter(([, it]) => it.slot === 'wings').length === 4 && REAL.filter(([, it]) => it.slot === 'head').length === 3 && REAL.filter(([, it]) => it.slot === 'costume').length === 3, REAL.map(([k]) => k).join(','));
rec('ไฟล์ภาพของแต่งกายมีครบในเกม (sprites/cos)', ['wing_white', 'crown', 'glow_1_3', 'glow_3_5', 'glow_6_4'].every(f => fs.existsSync(path.join(__dirname, '..', 'game/sprites/cos_' + f + '.webp'))));
rec('ช่องแต่งกาย ชุด/ปีก/เครื่องประดับหัว อยู่ในช่องอุปกรณ์', ['costume', 'wings', 'head'].every(k => W.CFG.eqSlots.includes(k)));
{ const prem = REAL.filter(([, it]) => it.premium).map(([k]) => k), J = JSON.stringify([W.CFG.drops, W.CFG.shops || null, W.CFG.npcs || null]);
  rec('ของเติมเงิน (premium) ไม่อยู่ในดรอป/ร้านค้า · ปีกนกขาวได้จากกิจกรรมเปิดเซิร์ฟเวอร์เท่านั้น', prem.length === 9 && prem.every(k => !J.includes("'" + k + "'") && !J.includes('"' + k + '"')) && !W.CFG.items.wing_white.premium && W.CFG.events[0].items[0][0] === 'wing_white', prem.join(',')); }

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
  const evBag = await A.evaluate(() => [HLNET.eq.wings, HLNET.bag.filter(s => s.id === 'wing_white').length]);
  rec('กิจกรรมเปิดเซิร์ฟเวอร์: ตัวละครใหม่ได้ปีกนกขาวใส่ในช่องปีกเลย (กระเป๋าไม่เปลี่ยน)', evBag[0] === 'wing_white' && evBag[1] === 0, JSON.stringify(evBag));
  await A.reload(); await A.waitForFunction(() => window.HLNET && HLNET.state === 'online' && HLNET.bag && HLNET.bag.length, null, { timeout: 20000 }); await sleep(800);
  await A.evaluate(items => { Object.assign(HL.CFG.items, items); const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c.toDataURL(); };
    HL.COS.costume.t_cos = { cloth: [96, 108, 132], clothHi: [176, 188, 210], acc: [232, 182, 64], metal: [250, 214, 110], light: 0 };
    HL.COS.wings.t_wing = { kind: 'wing1', src: mk(32, 32, k => { k.fillStyle = '#ff00ff'; k.fillRect(2, 4, 28, 24); }), cs: 32, nf: 1 };
    HL.COS.head.t_head = { src: mk(20, 12, k => { k.fillStyle = '#00ffff'; k.fillRect(0, 0, 20, 12); }), w: 30 }; }, TEST_ITEMS);
  const evBag2 = await A.evaluate(() => [HLNET.eq.wings, HLNET.bag.filter(s => s.id === 'wing_white').length]);
  rec('เข้าเกมใหม่ (โหลดหน้าใหม่) ไม่ได้ปีกซ้ำ', evBag2[0] === 'wing_white' && evBag2[1] === 0, JSON.stringify(evBag2));
  await A.evaluate(() => HLNET.send({ t: 'inv', op: 'unequip', slot: 'wings' })); await sleep(700); // ถอดออกก่อน (ทดสอบค่าพลังจากศูนย์)
  for (const id of Object.keys(TEST_ITEMS)) await give(id);
  const s0 = await me(A);
  rec('มีช่องแต่งกายครบ (ถอดปีกแล้ว ว่างทุกช่อง)', ['costume', 'wings', 'head'].every(k => k in s0.eq && s0.eq[k] === null), JSON.stringify(s0.eq));
  await equip('test_cos'); const s1 = await me(A);
  rec('ใส่ชุด → DEF +3 · HP สูงสุด +30 (คิดฝั่งเซิร์ฟเวอร์)', s1.eq.costume === 'test_cos' && s1.def - s0.def === 3 && s1.maxHp - s0.maxHp === 30, JSON.stringify([s0.def, s1.def, s0.maxHp, s1.maxHp]));
  await equip('test_wing'); const s2 = await me(A);
  rec('ใส่ปีก → ความเร็ว +5%', s2.eq.wings === 'test_wing' && Math.abs(s2.spd - s1.spd - .05) < 1e-9, JSON.stringify([s1.spd, s2.spd]));
  await equip('test_head'); const s3 = await me(A);
  rec('ใส่เครื่องประดับหัว → HP สูงสุด +10', s3.eq.head === 'test_head' && s3.maxHp - s2.maxHp === 10);
  const deny = await A.evaluate(async () => { let r = null; const ws = HLNET.ws, f = e => { try { const m = JSON.parse(e.data); if (m.t === 'deny' && m.k === 'inv') r = m.r; } catch (x) {} }; ws.addEventListener('message', f);
    HLNET.send({ t: 'inv', op: 'equip', slot: HLNET.bag.findIndex(s => s.id === 'test_bad') }); await new Promise(r => setTimeout(r, 600)); ws.removeEventListener('message', f); return r; });
  const s4 = await me(A);
  rec('ไอเทมช่องที่ไม่มีในระบบถูกปฏิเสธ (bad-slot) ค่าพลังไม่เปลี่ยน', deny === 'bad-slot' && s4.maxHp === s3.maxHp && !('no_such_slot' in s4.eq), deny);
  // กระเป๋า: แสดง 6 ช่อง ชื่อไทย
  await A.click('#bagb'); await A.waitForSelector('#bag:not([hidden])', { timeout: 5000 });
  await A.click('#bag .eqt button:nth-child(3)'); await sleep(200); // แท็บแต่งกาย (V2-R118)
  const ui = await A.evaluate(() => [...document.querySelectorAll('#bag .eqs [data-eq]')].map(b => b.dataset.eq + ':' + b.querySelector('small').textContent + ':' + b.textContent.replace(b.querySelector('small').textContent, '')));
  rec('แท็บแต่งกายแสดงช่อง ชุดแต่งกาย/ปีก/เครื่องประดับหัว พร้อมของที่ใส่', ui.length === 6 && ui.some(t => t.startsWith('wings:ปีก:ปีกทดสอบ')) && ui.some(t => t.startsWith('costume:ชุดแต่งกาย:ชุดทดสอบ')), ui.join(' | '));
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
  // แสดง/ซ่อน (V2-R115)
  let c3 = null; for (let i = 0; i < 20 && !(c3 && c3.wings); i++) { await sleep(250); c3 = await seen(); }
  await A.click('#bagb'); await A.waitForSelector('#bag .cosv', { timeout: 5000 });
  const btns = await A.evaluate(() => [...document.querySelectorAll('#bag .cosv button')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')));
  rec('กระเป๋ามีสวิตช์แสดง/ซ่อน 3 ปุ่ม (ปีก · เครื่องประดับหัวของเรา · ของผู้เล่นอื่น) เปิดอยู่', btns.length === 3 && btns.every(t => t.endsWith(':true')), btns.join(' | '));
  const sBefore = await me(A);
  await A.click('#bag .cosv button:nth-child(1)'); await sleep(800);
  let c4 = null; for (let i = 0; i < 20; i++) { await sleep(250); c4 = await seen(); if (c4 && c4.wings === null) break; }
  const sHid = await me(A), myW = await A.evaluate(() => HL.myCos().wings), btn1 = await A.evaluate(() => document.querySelector('#bag .cosv button').getAttribute('aria-pressed'));
  rec('ซ่อนปีกของเรา → ตัวเราและผู้เล่นอื่นไม่เห็นปีก · ยังใส่อยู่ · ความเร็วยังได้', c4 && c4.wings === null && c4.costume === 't_cos' && myW === null && sHid.eq.wings === 'test_wing' && Math.abs(sHid.spd - sBefore.spd) < 1e-9 && btn1 === 'false', JSON.stringify([c4, myW, sHid.spd, btn1]));
  await A.click('#bag .cosv button:nth-child(1)'); await sleep(800);
  let c5 = null; for (let i = 0; i < 20; i++) { await sleep(250); c5 = await seen(); if (c5 && c5.wings) break; }
  rec('แสดงปีกอีกครั้ง → กลับมาเห็น', c5 && c5.wings === 't_wing' && (await A.evaluate(() => HL.myCos().wings)) === 't_wing');
  await A.click('#bag h3 button');
  await B.evaluate(() => { try { localStorage.setItem('hl_cosOthers', '0'); } catch (e) {} });
  const offB = await B.evaluate(() => { const o = HLNET.others.find(o => o.name === 'Cos_A'); const b = o && HL.classBody(o.look.cls, o.look); return { on: HL.cosOthersOn(), tag: b && b.tagName }; });
  await B.evaluate(() => { try { localStorage.removeItem('hl_cosOthers'); } catch (e) {} });
  rec('ปิด "ของผู้เล่นอื่น" ในเครื่อง B → B เห็น A เป็นชุดปกติ (ไม่กระทบเครื่องอื่น)', offB.on === false && offB.tag === 'IMG', JSON.stringify(offB));
  // ภาพจริงที่อนุมัติ: โหลดได้และวาดได้
  const real = await A.evaluate(async () => { const c = document.createElement('canvas'); c.width = 240; c.height = 200; const K = c.getContext('2d'); const cnt = () => { const a = K.getImageData(0, 0, 240, 200).data; let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 30) n++; return n; };
    const out = {}; for (const [k, cos, ph, dir] of [['white', { wings: 'white' }, 'before', 'S'], ['glow_gold', { wings: 'glow_gold' }, 'before', 'S'], ['crown_ruby', { head: 'crown_ruby' }, 'after', 'S']]) {
      for (let i = 0; i < 16; i++) { K.clearRect(0, 0, 240, 200); HL.drawCos(K, cos, 120, 180, dir, ph, null); if (i > 2 && cnt() > 0) break; await new Promise(r => setTimeout(r, 250)); } out[k] = cnt(); } /* เกมวาดทุกเฟรม — ปีกแสงสลับ 3 ภาพ รอให้โหลดครบ */ return out; });
  rec('ภาพจริง: ปีกนกขาว · ปีกแสงทอง · มงกุฎทับทิม โหลดและวาดได้', real.white > 100 && real.glow_gold > 200 && real.crown_ruby > 40, JSON.stringify(real));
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
  // ภาพในเกมจริง: ใส่ของจริงที่อนุมัติ (ปีกนกขาวจากกิจกรรม + มงกุฎทับทิม + ชุดเกราะเงิน) แทนของทดสอบ
  for (const id of ['crown_ruby', 'cos_knight']) await give(id);
  for (const id of ['wing_white', 'crown_ruby', 'cos_knight']) await equip(id);
  const eqReal = (await me(A)).eq; rec('ใส่ของจริง: ปีกนกขาว · มงกุฎทับทิม · ชุดเกราะเงินนักรบ', eqReal.wings === 'wing_white' && eqReal.head === 'crown_ruby' && eqReal.costume === 'cos_knight', JSON.stringify(eqReal));
  await sleep(1500);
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
