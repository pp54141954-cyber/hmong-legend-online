// ทดสอบช่องอุปกรณ์ 18 ช่อง + กระเป๋า 100 ช่อง (V2-R118)
// รัน: node tools/slots-test.js
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const W = require('../shared/world.js');
const results = []; const rec = (n, p, d) => { results.push(!!p); console.log((p ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TEST = {
  t_ring_a: { name: 'แหวนทดสอบ A', type: 'eq', slot: 'ring', atk: 1 }, t_ring_b: { name: 'แหวนทดสอบ B', type: 'eq', slot: 'ring', atk: 2 }, t_ring_c: { name: 'แหวนทดสอบ C', type: 'eq', slot: 'ring', atk: 4 },
  t_helm: { name: 'หมวกทดสอบ', type: 'eq', slot: 'helm', def: 2 }, t_boots: { name: 'รองเท้าทดสอบ', type: 'eq', slot: 'boots', spd: .02 }, t_neck: { name: 'สร้อยทดสอบ', type: 'eq', slot: 'necklace', hp: 25 },
  t_off: { name: 'มือรองทดสอบ', type: 'eq', slot: 'offhand', def: 3 }, t_cape: { name: 'ผ้าคลุมทดสอบ', type: 'eq', slot: 'cape', hp: 5 },
};
Object.assign(W.CFG.items, TEST);
const { createServer } = require('../server/server.js');
rec('ช่องอุปกรณ์ 18 ช่อง ไม่ซ้ำกัน', W.CFG.eqSlots.length === 18 && new Set(W.CFG.eqSlots).size === 18, W.CFG.eqSlots.join(','));
rec('ทุกช่องอยู่ในแท็บเดียว ครบ 3 แท็บ', W.CFG.eqTabs.length === 3 && W.CFG.eqTabs.flatMap(t => t[1]).sort().join() === [...W.CFG.eqSlots].sort().join());
rec('ไอเทมเดิมทุกชิ้นใส่ช่องที่มีอยู่จริง', Object.values(W.CFG.items).filter(it => it.type === 'eq').every(it => (W.CFG.slotGroups[it.slot] || [it.slot]).every(s => W.CFG.eqSlots.includes(s))));
rec('กระเป๋า 100 ช่อง', W.CFG.bag.slots === 100);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-slots-'));
  const srv = createServer({ dbFile: path.join(dir, 's.db'), quiet: true, saveEverySec: 2, admins: ['slot_a'] });
  const port = await srv.listen(0); const browser = await chromium.launch(); const errors = [];
  const A = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage(); A.on('pageerror', e => errors.push(e.message));
  await A.goto('http://127.0.0.1:' + port + '/'); await A.waitForSelector('#net:not([hidden])', { timeout: 10000 });
  await A.fill('#netn', 'Slot_A'); await A.fill('#netp', 'secret123'); await A.click('#netreg');
  await A.waitForSelector('#cstart #nmin', { timeout: 15000 }); await A.fill('#cstart #nmin', 'SlotA'); await A.click('#cstart #nmgo');
  await A.waitForSelector('#cstart button[aria-label="อาชีพ นักสู้"]', { timeout: 8000 }); await A.click('#cstart button[aria-label="อาชีพ นักสู้"]'); await A.click('#cstart [data-g="m"]'); await A.click('#csgo');
  await A.waitForSelector('#atgo', { timeout: 8000 }); await A.click('#atgo'); await A.waitForFunction(() => HLNET.state === 'online' && HL.Z, null, { timeout: 20000 });
  await A.evaluate(t => Object.assign(HL.CFG.items, t), TEST); await sleep(600);
  const me = () => A.evaluate(() => ({ atk: HLNET.me.atk, def: HLNET.me.def, maxHp: HLNET.me.maxHp, spd: (HLNET.bon || {}).spd || 0, eq: Object.assign({}, HLNET.eq), bag: HLNET.bag.map(s => s.id) }));
  const give = async (id, n = 1) => { await A.evaluate(([id, n]) => HLNET.send({ t: 'adm', op: 'item', id, n }), [id, n]); await sleep(500); };
  const equip = async id => { await A.evaluate(id => HLNET.send({ t: 'inv', op: 'equip', slot: HLNET.bag.findIndex(s => s.id === id) }), id); await sleep(600); };
  const s0 = await me();
  rec('ตัวละครมีช่องครบ 18 ช่อง (ช่องใหม่ว่าง)', Object.keys(s0.eq).length === 18 && ['helm', 'ring1', 'ring2', 'offhand', 'pet'].every(k => s0.eq[k] === null), Object.keys(s0.eq).join(','));
  for (const id of Object.keys(TEST)) await give(id);
  await equip('t_ring_a'); await equip('t_ring_b'); const s1 = await me();
  rec('แหวนวงแรกเข้าแหวน 1 · วงที่สองเข้าแหวน 2 · ATK +1 +2', s1.eq.ring1 === 't_ring_a' && s1.eq.ring2 === 't_ring_b' && s1.atk - s0.atk === 3, JSON.stringify([s1.eq.ring1, s1.eq.ring2, s1.atk - s0.atk]));
  await equip('t_ring_c'); const s2 = await me();
  rec('แหวนวงที่สามแทนแหวน 1 · วงเดิมกลับเข้ากระเป๋า', s2.eq.ring1 === 't_ring_c' && s2.eq.ring2 === 't_ring_b' && s2.bag.includes('t_ring_a') && s2.atk - s0.atk === 6);
  await A.evaluate(() => HLNET.send({ t: 'inv', op: 'unequip', slot: 'ring2' })); await sleep(600); const s3 = await me();
  rec('ถอดแหวน 2 ได้ (ถอดตามชื่อช่อง)', s3.eq.ring2 === null && s3.bag.includes('t_ring_b') && s3.atk - s0.atk === 4);
  for (const id of ['t_helm', 't_boots', 't_neck', 't_off', 't_cape']) await equip(id); const s4 = await me();
  rec('หมวก/มือรอง DEF +5 · สร้อยคอ+ผ้าคลุม HP +30 · รองเท้าความเร็ว +2%', s4.def - s3.def === 5 && s4.maxHp - s3.maxHp === 30 && Math.abs(s4.spd - s3.spd - .02) < 1e-9 && s4.eq.helm === 't_helm' && s4.eq.offhand === 't_off' && s4.eq.cape === 't_cape', JSON.stringify([s4.def - s3.def, s4.maxHp - s3.maxHp, s4.spd - s3.spd]));
  // กระเป๋า: แท็บ
  await A.click('#bagb'); await A.waitForSelector('#bag .eqt', { timeout: 5000 });
  const tab = async i => { await A.click('#bag .eqt button:nth-child(' + (i + 1) + ')'); await sleep(150); return A.evaluate(() => ({ tabs: [...document.querySelectorAll('#bag .eqt button')].map(b => b.textContent + (b.getAttribute('aria-selected') === 'true' ? '*' : '')), slots: [...document.querySelectorAll('#bag .eqs [data-eq]')].map(b => b.dataset.eq + ':' + b.textContent) })); };
  const t0 = await tab(0), t1 = await tab(1), t2 = await tab(2);
  rec('แท็บ อาวุธ/เกราะ 7 ช่อง แสดงจำนวนที่ใส่', t0.slots.length === 7 && t0.tabs[0].startsWith('อาวุธ/เกราะ 5/7') && t0.slots.some(s => s.startsWith('helm:หมวกหมวกทดสอบ')), t0.tabs.join(' | ') + ' · ' + t0.slots.join(' | '));
  rec('แท็บ เครื่องประดับ 5 ช่อง (กำไล สร้อยคอ ต่างหู แหวน 1 แหวน 2)', t1.slots.length === 5 && t1.slots.map(s => s.split(':')[0]).join() === 'acc,necklace,earring,ring1,ring2' && t1.tabs[1].endsWith('*'), t1.slots.join(' | '));
  rec('แท็บ แต่งกาย 6 ช่อง (มีผ้าคลุม/หาง/สัตว์เลี้ยง)', t2.slots.length === 6 && ['cape', 'tail', 'pet'].every(k => t2.slots.some(s => s.startsWith(k + ':'))), t2.slots.join(' | '));
  await A.screenshot({ path: path.join(__dirname, '..', 'docs/evidence/slots_r116_tabs.png') });
  await A.click('#bag h3 button');
  // กระเป๋าเต็ม 100 ช่อง
  const used = (await me()).bag.length; await give('t_helm', 99); let left = 100 - (await me()).bag.length; while (left > 0) { await give('t_helm', Math.min(99, left)); left = 100 - (await me()).bag.length; }
  const full = await me();
  const deny = await A.evaluate(async () => { let r = null; const ws = HLNET.ws, f = e => { try { const m = JSON.parse(e.data); if (m.t === 'adm' && m.op === 'item') r = m.r; } catch (x) {} }; ws.addEventListener('message', f); HLNET.send({ t: 'adm', op: 'item', id: 't_neck', n: 1 }); await new Promise(r => setTimeout(r, 600)); ws.removeEventListener('message', f); return r; });
  rec('กระเป๋าเก็บได้ 100 ช่อง และชิ้นที่ 101 ถูกปฏิเสธ (bag-full)', full.bag.length === 100 && deny === 'bag-full', used + ' → ' + full.bag.length + ' · ' + deny);
  await A.click('#bagb'); await A.waitForSelector('#bag .items', { timeout: 5000 });
  const sc = await A.evaluate(() => { const b = document.getElementById('bag'); const t = b.querySelector('.stt').textContent; const n = b.querySelectorAll('.items .it').length; b.scrollTop = b.scrollHeight; return { t, n, scroll: b.scrollHeight > b.clientHeight, top: b.scrollTop > 0 }; });
  rec('กระเป๋าแสดง 100 ชิ้น เลื่อนดูได้ · ตัวนับ "ช่อง 100/100"', sc.n === 100 && sc.scroll && sc.top && sc.t.includes('ช่อง 100/100'), JSON.stringify(sc));
  await A.screenshot({ path: path.join(__dirname, '..', 'docs/evidence/slots_r116_bag100.png') });
  rec('ไม่มีข้อผิดพลาดในหน้าเว็บ', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); await srv.close();
  const n = results.filter(Boolean).length; console.log('สรุป: ' + n + '/' + results.length + ' ผ่าน'); process.exit(n === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
