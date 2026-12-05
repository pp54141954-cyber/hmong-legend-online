// ตรวจแผนค่าหัว (V2-R85) บนจอ Pixel 7 และ 320×640 ที่ 2 เท่า · ภาพอยู่ใน tools/test-artifacts/bounty-layout/
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium, devices } = require('playwright');
const { createServer } = require('../server/server.js');
const OUT = require('path').join(__dirname, 'test-artifacts', 'bounty-layout') + require('path').sep;
const dayNow = () => Math.floor((Date.now() + 7 * 3600e3) / 864e5);
// จอ Pixel 7 ใช้ค่าอุปกรณ์จำลองของ Playwright (ไม่กำหนด deviceScaleFactor เอง) · จอ 320 ใช้ 2 เท่าเหมือนหน้าจอจริง
const CASES = [
  ['pixel7', { ...devices['Pixel 7'] }],
  ['w320', { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2 }],
];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-bshot-'));
  const srv = createServer({ dbFile: path.join(dir, 'b.db'), quiet: true, saveEverySec: 2, startZone: 'village' });
  const port = await srv.listen(0);
  const browser = await chromium.launch();
  const failures = [];
  const check = (tag, name, ok, detail) => { if (!ok) failures.push(tag + ': ' + name); console.log((ok ? 'PASS ' : 'FAIL ') + tag + ' ' + name + (detail ? ' — ' + detail : '')); };
  for (const [tag, opts] of CASES) {
    const acc = 'Bshot_' + tag, chr = 'Bshot' + tag;
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + port + '/');
    await page.waitForSelector('#net:not([hidden])', { timeout: 10000 });
    await page.fill('#netn', acc); await page.fill('#netp', 'secret123');
    await page.click('#netreg');
    await page.waitForSelector('#cstart #nmin', { timeout: 15000 });
    await page.fill('#cstart #nmin', chr); await page.click('#cstart #nmgo');
    await page.waitForSelector('#cstart button[aria-label="อาชีพ นักดาบ"]', { timeout: 8000 });
    await page.click('#cstart button[aria-label="อาชีพ นักดาบ"]');
    await page.click('#cstart [data-g="m"]');
    await page.click('#csgo');
    await page.waitForSelector('#atgo', { timeout: 8000 }); await page.click('#atgo');
    await page.waitForFunction(() => { const c = document.getElementById('cstart'); return !c || c.hidden || getComputedStyle(c).display === 'none'; }, null, { timeout: 20000 });
    await page.waitForSelector('#qstb', { timeout: 15000 });
    // สถานะตัวอย่าง: กำลังล่าหมูป่า 4/10 (เหลือ 12 นาที) · หมาป่าพักอยู่ · ใบอื่นถูกล็อกเพราะมีใบที่ทำอยู่
    const pl = srv.online.get(srv.db.login(acc, 'secret123').id);
    const now = Date.now();
    pl.c.quests = { day: dayNow(), prog: { hunt: 15, potion: 1, boss: 0 }, got: {}, bn: { act: { id: 'b_boar', prog: 4, exp: now + 12 * 60e3 }, cd: { b_wolf: now + 50 * 60e3 } } };
    pl.qDirty = true; pl.dirty = true;
    await page.click('#qstb');
    await page.waitForFunction(() => { const q = document.getElementById('quest'); return !q.hidden && q.querySelectorAll('button[data-b]').length === 4; }, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    const info = await page.evaluate(() => {
      const q = document.getElementById('quest'), r = q.getBoundingClientRect();
      const bs = [...q.querySelectorAll('button[data-b]')].map(b => { const br = b.getBoundingClientRect(); return { id: b.dataset.b, text: b.textContent, inside: br.left >= r.left - 0.5 && br.right <= r.right + 0.5, w: Math.round(br.width), h: Math.round(br.height) }; });
      return {
        panel: { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) },
        vp: { w: innerWidth, h: innerHeight },
        docScrollW: document.documentElement.scrollWidth,
        panelScrollW: q.scrollWidth, panelClientW: q.clientWidth,
        panelScrollH: q.scrollHeight, panelClientH: q.clientHeight,
        bs, texts: [...q.querySelectorAll('[data-bl],[data-bc]')].map(s => s.textContent),
      };
    });
    console.log(tag + ' ' + JSON.stringify(info));
    check(tag, 'ไม่มีแถบเลื่อนแนวนอนทั้งหน้า', info.docScrollW <= info.vp.w, info.docScrollW + ' / ' + info.vp.w);
    check(tag, 'เนื้อหาในแผนไม่ล้นแนวนอน', info.panelScrollW <= info.panelClientW + 1, info.panelScrollW + ' / ' + info.panelClientW);
    check(tag, 'ปุ่มค่าหัวทั้งสี่อยู่ในแผน', info.bs.length === 4 && info.bs.every(b => b.inside), info.bs.map(b => b.id + ':' + b.text + ':' + b.w + 'x' + b.h).join(' | '));
    check(tag, 'เวลาถอยหลังและเวลาพักแสดงครบ', info.texts.length === 2 && info.texts.every(t => /^\d+:\d{2}$/.test(t)), info.texts.join(' '));
    await page.screenshot({ path: OUT + tag + '-top.png' });
    // เลื่อนลงสุดของแผน ตรวจว่าใบค่าหัวสุดท้ายยังกดถึง
    await page.evaluate(() => { document.getElementById('quest').scrollTop = 1e6; });
    await page.waitForTimeout(250);
    const lastOk = await page.evaluate(() => { const b = document.querySelector('#quest button[data-b="b_warrior"]'); if (!b) return false; const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 0.5 && r.top >= 0; });
    check(tag, 'เลื่อนในแผนแล้วกดปุ่มใบสุดท้ายได้', lastOk);
    await page.screenshot({ path: OUT + tag + '-bottom.png' });
    check(tag, 'ไม่มี JavaScript error', errors.length === 0, errors.slice(0, 2).join(' | ') || 'ไม่มี');
    await ctx.close();
  }
  await browser.close();
  await srv.close();
  console.log(failures.length ? '\nล้มเหลว: ' + failures.join(' ; ') : '\nผ่านทั้งหมด');
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.error('shot failed: ' + e.message.slice(0, 300)); process.exit(1); });
