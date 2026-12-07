// ทดสอบการจับอาวุธของตัวละครทุกอาชีพ × ชาย/หญิง ในเกมจริง (V2-R119)
// รัน: NODE_PATH=<โฟลเดอร์ที่มี playwright> node tools/weapon-grip-test.js                 (เปิด game/index.html ผ่าน HTTP ชั่วคราว)
//      GRIP_ONLY=archer,mage ทดสอบเฉพาะบางอาชีพ · GRIP_OUT=<โฟลเดอร์> ตั้งที่เก็บภาพ (ค่าเริ่มต้น docs/evidence)
// วิธี: แทนที่ requestAnimationFrame ด้วยตัวควบคุมเอง แล้วสั่งเวลาเดินทีละขั้นด้วย window.__tickStep
//   ภาพของแต่ละเฟรมจึงกำหนดได้แน่นอน ไม่ขึ้นกับความเร็วเครื่อง และกล้องคำนวณเหมือนในเกมทุกเฟรม
//   คุมเวลาและการสุ่มให้คงที่ เพราะฉากกลางคืนและอนุภาคขึ้นกับเวลาจริงหรือการสุ่ม:
//   นาฬิกาเกมเป็นกลางวัน (CLOCK_STUB) · performance.now เป็นเวลาเสมือน (RAF_STUB) · Math.random ตั้ง seed (RAND_STUB)
//   ต่อทิศ S N W E จับ 11 ภาพ: ยืนนิ่ง 1 · เดิน 4 · ท่าโจมตีพื้นฐาน 6 จังหวะ
// ผลลัพธ์: docs/evidence/grip_r119_<อาชีพ>_<m|f>.png แถวละทิศ คอลัมน์ ยืน/เดิน 0–3/โจมตี 40 และ 70
// หมายเหตุ: ว่า "จับอาวุธถูกมือ ถูกทิศ ไม่หลุดตอนเดินหรือโจมตี" ต้องดูภาพด้วยสายตา
//   โค้ดตรวจเพียงว่าภาพถูกโหลด วาดครบ และตัวละครอยู่ในกรอบภาพ

const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');

const root = process.cwd();
const file = path.resolve(process.argv[2] || 'game/index.html');
const outDir = path.resolve(process.env.GRIP_OUT || 'docs/evidence');
const CLASSES = [
  ['นักดาบ', 'sword'], ['นักสู้', 'fighter'], ['นักฆ่า', 'assassin'], ['นักธนู', 'archer'],
  ['ผู้พิทักษ์', 'guardian'], ['ผู้รักษา', 'healer'], ['ผู้ใช้มนตรา', 'mage'], ['ผู้สืบวิญญาณ', 'spirit'],
];
const DIRS = [['S', 'ArrowDown'], ['N', 'ArrowUp'], ['W', 'ArrowLeft'], ['E', 'ArrowRight']];
const ATK_P = [0, 0.2, 0.4, 0.55, 0.7, 0.85];
const FRAMES = ['idle', 'walk0', 'walk1', 'walk2', 'walk3', ...ATK_P.map(p => 'atk' + Math.round(p * 100))];
const SHEET = ['idle', 'walk0', 'walk1', 'walk2', 'walk3', 'atk40', 'atk70'];

