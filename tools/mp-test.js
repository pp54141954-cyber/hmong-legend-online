// ทดสอบพลังเวท (MP) V2-R86
// ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ — ค่าพลังเต็มตามอาชีพและเลเวล ค่าร่ายสกิล ท่าพื้นฐานฟรี ฟื้นพลัง โบนัส "มานาสูงสุด"
// ส่วนที่ 2: ในเกมจริงแบบออฟไลน์ — แถบ MP ป้ายค่าร่ายบนปุ่ม และข้อความเมื่อพลังไม่พอ
// ส่วนที่ 3: ในเกมจริงแบบออนไลน์ — เซิร์ฟเวอร์หักพลัง ส่งค่าพลังกลับมาให้เครื่องผู้เล่น และปฏิเสธเมื่อพลังไม่พอ
// รัน: node tools/mp-test.js
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium, devices } = require('playwright');
const { createSim } = require('../server/sim.js');
const { createServer } = require('../server/server.js');
const W = require('../shared/world.js');
const CFG = W.CFG;

const results = [];
const rec = (name, pass, detail) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
const run = (sim, sec, t0) => { for (let k = 0; k < sec / .05; k++) sim.step(.05, t0 + k * .05); };
const PX = 752, PY = 464; // ทางเดินนอกเขตปลอดภัยของหมู่บ้าน (เหมือน bounty-test)
const hero = (id, extra = {}) => ({ id, c: { zone: 'village', x: PX, y: PY, dir: 'E', lv: 1, exp: 0, job: 1, jexp: 0, starter: 1, ...extra } });
const MAGE = 'ผู้ใช้มนตรา', HEAL = 'ผู้รักษา', SPIRIT = 'ผู้สืบวิญญาณ';
const MELEE = ['นักดาบ', 'นักสู้', 'ผู้พิทักษ์'], OTHER = ['นักธนู', 'นักฆ่า'];
// ชื่อท่าตามช่อง: ช่อง i = ลำดับที่ i-1 ของท่าที่กดได้ (ไม่รวมท่าพื้นฐาน) เหมือนเกมและเซิร์ฟเวอร์
const activeNames = cls => W.SKILL_TABLE.filter(r => r[0] === cls && r[3] === 'a' && r[2] !== 'ท่าพื้นฐาน').map(r => r[2]);

