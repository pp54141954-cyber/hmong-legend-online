// ทดสอบอาวุธประจำสาย V2 ที่นำเข้าเกมแล้ว (V2-R122 · ลองใส่อาวุธที่ออกแบบ)
// ส่วนที่ 1: ข้อมูลในเกมตรงกับร่าง CSV · ไอคอนมีจริง · อาวุธเดิมไม่เปลี่ยน
// ส่วนที่ 2: กฎเซิร์ฟเวอร์ — สวมตามอาชีพและเลเวล · ซื้อที่ร้านหมู่บ้านระดับ 1–2
// ส่วนที่ 3: เบราว์เซอร์ — ทุกชิ้น V2 มีไอคอนแสดงได้ และหน้าเกมไม่มีข้อผิดพลาด
// รัน: NODE_PATH=/opt/node-tools/node_modules node tools/weapon-v2-test.js
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { execFileSync } = require('child_process');
const { createSim } = require('../server/sim.js');
const W = require('../shared/world.js');

const C = W.CFG;
const root = path.join(__dirname, '..');
const gameFile = path.join(root, 'game/index.html');
const results = [];
const rec = (name, pass, detail) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };

// ---------- ส่วนที่ 1: ข้อมูล ----------
const csv = fs.readFileSync(path.join(root, 'data/weapon_lines_v2_draft.csv'), 'utf8').replace(/\r/g, '').trim().split('\n');
const head = csv[0].split(',');
const rows = csv.slice(1).map(l => Object.fromEntries(head.map((h, i) => [h, l.split(',')[i]])));
const v2 = Object.keys(C.items).filter(k => C.items[k].line);

rec('ร่าง CSV มี 168 แถว (24 สาย × 7 ระดับ)', rows.length === 168, 'ได้ ' + rows.length);
rec('เกมมีอาวุธ V2 ครบ 168 ชิ้น และทุกชิ้นมาจากร่าง', v2.length === 168 && rows.every(r => C.items[r.item_key] && C.items[r.item_key].line === r.line_no), 'พบ ' + v2.length);

{
  const bad = [];
  for (const r of rows) {
    const it = C.items[r.item_key];
    const want = { name: r.item_th, type: 'eq', slot: 'weapon', cls: r.class_game, atk: +r.atk, reqLv: +r.req_lv, tier: +r.tier_no, line: r.line_no };
    for (const k of Object.keys(want)) if (!it || it[k] !== want[k]) bad.push(r.item_key + '.' + k + ' ' + (it ? it[k] : 'ไม่มี') + ' ≠ ' + want[k]);
    if (!it || !/^(sword|bow|daggers|fists|staff|leafstaff|shield)_(wood|iron|silver|hmong)$/.test(it.ico)) bad.push(r.item_key + '.ico ' + (it && it.ico));
  }
  rec('ค่าทุกชิ้นตรงกับร่าง (ชื่อ อาชีพ ATK Lv ระดับ สาย ไอคอน)', bad.length === 0, bad.slice(0, 4).join(', '));
}

