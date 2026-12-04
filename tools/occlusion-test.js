// ทดสอบชั้นบังภาพ (V2-R89): ตัวละครหลังวัตถุถูกบังบางส่วนแต่ยังเห็น · หน้าวัตถุไม่ถูกบัง · โซนอื่นไม่เปลี่ยน
// วัดจากพิกเซลจริงบนแคนวาส: เทียบภาพ "มีตัวละคร" กับ "ไม่มีตัวละคร" ในกรอบรอบตัวละคร ระหว่างเปิด/ปิดชั้นบัง (HL_OCC_OFF)
// รัน: node tools/occlusion-test.js
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const ROOT = path.resolve(__dirname, '..'), GAME = path.join(ROOT, 'game');
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.js': 'text/javascript', '.json': 'application/json' };
const results = [];
const rec = (name, pass, detail) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };

(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(GAME, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(GAME) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await page.waitForFunction(() => window.HL && HL.player, null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  const occ = await page.evaluate(() => HL.MAP_OCC);
  rec('มีข้อมูลชั้นบังของหมู่บ้านกางเขา', occ.village2 && occ.village2.p.length >= 3, JSON.stringify(occ.village2 && occ.village2.p.length));

  // วัดว่าตัวละครเห็นได้แค่ไหน: ภาพ "มีตัวละคร" − "ไม่มีตัวละคร" ทั้งจอ ในพิกเซลที่เป็นตัวละคร (หาจากตอนปิดชั้นบัง)
  // คืนค่า ratio = ผลต่างตอนเปิดชั้นบัง / ผลต่างตอนปิด (1 = ไม่ถูกบังเลย, 0 = มองไม่เห็นเลย)
  const measure = (x, y) => page.evaluate(async ([x, y]) => {
    const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const cv = document.getElementById('c'), K = cv.getContext('2d');
    HL.enterZone('village2', x, y); HL.setMons([]); HL.player.dir = 'S';
    await new Promise(r => setTimeout(r, 500));
    const shot = async (off, hide) => { window.HL_OCC_OFF = off; HL.PS.dead = hide; HL.PS.deadT = 99; await frame(); await frame(); return K.getImageData(0, 0, cv.width, cv.height).data; };
    const offA = await shot(true, false), offB = await shot(true, true), onA = await shot(false, false), onB = await shot(false, true);
    HL.PS.dead = false; HL.PS.deadT = 0; HL.PS.hp = HL.PS.maxHp; window.HL_OCC_OFF = false;
    const df = (A, B, i) => Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    let n = 0, sOff = 0, sOn = 0;
    for (let i = 0; i < offA.length; i += 4) { const d = df(offA, offB, i); if (d > 30) { n++; sOff += d; sOn += df(onA, onB, i); } }
    return { px: n, ratio: n ? sOn / sOff : null };
  }, [x, y]);

  for (const [name, x, y] of [['ต้นซากุระ', 575, 405], ['ต้นไม้เหนือสะพาน', 680, 775]]) {
    const m = await measure(x, y);
    rec('หลัง' + name + ': วัตถุล่องหน ตัวละครเห็นชัดเต็มตัว (≥ 98%)', m.px > 200 && m.ratio >= .98, JSON.stringify(m));
  }
  { const m = await measure(782, 520); rec('หน้าซุ้มประตู: ไม่ถูกบัง (เห็นได้ ≥ 98%)', m.px > 200 && m.ratio >= .98, JSON.stringify(m)); }
  { const m = await measure(782, 430); rec('ใต้ซุ้มประตู (หลังแนวเสา): ซุ้มล่องหน ตัวละครเห็นชัด (≥ 98%)', m.px > 200 && m.ratio >= .98, JSON.stringify(m)); }
  // วัตถุยังบังสิ่งอื่น: วาง NPC ชั่วคราวหลังต้นซากุระ ขณะตัวละครของเรายืนไกล → พิกเซลของ NPC ต้องถูกบัง
  { const r = await page.evaluate(async () => {
      const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const cv = document.getElementById('c'), K = cv.getContext('2d');
      HL.enterZone('village2', 575, 560); HL.setMons([]); await new Promise(r => setTimeout(r, 500));
      const npc = { id: 'occ_test', name: '', zone: 'village2', tx: 575 / 32, ty: 405 / 32 };
      const shot = async (off, on) => { window.HL_OCC_OFF = off; const i = HL.CFG.npcs.indexOf(npc); if (on && i < 0) HL.CFG.npcs.push(npc); if (!on && i >= 0) HL.CFG.npcs.splice(i, 1); await frame(); await frame(); return K.getImageData(0, 0, cv.width, cv.height).data; };
      const offA = await shot(true, true), offB = await shot(true, false), onA = await shot(false, true), onB = await shot(false, false);
      window.HL_OCC_OFF = false;
      const df = (A, B, i) => Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
      let n = 0, a = 0, b = 0; for (let i = 0; i < offA.length; i += 4) { const d = df(offA, offB, i); if (d > 30) { n++; a += d; b += df(onA, onB, i); } }
      return { px: n, ratio: n ? b / a : null };
    });
    rec('ต้นซากุระยังบัง NPC ที่อยู่ด้านหลัง (เมื่อตัวละครของเราไม่ได้อยู่หลังต้นไม้)', r.px > 100 && r.ratio <= .6, JSON.stringify(r)); }
  // V2-R91: วัตถุหายแล้วเห็นพื้นที่เติมไว้ — นับพิกเซลสีชมพู (ดอกซากุระ) ทั้งจอ ตอนยืนหลังต้นไม้ เทียบเปิด/ปิดชั้นบัง
  { const r = await page.evaluate(async () => {
      const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const cv = document.getElementById('c'), K = cv.getContext('2d');
      HL.enterZone('village2', 575, 405); HL.setMons([]); await new Promise(r => setTimeout(r, 800));
      const grab = async off => { window.HL_OCC_OFF = off; await new Promise(r => setTimeout(r, 400)); await frame(); return K.getImageData(0, 0, cv.width, cv.height).data; };
      const A = await grab(true), B = await grab(false); window.HL_OCC_OFF = false;
      const isPink = (d, i) => d[i] > 200 && d[i + 2] > 150 && d[i + 1] < 175;
      let off = 0, on = 0, changed = 0;   // นับเฉพาะบริเวณที่ภาพเปลี่ยน (ตำแหน่งต้นไม้) — ไม่นับซากุระต้นอื่นบนจอ
      for (let i = 0; i < A.length; i += 4) { const d = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]); if (d < 30) continue; changed++; if (isPink(A, i)) off++; if (isPink(B, i)) on++; }
      return { changed, off, on };
    });
    rec('หลังต้นซากุระ: ต้นไม้หายไป เห็นพื้นแทน (ในบริเวณต้นไม้ สีชมพูเหลือ ≤ 10%)', r.off > 500 && r.on <= r.off * .1, JSON.stringify(r)); }
  const other = await page.evaluate(async () => { HL.enterZone('field2', HL.ZONES.field2.start[0], HL.ZONES.field2.start[1]); await new Promise(r => setTimeout(r, 300)); return !HL.MAP_OCC.field2; });
  rec('โซนที่ไม่มีชั้นบังทำงานเหมือนเดิม (field2)', other);
  rec('ไม่มี JavaScript error', errors.length === 0, errors.slice(0, 3).join(' | ') || 'ไม่มี');
  await browser.close(); srv.close();
  const pass = results.filter(Boolean).length;
  console.log('\nสรุป: ' + pass + '/' + results.length + ' ผ่าน'); process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