// ---- ส่วนที่ 1: ตรรกะเซิร์ฟเวอร์ ----
{
  const sim = createSim({ rand: () => .5 });
  let nid = 1;
  const add = (cls, extra) => { const p = hero(nid++, { cls, ...(extra || {}) }); sim.addPlayer(p); return p; };
  const mage = add(MAGE);
  rec('ผู้ใช้มนตรามีพลังเต็ม 60 ตั้งแต่เข้าเกม', mage.maxMp === 60 && mage.mp === 60, 'maxMp ' + mage.maxMp + ' · mp ' + mage.mp);
  const healer = add(HEAL), spirit = add(SPIRIT);
  rec('ผู้รักษาและผู้สืบวิญญาณก็มีพลังเต็ม 60', healer.maxMp === 60 && spirit.maxMp === 60 && healer.mp === 60 && spirit.mp === 60, healer.maxMp + ' / ' + spirit.maxMp);
  const others = [...MELEE, ...OTHER].map(c => add(c));
  rec('นักดาบ นักสู้ ผู้พิทักษ์ นักธนู นักฆ่า ก็มีพลังเต็ม 60 (ทุกอาชีพใช้ MP)', others.every(p => p.maxMp === 60 && p.mp === 60), others.map(p => p.maxMp).join(','));
  const allCls = [...new Set(W.SKILL_TABLE.map(r => r[0]))];
  rec('ทุกอาชีพในตารางสกิลมีค่า MP', allCls.length === 8 && allCls.every(c => CFG.mp.classes[c]), allCls.join(' · '));
  const lv10 = add(MAGE, { lv: 10 });
  rec('พลังเต็มเพิ่มตามเลเวล (+3 ต่อเลเวล): เลเวล 10 = 87', lv10.maxMp === 87, 'maxMp ' + lv10.maxMp);
  const pick = add(MELEE[0]); pick.mp = 10; // ลดพลังลงก่อน แล้วดูว่าเปลี่ยนอาชีพแล้วเต็มทันที
  const picked = sim.setClass(pick, MAGE, true);
  rec('เปลี่ยนเป็นผู้ใช้มนตราครั้งแรก → พลังเต็ม 60 ทันที', picked === 'ok' && pick.maxMp === 60 && pick.mp === 60, picked + ' · mp ' + pick.mp);
  rec('ค่าร่ายสกิล = คูลดาวน์ × 2 และท่าพื้นฐาน/เคลื่อนที่/ป้องกันไม่หักพลัง',
    CFG.mp.costOf(MAGE, 3) === Math.round(CFG.skillFor(MAGE, 3).cd * 2) && CFG.mp.costOf(MAGE, 3) > 0 &&
    CFG.mp.costOf(MAGE, 1) === 0 && CFG.mp.costOf(MAGE, 2) === 0 && CFG.mp.costOf(MAGE, 'b') === 0,
    'ช่อง 3 = ' + CFG.mp.costOf(MAGE, 3) + ' · ช่อง 4 = ' + CFG.mp.costOf(MAGE, 4));
  rec('ทุกอาชีพ ค่าร่ายสกิลช่อง 3 = คูลดาวน์ × 2 (มากกว่า 0)', [...MELEE, ...OTHER, MAGE, HEAL, SPIRIT].every(c => { const sk = CFG.skillFor(c, 3); return !!sk && !!sk.cd && CFG.mp.costOf(c, 3) > 0 && CFG.mp.costOf(c, 3) === Math.round(sk.cd * 2); }));

  // ร่ายสกิลช่อง 3 ด้วยพลังเต็ม → หักพลังตามค่าร่าย
  const names = activeNames(MAGE), cost3 = CFG.mp.costOf(MAGE, 3);
  const caster = add(MAGE, { job: 25, sk: { [names[2]]: 1 } });
  const t = 1000;
  const r1 = sim.act(caster, 3, t, null);
  rec('ร่ายสกิลได้เมื่อพลังพอ', r1 === 'ok', r1);
  rec('ร่ายแล้วหักพลังตามค่าร่าย', caster.mp === 60 - cost3, 'mp ' + caster.mp + ' (ค่าร่าย ' + cost3 + ')');
  const r2 = sim.act(caster, 'b', t + 2, null);
  rec('ท่าพื้นฐานไม่หักพลัง', r2 === 'ok' && caster.mp === 60 - cost3, r2 + ' · mp ' + caster.mp);

  // พลังไม่พอ → nomp และไม่เผาคูลดาวน์ ร่ายได้ทันทีเมื่อพลังพอ
  caster.mp = 5;
  const cdBefore = caster.cd[3];
  const r3 = sim.act(caster, 3, t + 10, null);
  rec('พลังไม่พอ → nomp โดยไม่หักพลังและไม่ตั้งคูลดาวน์', r3 === 'nomp' && caster.mp === 5 && caster.cd[3] === cdBefore, r3 + ' · mp ' + caster.mp);
  caster.mp = 60;
  const r4 = sim.act(caster, 3, t + 10, null);
  rec('พลังพอแล้วร่ายได้ทันที', r4 === 'ok', r4);

  // ฟื้นพลัง 2 ต่อวินาที และไม่เกินค่าเต็ม
  caster.mp = 0;
  run(sim, 10, 2000);
  rec('ฟื้นพลัง 2 ต่อวินาที (10 วินาที ≈ 20)', Math.abs(caster.mp - 20) < 0.6, 'mp ' + caster.mp.toFixed(2));
  run(sim, 60, 2010);
  rec('ฟื้นพลังได้สูงสุดแค่ค่าพลังเต็ม', caster.mp === caster.maxMp, 'mp ' + caster.mp + ' / ' + caster.maxMp);

  // โบนัสสกิล "ขุมมนตรา" (มานาสูงสุด 2 % ต่อระดับ) ระดับ 5 = +10%
  const pas = add(MAGE, { job: 25, sk: { 'ขุมมนตรา': 5 } });
  sim.stats(pas);
  rec('โบนัส "มานาสูงสุด" ระดับ 5 ทำให้พลังเต็มเป็น 66', pas.maxMp === 66, 'maxMp ' + pas.maxMp);
}