{
  const art = new Set([...fs.readFileSync(gameFile, 'utf8').matchAll(/"([a-z_]+)":"data:image/g)].map(m => m[1]));
  const noArt = v2.filter(k => !art.has(C.items[k].ico));
  rec('ไอคอนของทุกชิ้น V2 มีอยู่จริงในเกม (ITEM_ART)', noArt.length === 0, noArt.slice(0, 4).join(', '));
}

rec('หอก ขวาน ทวน ยังไม่มีไอคอน → ใช้ปลอกมือเดิมของนักสู้ (ตามที่ระบุในร่าง)', ['L22', 'L23', 'L24'].every(l => C.items[l + '_T1'].ico === 'fists_wood' && C.items[l + '_T7'].ico === 'fists_hmong'));
rec('อาวุธเดิมยังครบ 32 ชิ้น ไม่มีเงื่อนไขเลเวล และค่า ATK เดิม', Object.values(C.items).filter(i => i.slot === 'weapon' && !i.line).length === 32 && !C.items.sword_hmong.reqLv && C.items.sword_hmong.atk === 24 && C.items.sword_wood.atk === 4);

{
  let ok = true, msg = '';
  try { msg = execFileSync(process.execPath, [path.join(__dirname, 'gen_weapon_v2.js'), '--check'], { encoding: 'utf8' }).trim(); }
  catch (e) { ok = false; msg = String(e.stderr || e.message).trim(); }
  rec('เกมตรงกับร่างที่สร้างโดย tools/gen_weapon_v2.js (--check)', ok, msg);
}

{
  const need = t => rows.filter(r => r.tier_no === t).map(r => r.item_key);
  const res = ['shop1', 'shop2'].map(id => {
    const sh = C.npcs.find(n => n.id === id).shop;
    const t1 = need('1').every(k => sh.some(([x, p]) => x === k && p === 50));
    const t2 = need('2').every(k => sh.some(([x, p]) => x === k && p === 150));
    const hi = sh.some(([x]) => C.items[x].line && +C.items[x].tier > 2);
    return { id, pass: t1 && t2 && !hi, n: sh.filter(([x]) => C.items[x].line).length };
  });
  rec('ร้านหมู่บ้านทั้งสองขายอาวุธ V2 ระดับ 1 (50 เงิน) และระดับ 2 (150 เงิน) ครบ ไม่มีระดับ 3 ขึ้นไป',
    res.every(r => r.pass), res.map(r => r.id + ' ' + r.n + ' ชิ้น').join(', '));
}

// ---------- ส่วนที่ 2: กฎเซิร์ฟเวอร์ ----------
const PX = 752, PY = 464; // ทางเดินนอกเขตปลอดภัยของหมู่บ้าน (เหมือน sim-test)
const mkP = (cls, lv, id, x = PX, y = PY, zone = 'village') => ({ id, personal: [], c: { zone, x, y, dir: 'S', lv, exp: 0, job: 1, jexp: 0, bag: [], eq: {}, gold: 0, starter: 1, cls } });
const idxOf = (p, id) => p.c.bag.findIndex(s => s.id === id);

{
  const sim = createSim({ rand: () => .5 });
  const a = mkP('นักดาบ', 1, 1); sim.addPlayer(a);
  for (const id of ['L01_T1', 'L01_T2', 'L07_T1', 'L01_T7']) sim.addItem(a, id, 1);
  const a0 = a.atk;
  rec('สวม L01_T1 (ดาบภูเขา ธรรมดา) ได้ที่ Lv 1 และ ATK +4', sim.inv(a, 'equip', idxOf(a, 'L01_T1'), 100) === 'ok' && a.c.eq.weapon === 'L01_T1' && a.atk - a0 === 4, 'ATK ' + a0 + '→' + a.atk);
  rec('สวม L01_T2 ที่ Lv 1 ไม่ได้ (ต้องการ Lv 10) และของยังอยู่ในกระเป๋า', sim.inv(a, 'equip', idxOf(a, 'L01_T2'), 100) === 'low-lv' && a.c.eq.weapon === 'L01_T1' && idxOf(a, 'L01_T2') >= 0);
  rec('สวมอาวุธนักฆ่าให้นักดาบไม่ได้ (wrong-class)', sim.inv(a, 'equip', idxOf(a, 'L07_T1'), 100) === 'wrong-class');
  rec('ระดับ 60 ของ L01_T7 ที่ Lv 50 ยังสวมไม่ได้', (a.c.lv = 50, sim.stats(a), sim.inv(a, 'equip', idxOf(a, 'L01_T7'), 100) === 'low-lv'));
  a.c.lv = 10; sim.stats(a);
  const a1 = a.atk;
  rec('ถึง Lv 10 สวม L01_T2 ได้ และอาวุธเดิม L01_T1 กลับเข้ากระเป๋า (ATK +6 = 10 − 4)', sim.inv(a, 'equip', idxOf(a, 'L01_T2'), 100) === 'ok' && a.c.eq.weapon === 'L01_T2' && idxOf(a, 'L01_T1') >= 0 && a.atk - a1 === 6, 'ATK ' + a1 + '→' + a.atk);
  a.c.lv = 60; sim.stats(a);
  rec('ถึง Lv 60 สวม L01_T7 ได้ (ATK 60)', sim.inv(a, 'equip', idxOf(a, 'L01_T7'), 100) === 'ok' && a.c.eq.weapon === 'L01_T7');
}

{
  const sim = createSim({ rand: () => .5 });
  const m = mkP('ผู้รักษา', 1, 2); sim.addPlayer(m);
  sim.addItem(m, 'L19_T1', 1); sim.addItem(m, 'L19_T2', 1);
  rec('ผู้รักษา: สวม L19_T1 (ไม้เท้าใบไม้ ธรรมดา) ที่ Lv 1 ได้ และ L19_T2 ยังไม่ได้', sim.inv(m, 'equip', idxOf(m, 'L19_T1'), 100) === 'ok' && sim.inv(m, 'equip', idxOf(m, 'L19_T2'), 100) === 'low-lv');
  const s = createSim({ rand: () => .5 });
  const sw = mkP('นักดาบ', 1, 3); s.addPlayer(sw);
  s.addItem(sw, 'sword_wood', 1);
  rec('อาวุธเดิม sword_wood ยังสวมที่ Lv 1 ได้เหมือนเดิม', s.inv(sw, 'equip', idxOf(sw, 'sword_wood'), 100) === 'ok' && sw.c.eq.weapon === 'sword_wood');
}

{
  const sim = createSim({ rand: () => .5 });
  const npc = C.npcs.find(n => n.id === 'shop1');
  const b = mkP('นักดาบ', 1, 4, npc.tx * W.T, npc.ty * W.T); b.c.gold = 1000; sim.addPlayer(b);
  rec('ซื้อ L01_T2 ที่ร้านหมู่บ้านได้ที่ Lv 1 (ราคา 150 หักเงินถูกต้อง)', sim.buy(b, 'shop1', 'L01_T2', 1) === 'ok' && b.c.gold === 850);
  rec('ซื้อ L01_T1 สองชิ้นได้ และเข้ากระเป๋าสองช่อง', sim.buy(b, 'shop1', 'L01_T1', 2) === 'ok' && b.c.bag.filter(s => s.id === 'L01_T1').length === 2 && b.c.gold === 750);
  rec('ซื้ออาชีพอื่นไม่ได้ (wrong-class)', sim.buy(b, 'shop1', 'L07_T1', 1) === 'wrong-class');
  rec('ระดับ 3 ที่ร้านไม่ขาย (invalid)', sim.buy(b, 'shop1', 'L01_T3', 1) === 'invalid');
  const npc2 = C.npcs.find(n => n.id === 'shop2');
  const c = mkP('นักสู้', 1, 5, npc2.tx * W.T, npc2.ty * W.T, npc2.zone); c.c.gold = 300; sim.addPlayer(c);
  rec('ร้านหมู่บ้านที่สอง (village2) ก็ขาย L24_T1 (ทวนอาคม) ราคา 50', sim.buy(c, 'shop2', 'L24_T1', 1) === 'ok' && c.c.gold === 250);
}

// ---------- ส่วนที่ 3: เบราว์เซอร์ ----------
async function browserPart() {
  let chromium;
  try { ({ chromium } = require('playwright')); }
  catch (e) { rec('เบราว์เซอร์: โหลด playwright ไม่ได้ (ตั้ง NODE_PATH=/opt/node-tools/node_modules)', false, e.message); return; }
  const srv = http.createServer((q, r) => {
    const m = /^\/(maps|sprites)\/([a-z0-9_]+\.webp)$/.exec(q.url.split('?')[0]) || /^\/(icons)\/([a-z0-9_]+\.png)$/.exec(q.url.split('?')[0]);
    if (m) { const f = path.join(path.dirname(gameFile), m[1], m[2]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', m[2].endsWith('.png') ? 'image/png' : 'image/webp'); return fs.createReadStream(f).pipe(r); }
    r.setHeader('content-type', 'text/html; charset=utf-8'); fs.createReadStream(gameFile).pipe(r);
  }).listen(0);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.HL && typeof window.HL.itemIcon === 'function', null, { timeout: 15000 }).catch(() => {});
    const res = await page.evaluate(ids => ids.map(id => { const u = window.HL.itemIcon(id); return [id, typeof u === 'string' && u.startsWith('data:image/png')]; }), v2);
    const miss = res.filter(([, ok]) => !ok).map(([id]) => id);
    rec('เบราว์เซอร์: ทุกชิ้น V2 แสดงไอคอนได้ (168 ชิ้น)', miss.length === 0, miss.slice(0, 4).join(', ') || 'ครบ');
    const same = await page.evaluate(() => window.HL.itemIcon('L01_T1') === window.HL.itemIcon('sword_wood'));
    rec('เบราว์เซอร์: L01_T1 ใช้ไอคอนดาบไม้ (ระดับ 1 = ไม้)', same);
    rec('เบราว์เซอร์: หน้าเกมโหลดโดยไม่มีข้อผิดพลาดของสคริปต์', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    srv.close();
  }
}

(async () => {
  await browserPart();
  const pass = results.filter(Boolean).length;
  console.log('\nผล: ' + pass + '/' + results.length + ' ผ่าน');
  process.exit(pass === results.length ? 0 : 1);
})();
