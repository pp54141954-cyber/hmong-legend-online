// ทดสอบ + ภาพตัวอย่างหน้าต่างกระเป๋าแบบใหม่ (V2-R119 ร่าง — เปิดด้วย localStorage hl_bagv2=1)
// รัน: node tools/bagv2-test.js → docs/evidence/bagv2_r119_*.png
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const { createServer } = require('../server/server.js');
const results = []; const rec = (n, p, d) => { results.push(!!p); console.log((p ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const EV = f => path.join(__dirname, '..', 'docs/evidence', f);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-bag2-'));
  const srv = createServer({ dbFile: path.join(dir, 'b.db'), quiet: true, saveEverySec: 2, admins: ['bag_a'] });
  const port = await srv.listen(0); const browser = await chromium.launch(); const errors = [];
  const A = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage(); A.on('pageerror', e => errors.push(e.message));
  await A.goto('http://127.0.0.1:' + port + '/'); await A.evaluate(() => localStorage.setItem('hl_bagv2', '1'));
  await A.reload(); await A.waitForSelector('#net:not([hidden])', { timeout: 10000 });
  await A.fill('#netn', 'Bag_A'); await A.fill('#netp', 'secret123'); await A.click('#netreg');
  await A.waitForSelector('#cstart #nmin', { timeout: 15000 }); await A.fill('#cstart #nmin', 'BagA'); await A.click('#cstart #nmgo');
  await A.waitForSelector('#cstart button[aria-label="อาชีพ นักสู้"]', { timeout: 8000 }); await A.click('#cstart button[aria-label="อาชีพ นักสู้"]'); await A.click('#cstart [data-g="m"]'); await A.click('#csgo');
  await A.waitForSelector('#atgo', { timeout: 8000 }); await A.click('#atgo'); await A.waitForFunction(() => HLNET.state === 'online' && HL.Z, null, { timeout: 20000 }); await sleep(800);
  for (const [id, n] of [['crown_ruby', 1], ['cos_knight', 1], ['wing_glow_gold', 1], ['charm_silver', 1], ['coat_leather', 1], ['fists_iron', 1], ['fang', 12], ['hide', 30], ['horn', 5], ['ore', 9]]) { await A.evaluate(([id, n]) => HLNET.send({ t: 'adm', op: 'item', id, n }), [id, n]); await sleep(250); }
  for (const id of ['crown_ruby', 'cos_knight', 'charm_silver']) { await A.evaluate(id => HLNET.send({ t: 'inv', op: 'equip', slot: HLNET.bag.findIndex(s => s.id === id) }), id); await sleep(500); }
  await A.click('#bagb'); await A.waitForSelector('#bag.v2 .dol', { timeout: 5000 }); await sleep(600);
  const ui = await A.evaluate(() => ({ slots: document.querySelectorAll('#bag.v2 [data-eq]').length, on: [...document.querySelectorAll('#bag.v2 .sl.on')].map(b => b.dataset.eq), cells: document.querySelectorAll('#bag.v2 .grid .cell').length, items: document.querySelectorAll('#bag.v2 .grid .cell[data-slot]').length, stat: document.querySelector('#bag.v2 .stt').textContent, cnt: document.querySelector('#bag.v2 .flt .cnt').textContent }));
  rec('ช่องอุปกรณ์ 18 ช่องรอบตัวละคร · ช่องที่ใส่แล้วเด่น', ui.slots === 18 && ['wings', 'head', 'costume', 'acc', 'weapon', 'armor'].every(k => ui.on.includes(k)), JSON.stringify(ui.on));
  rec('กระเป๋าเป็นช่องสี่เหลี่ยม แสดงครบ 100 ช่อง (มีของ + ว่าง)', ui.cells === 100 && ui.items > 5 && ui.cnt.includes('/100'), ui.items + ' ชิ้น · ' + ui.cnt);
  rec('แถบค่าพลัง ATK DEF HP ความเร็ว เงิน', ['ATK', 'DEF', 'HP', 'เร็ว', '🪙'].every(k => ui.stat.includes(k)), ui.stat);
  const px = await A.evaluate(() => { const c = document.querySelector('#bag.v2 .mid canvas'), a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 30) n++; return n; });
  rec('ภาพตัวละครกลางหน้าต่าง (ใส่ชุด/ปีก/มงกุฎ) วาดแล้ว', px > 2000, px + ' px');
  await A.screenshot({ path: EV('bagv2_r119_main.png') });
  await A.evaluate(() => { const b = document.getElementById('bag'); b.scrollTop = b.scrollHeight; }); await sleep(200); await A.screenshot({ path: EV('bagv2_r119_grid.png') }); await A.evaluate(() => { document.getElementById('bag').scrollTop = 0; });
  // ปัดเลื่อน (V2-R123): กระเป๋าไม่เลื่อนซ้อน — ปัดบนช่องกระเป๋าแล้วทั้งหน้าต่างเลื่อน · แถบเลื่อนสีทองขอบขวาแสดงและขยับตาม
  const g0 = await A.evaluate(() => { const g = document.querySelector('#bag.v2 .grid'), b = document.getElementById('bag'); b.scrollTop = 0; return { gridOwn: g.scrollHeight > g.clientHeight + 2, top: b.scrollTop }; });
  await sleep(200); const sb0 = await A.evaluate(() => { const s = document.getElementById('bagsb'); return { hidden: s.hidden, y: s.firstChild.style.transform }; });
  const cdp = await A.context().newCDPSession(A); const gr = await A.evaluate(() => { const r = document.querySelector('#bag.v2 .stt').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const swipe = async (x, y, d) => { x = Math.round(x); y = Math.round(y); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - Math.round(d * i / 12) }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400); }; // ปัดด้วยนิ้ว (เหตุการณ์สัมผัสจริง)
  await swipe(gr.x, gr.y, 250);
  const gg = await A.evaluate(() => { const r = document.querySelector('#bag.v2 .grid').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 40 }; });
  await swipe(gg.x, gg.y, 200);
  const g1 = await A.evaluate(() => ({ top: document.getElementById('bag').scrollTop, max: document.getElementById('bag').scrollHeight - document.getElementById('bag').clientHeight, sb: document.getElementById('bagsb').firstChild.style.transform, hidden: document.getElementById('bagsb').hidden }));
  rec('ช่องกระเป๋าไม่มีการเลื่อนซ้อน (เลื่อนทั้งหน้าต่างอย่างเดียว)', !g0.gridOwn, JSON.stringify(g0));
  rec('ปัดด้วยนิ้วบนหน้าต่าง/บนช่องกระเป๋า → ทั้งหน้าต่างเลื่อนลง', g1.top > 200, JSON.stringify(g1));
  rec('แถบเลื่อนสีทองขอบขวาแสดงอยู่ และขยับตามตำแหน่ง', !sb0.hidden && !g1.hidden && sb0.y !== g1.sb, JSON.stringify([sb0, g1.sb]));
  await A.screenshot({ path: EV('bagv2_r122_swipe.png') });
  await A.evaluate(() => { document.getElementById('bag').scrollTop = 0; }); await sleep(200);
  // แตะของในกระเป๋า → รายละเอียด → ใส่
  await A.click('#bag.v2 .grid .cell[aria-label="' + 'ปลอกมือเหล็ก' + '"]').catch(() => {});
  let dt = await A.evaluate(() => document.querySelector('#bag.v2 .dtl').textContent);
  if (!dt.includes('ใส่')) { await A.evaluate(() => { const i = HLNET.bag.findIndex(s => HL.CFG.items[s.id].type === 'eq'); document.querySelector('#bag.v2 .grid .cell[data-slot="' + i + '"]').click(); }); dt = await A.evaluate(() => document.querySelector('#bag.v2 .dtl').textContent); }
  rec('แตะของในกระเป๋า → แถบรายละเอียดแสดงชื่อ ค่าพลัง และปุ่ม "ใส่"', dt.includes('ใส่') && dt.includes('ช่อง'), dt);
  await A.screenshot({ path: EV('bagv2_r119_detail.png') });
  const before = await A.evaluate(() => Object.assign({}, HLNET.eq));
  await A.evaluate(() => [...document.querySelectorAll('#bag.v2 .dtl button')].find(b => b.textContent === 'ใส่').click()); await sleep(800);
  const after = await A.evaluate(() => Object.assign({}, HLNET.eq));
  rec('กด "ใส่" → ใส่จริง (ช่องเปลี่ยน) และแถบรายละเอียดกลับเป็นคำแนะนำ', JSON.stringify(before) !== JSON.stringify(after) && (await A.evaluate(() => document.querySelector('#bag.v2 .dtl').textContent)).includes('แตะช่อง'), JSON.stringify(Object.keys(after).filter(k => before[k] !== after[k])));
  // แตะช่องที่ใส่ → ถอด
  await A.click('#bag.v2 [data-eq="head"]'); const dt2 = await A.evaluate(() => document.querySelector('#bag.v2 .dtl').textContent);
  await A.evaluate(() => [...document.querySelectorAll('#bag.v2 .dtl button')].find(b => b.textContent === 'ถอด').click()); await sleep(800);
  rec('แตะช่องเครื่องประดับหัว → "มงกุฎทับทิม" ปุ่ม "ถอด" → ถอดจริง', dt2.includes('มงกุฎทับทิม') && dt2.includes('ถอด') && (await A.evaluate(() => HLNET.eq.head)) === null, dt2);
  // ตัวกรอง
  await A.click('#bag.v2 .flt button:nth-child(4)'); const mat = await A.evaluate(() => [...document.querySelectorAll('#bag.v2 .grid .cell')].map(c => c.className));
  rec('ตัวกรอง "วัตถุดิบ" แสดงเฉพาะวัตถุดิบ ไม่แสดงช่องว่าง', mat.length >= 4 && mat.every(c => c.includes('mat')), mat.length + ' ช่อง');
  await A.click('#bag.v2 .flt button:nth-child(1)');
  // ปิดแบบใหม่ → กลับแบบเดิม
  await A.evaluate(() => { localStorage.setItem('hl_bagv2', '0'); }); await A.click('#bag h3 button'); await A.click('#bagb'); await sleep(300);
  rec('ปิดสวิตช์ → กลับหน้าต่างแบบเดิม (แท็บ 3 แท็บ) · แถบเลื่อนสีทองซ่อน', await A.evaluate(() => !document.getElementById('bag').classList.contains('v2') && document.querySelectorAll('#bag .eqt button').length === 3 && document.getElementById('bagsb').hidden));
  rec('ไม่มีข้อผิดพลาดในหน้าเว็บ', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); await srv.close();
  const n = results.filter(Boolean).length; console.log('สรุป: ' + n + '/' + results.length + ' ผ่าน'); process.exit(n === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