// ---- ส่วนที่ 2 และ 3: ในเกมจริง ----
async function browserOffline(browser) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  return { page, ctx, errors };
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-mp-'));
  const srv = createServer({ dbFile: path.join(dir, 'mp.db'), quiet: true, saveEverySec: 2, startZone: 'village' });
  const port = await srv.listen(0);
  const browser = await chromium.launch();
  try {
    // ---- ส่วนที่ 2: ออฟไลน์ ----
    {
      const { page, ctx, errors } = await browserOffline(browser);
      await page.goto('http://127.0.0.1:' + port + '/');
      await page.waitForFunction(() => window.HL && HL.PS && HL.setClassLocal, null, { timeout: 15000 });
      const setOk = await page.evaluate(() => HL.setClassLocal('ผู้ใช้มนตรา'));
      rec('ออฟไลน์: เปลี่ยนเป็นผู้ใช้มนตราในเมือง', setOk === 'ok', setOk);
      await page.evaluate(() => { HL.PS.job = 25; HL.buildSkills(); });
      await page.waitForTimeout(200);
      const a = await page.evaluate(() => ({ hidden: document.getElementById('mpb').hidden, max: HL.PS.maxMp, mp: HL.PS.mp, badge: (document.querySelector('#skills .sk[data-i="3"] .mpc') || {}).textContent }));
      rec('ออฟไลน์: แถบ MP แสดงและพลังเต็ม 60', a.hidden === false && a.max === 60 && a.mp >= 59.9 && a.mp <= 60, JSON.stringify(a));
      rec('ออฟไลน์: ป้ายบนปุ่มช่อง 3 แสดงค่าร่าย 8', a.badge === String(CFG.mp.costOf(MAGE, 3)), 'ป้าย ' + a.badge);
      const used = await page.evaluate(() => { HL.PS.cd = {}; HL.PS.cast = null; return HL.useSkill(3); });
      const afterCast = await page.evaluate(() => HL.PS.mp);
      rec('ออฟไลน์: ร่ายสกิลได้และหักพลัง 8', used === 'ok' && afterCast >= 51.9 && afterCast <= 52.6, used + ' · mp ' + afterCast.toFixed(2));
      await page.evaluate(() => { HL.PS.mp = 0; HL.PS.cd = {}; HL.PS.cast = null; });
      const denied = await page.evaluate(() => HL.useSkill(3));
      rec('ออฟไลน์: พลังไม่พอ → nomp', denied === 'nomp', denied);
      await page.evaluate(() => { HL.PS.cd = {}; HL.PS.cast = null; });
      await page.keyboard.press('3');
      await page.waitForTimeout(150);
      const msg = await page.evaluate(() => document.getElementById('msg').textContent);
      rec('ออฟไลน์: กดปุ่มแล้วขึ้นข้อความ "MP ไม่พอ"', msg === 'MP ไม่พอ', 'ข้อความ "' + msg + '"');
      await page.waitForTimeout(100);
      const dim = await page.evaluate(() => document.querySelector('#skills .sk[data-i="3"]').classList.contains('nomp'));
      rec('ออฟไลน์: ปุ่มช่อง 3 หรี่เมื่อพลังไม่พอ', dim === true);
      const bar = await page.evaluate(() => document.getElementById('mpf').style.width);
      rec('ออฟไลน์: ความกว้างแถบ MP ตามพลังที่มี', bar === '0%' || parseFloat(bar) < 5, 'width ' + bar);
      await page.evaluate(() => HL.setClassLocal('นักดาบ'));
      await page.waitForTimeout(150);
      const melee = await page.evaluate(() => ({ hidden: document.getElementById('mpb').hidden, badge: (document.querySelector('#skills .sk[data-i="3"] .mpc') || {}).textContent || '' }));
      const meleeCost = CFG.mp.costOf('นักดาบ', 3);
      rec('ออฟไลน์: นักดาบก็มีแถบ MP และป้ายค่าร่ายช่อง 3 ตามค่าที่คำนวณ', melee.hidden === false && meleeCost > 0 && melee.badge === String(meleeCost), JSON.stringify(melee) + ' · ค่าร่าย ' + meleeCost);
      const hud = await page.evaluate(() => { const s = document.getElementById('stats').getBoundingClientRect(), k = document.getElementById('skills').getBoundingClientRect(); return { overlap: !(s.bottom <= k.top || k.bottom <= s.top), overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 }; });
      rec('ออฟไลน์: HUD ไม่ทับแถบสกิลและไม่ล้นแนวนอน', !hud.overlap && !hud.overflowX, JSON.stringify(hud));
      rec('ออฟไลน์: ไม่มีข้อผิดพลาดของหน้า', errors.length === 0, errors.slice(0, 2).join(' | '));
      await ctx.close();
    }

    // ---- ส่วนที่ 3: ออนไลน์ (เซิร์ฟเวอร์เป็นผู้หักพลัง) ----
    {
      const acc = 'MpAcc_' + Date.now().toString(36), chr = 'Mp' + Date.now().toString(36).slice(-5);
      const ctx = await browser.newContext({ ...devices['Pixel 7'] });
      const page = await ctx.newPage();
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto('http://127.0.0.1:' + port + '/');
      await page.waitForSelector('#net:not([hidden])', { timeout: 10000 });
      await page.fill('#netn', acc); await page.fill('#netp', 'secret123');
      await page.click('#netreg');
      await page.waitForSelector('#cstart #nmin', { timeout: 15000 });
      await page.fill('#cstart #nmin', chr); await page.click('#cstart #nmgo');
      await page.waitForSelector('#cstart button[aria-label="อาชีพ ผู้ใช้มนตรา"]', { timeout: 8000 });
      await page.click('#cstart button[aria-label="อาชีพ ผู้ใช้มนตรา"]');
      await page.click('#cstart [data-g="m"]');
      await page.click('#csgo');
      await page.waitForSelector('#atgo', { timeout: 8000 }); await page.click('#atgo');
      await page.waitForFunction(() => { const c = document.getElementById('cstart'); return !c || c.hidden || getComputedStyle(c).display === 'none'; }, null, { timeout: 20000 });
      await page.waitForSelector('#qstb', { timeout: 15000 });
      const pl = srv.online.get(srv.db.login(acc, 'secret123').id);
      await page.waitForFunction(() => HL.PS.maxMp === 60, null, { timeout: 8000 }).catch(() => {});
      const first = await page.evaluate(() => ({ max: HL.PS.maxMp, mp: HL.PS.mp, hidden: document.getElementById('mpb').hidden }));
      rec('ออนไลน์: เซิร์ฟเวอร์ส่งพลังเต็ม 60 มาให้เครื่องผู้เล่น', first.max === 60 && first.hidden === false && first.mp >= 59 && first.mp <= 60, JSON.stringify(first));
      // ปลดล็อกสกิลช่อง 3 ฝั่งเซิร์ฟเวอร์ แล้วกดจริง
      const names = activeNames(MAGE);
      pl.c.job = 25; pl.c.sk = { ...(pl.c.sk || {}), [names[2]]: 1 }; pl.skDirty = true; pl.dirty = true;
      await page.waitForTimeout(400);
      await page.evaluate(() => { HL.PS.cd = {}; HL.PS.cast = null; });
      await page.keyboard.press('3');
      await page.waitForTimeout(700);
      const cast = await page.evaluate(() => HL.PS.mp);
      rec('ออนไลน์: เซิร์ฟเวอร์หักพลังตามค่าร่ายและส่งกลับมา', cast >= 50 && cast <= 54 && pl.mp >= 50 && pl.mp <= 54, 'เครื่อง ' + cast.toFixed(1) + ' · เซิร์ฟเวอร์ ' + pl.mp.toFixed(1));
      // บังคับพลังฝั่งเซิร์ฟเวอร์ให้หมด แล้วให้เครื่องผู้เล่นเชื่อว่ายังมี → เซิร์ฟเวอร์ต้องปฏิเสธ
      // ล้างคูลดาวน์ฝั่งเซิร์ฟเวอร์ของการร่ายครั้งก่อน (ไม่อย่างนั้นจะตอบ cooldown แทน nomp)
      pl.cd = {}; pl.castUntil = 0; pl.mp = 0;
      await page.waitForTimeout(400);
      // จดทุกข้อความที่ขึ้นในกล่องข้อความ เพราะข้อความอื่นอาจมาแทนทันทีหลังจากนั้น
      await page.evaluate(() => {
        HL.PS.mp = 100; HL.PS.cd = {}; HL.PS.cast = null; window.__msgs = [];
        const el = document.getElementById('msg');
        new MutationObserver(() => window.__msgs.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
      });
      await page.keyboard.press('3');
      await page.waitForTimeout(600);
      const srvDeny = await page.evaluate(() => ({ seen: window.__msgs.includes('MP ไม่พอ'), msgs: window.__msgs.slice(-3), mp: HL.PS.mp }));
      rec('ออนไลน์: เซิร์ฟเวอร์ปฏิเสธเมื่อพลังไม่พอและแจ้ง "MP ไม่พอ"', srvDeny.seen && pl.mp >= 0 && pl.mp < 8, 'ข้อความ ' + JSON.stringify(srvDeny.msgs) + ' · เซิร์ฟเวอร์ mp ' + pl.mp.toFixed(1));
      rec('ออนไลน์: ไม่มีข้อผิดพลาดของหน้า', errors.length === 0, errors.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } finally {
    await browser.close();
    await srv.close?.();
  }
  const pass = results.filter(Boolean).length;
  console.log('\n' + pass + '/' + results.length + ' ผ่าน');
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