// เสิร์ฟไฟล์ผ่าน HTTP: ถ้าเปิดด้วย file:// เกมอ่านพิกเซลสปไรต์ไม่ได้ (canvas ถูกทำให้ปนเปื้อน) และโหลดท่าโจมตีไม่ได้
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const serve = () => new Promise(resolve => {
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const p = path.resolve(root, rel);
    if (!p.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(p, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  srv.listen(0, '127.0.0.1', () => resolve(srv));
});

// ตัวควบคุมลูปเกม: เกมเรียก requestAnimationFrame(loop) เอง ตรงนี้เก็บ callback ไว้ แล้วรันเฉพาะเมื่อสั่ง
const RAF_STUB = `(() => {
  let t = 1000; const queue = [];
  performance.now = () => t; // เวลาเสมือน: เอฟเฟกต์ที่ใช้ performance.now (เช่น การจางของสิ่งบดบัง) ต้องไม่ขึ้นกับเวลาจริงของเครื่อง
  window.requestAnimationFrame = cb => { queue.push(cb); return queue.length; };
  window.__tickStep = ms => {
    t += ms;
    const run = queue.splice(0, queue.length);
    for (const cb of run) cb(t);
    return run.length;
  };
})();`;

// นาฬิกาเกม: กลางวัน/กลางคืนและคืนพระจันทร์สีเลือดคิดจากเวลาจริง (clockNow = Date.now()/1000) ทำให้ภาพเปลี่ยนตามเวลาที่รัน
// จึงตั้งเวลาเป็นกลางวันคงที่ 1800001800 วินาที: ตำแหน่งในรอบ 1200 วินาทีคือ 600 (ต่ำกว่า dayFrac 0.6) และไม่อยู่ช่วงบอสโลก
const CLOCK_STUB = `(() => { Date.now = () => 1800001800000; })();`;

// การสุ่มของเกม (อนุภาคการโจมตี การสั่นจอ) ใช้ค่าสุ่มที่ตั้ง seed ไว้ จึงภาพซ้ำได้ทุกไบต์ (mulberry32)
const RAND_STUB = `(() => { let s = 20261207; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();`;

const results = [];
const rec = (name, pass, detail) => {
  results.push(!!pass);
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
};

// กรอบภาพรอบตัวละคร: คำนวณจุดเท้าบนหน้าจอด้วยสูตรกล้องเดียวกับฟังก์ชัน draw ในเกม
// กล้องถูกจำกัดที่ขอบแผนที่ ตัวละครจึงไม่อยู่กลางแคนวาสเสมอไป จึงต้องคำนวณทุกครั้ง
const camBox = () => {
  const cv = document.getElementById('c');
  const cw = cv.clientWidth, ch = cv.clientHeight;
  const zoom = Math.max(0.15, Math.min(4, Math.min(cw, ch) / 520));
  const vw = cw / zoom, vh = ch / zoom, pT = 56 / zoom, pB = 150 / zoom;
  const W = HL.COLS * HL.T, H = HL.ROWS * HL.T;
  const px = HL.player.x, py = HL.player.y;
  const cx = W > vw ? Math.min(W - vw, Math.max(0, px - vw / 2)) : (W - vw) / 2;
  const cy = H + pT + pB > vh ? Math.min(H - vh + pB, Math.max(-pT, py - vh / 2)) : (H - vh) / 2;
  const b = cv.getBoundingClientRect();
  const fx = b.left + (px - cx) * zoom, fy = b.top + (py - cy) * zoom; // จุดเท้าของตัวละคร (พิกัดหน้าเว็บ)
  return { x: Math.round(fx - 46 * zoom), y: Math.round(fy - 64 * zoom), width: Math.round(92 * zoom), height: Math.round(78 * zoom) };
};

// วัดว่ากรอบมีตัวละครไหม: สัดส่วนพิกเซลที่ต่างระหว่างภาพที่มีตัวละครกับภาพที่ซ่อนตัวละคร
const diffRatio = (page, a, b) => page.evaluate(async ([a, b]) => {
  const load = s => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = s; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const w = ia.width, h = ia.height;
  const c1 = document.createElement('canvas'), c2 = document.createElement('canvas');
  c1.width = c2.width = w; c1.height = c2.height = h;
  const g1 = c1.getContext('2d'), g2 = c2.getContext('2d');
  g1.drawImage(ia, 0, 0); g2.drawImage(ib, 0, 0);
  const d1 = g1.getImageData(0, 0, w, h).data, d2 = g2.getImageData(0, 0, w, h).data;
  let n = 0;
  for (let i = 0; i < d1.length; i += 4) {
    if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 30) n++;
  }
  return n / (w * h);
}, [a, b]);

// ประกอบแผ่นรวม: แถวละทิศ คอลัมน์ละเฟรม ตัวอักษรกำกับเป็นอังกฤษเพื่อให้แสดงในทุกเครื่อง
const compose = (page, rowLabels, colLabels, images, cw, ch) => page.evaluate(async ({ rowLabels, colLabels, images, cw, ch }) => {
  const LX = 64, HY = 22, nC = colLabels.length, nR = rowLabels.length;
  const cv = document.createElement('canvas');
  cv.width = LX + nC * cw; cv.height = HY + nR * ch;
  const g = cv.getContext('2d');
  g.fillStyle = '#101010'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#e8e8e8'; g.font = 'bold 15px sans-serif'; g.textBaseline = 'middle';
  colLabels.forEach((t, i) => g.fillText(t, LX + i * cw + 4, HY / 2));
  rowLabels.forEach((t, r) => g.fillText(t, 4, HY + r * ch + ch / 2));
  for (let r = 0; r < nR; r++) for (let c = 0; c < nC; c++) {
    const src = images[r * nC + c];
    if (!src) continue;
    const im = new Image(); im.src = src; await im.decode();
    g.drawImage(im, LX + c * cw, HY + r * ch, cw, ch);
  }
  return cv.toDataURL('image/png');
}, { rowLabels, colLabels, images, cw, ch });

(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 2100, height: 2100 }, deviceScaleFactor: 1 }); // ขนาดนี้ทำให้กล้องซูมสูงสุด (4 เท่า) ดูท่าทางมือได้ชัด
  await context.addInitScript(CLOCK_STUB);
  await context.addInitScript(RAND_STUB);
  await context.addInitScript(RAF_STUB);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  // ไฟล์ที่โหลดไม่ได้ถือเป็นข้อผิดพลาด ยกเว้น /api/ (ไม่มีเซิร์ฟเวอร์ออนไลน์ในการทดสอบนี้ เกมจึงทำงานแบบออฟไลน์)
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/api/')) errors.push('HTTP ' + r.status() + ' ' + r.url()); });

  const url = 'http://127.0.0.1:' + srv.address().port + '/' + path.relative(root, file).split(path.sep).join('/');
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const ready = await page.evaluate(() => typeof HL === 'object' && typeof HL.setClassLocal === 'function' && typeof window.__tickStep === 'function');
  rec('โหลดเกมและมีตัวควบคุมเวลา + HL', ready);
  if (!ready) { await browser.close(); srv.close(); process.exit(1); }

  await page.evaluate(() => { const s = HL.ZONES.village.start; HL.enterZone('village', s[0] - 96, s[1]); window.__tickStep(0); });
  const box0 = await page.evaluate(camBox);
  const cw = box0.width, ch = box0.height;
  const snap = async () => {
    const b = await page.evaluate(camBox);
    return 'data:image/png;base64,' + (await page.screenshot({ clip: { x: b.x, y: b.y, width: cw, height: ch }, type: 'png' })).toString('base64');
  };
  fs.mkdirSync(outDir, { recursive: true });

  const only = process.env.GRIP_ONLY ? process.env.GRIP_ONLY.split(',') : null;
  for (const [cls, tag] of CLASSES) {
    if (only && !only.includes(tag)) continue;
    for (const g of ['m', 'f']) {
      const name = `${tag}-${g}`;
      const setup = await page.evaluate(([cls, g]) => {
        const r = HL.setClassLocal(cls);
        HL.setLook({ ...HL.PS.look, g });
        return { r, cur: HL.curCls(), g: HL.PS.look.g };
      }, [cls, g]);
      rec(`${name}: ตั้งอาชีพและเพศในเกมได้`, setup.r === 'ok' && setup.cur === cls && setup.g === g, JSON.stringify(setup));

      // รอให้ภาพตัวละคร (ยืน/เดิน) และภาพท่าโจมตีโหลดเสร็จ ก่อนจับภาพ มิฉะนั้นเกมจะวาดภาพสำรองแทน
      let loaded = false;
      for (let i = 0; i < 100 && !loaded; i++) {
        loaded = await page.evaluate(([cls]) => {
          const look = HL.PS.look;
          if (cls === 'นักดาบ') return !!HL.atk4For(look) && !!HL.SPRcur && HL.SPRcur.complete && HL.SPRcur.naturalWidth > 0;
          return !!HL.classBody(cls, look) && !!HL.classAtk(cls, look);
        }, [cls]);
        if (!loaded) await page.waitForTimeout(100);
      }
      rec(`${name}: ภาพตัวละครและท่าโจมตีถูกโหลด (ไม่ใช้ภาพสำรอง)`, loaded);

      // ตรวจว่าตัวละครอยู่ในกรอบภาพ: ภาพที่มีตัวละครต่างจากภาพที่ซ่อนตัวละครพอสมควร
      await page.evaluate(() => { HL.player.dir = 'S'; window.HL_HIDE_ME = true; window.__tickStep(0); });
      const bg = await snap();
      await page.evaluate(() => { window.HL_HIDE_ME = false; window.__tickStep(0); });
      const fg = await snap();
      const ratio = await diffRatio(page, bg, fg);
      rec(`${name}: ตัวละครอยู่ในกรอบภาพ`, ratio > 0.02, 'สัดส่วนพิกเซลที่ต่าง=' + ratio.toFixed(3));

      const rowLabels = [], images = [];
      let started = true, count = 0;
      for (const [d, key] of DIRS) {
        const cells = {};
        await page.keyboard.down(key);
        await page.evaluate(() => { HL.update(0.035); window.__tickStep(0); });
        cells.walk0 = await snap();
        for (let k = 1; k <= 3; k++) {
          await page.evaluate(() => { HL.update(0.14); window.__tickStep(0); });
          cells['walk' + k] = await snap();
        }
        await page.keyboard.up(key);
        await page.evaluate(() => { HL.update(0.6); window.__tickStep(0); });
        cells.idle = await snap();

        const ok = await page.evaluate(() => HL.attack());
        started = started && ok === true;
        if (ok === true) {
          const pt = await page.evaluate(() => HL.PS.cast.sk.poseT);
          let prev = 0;
          for (const p of ATK_P) {
            const dt = (p - prev) * pt;
            await page.evaluate(([dt]) => { if (dt > 0) HL.update(dt); window.__tickStep(0); }, [dt]);
            cells['atk' + Math.round(p * 100)] = await snap();
            prev = p;
          }
          await page.evaluate(() => { HL.update(0.6); window.__tickStep(0); });
        }
        count += Object.keys(cells).length;
        rowLabels.push(d);
        for (const c of SHEET) images.push(cells[c] || null);
      }
      await page.evaluate(() => { HL.update(0.6); window.__tickStep(0); });
      rec(`${name}: ท่าโจมตีเริ่มได้ทุกทิศ`, started);
      rec(`${name}: จับภาพครบ ${4 * FRAMES.length} ภาพ`, count === 4 * FRAMES.length, 'ได้ ' + count);

      const sheet = await compose(page, rowLabels, SHEET, images, cw, ch);
      const outFile = path.join(outDir, 'grip_r119_' + tag + '_' + g + '.png');
      fs.writeFileSync(outFile, Buffer.from(sheet.split(',')[1], 'base64'));
      console.log('   แผ่นภาพ: ' + outFile);
    }
  }

  rec('ไม่มี JavaScript error ตลอดการทดสอบ', errors.length === 0, errors.slice(0, 3).join(' | ') || 'ไม่มี');
  const passed = results.filter(Boolean).length;
  console.log('\nสรุป: ' + passed + '/' + results.length + ' ผ่าน');
  await browser.close();
  srv.close();
  process.exit(passed === results.length ? 0 : 1);
})().catch(e => { console.error('ERROR', e.message); process.exit(1); });
