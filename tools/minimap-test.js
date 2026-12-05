// ทดสอบมินิแมพ (V2-R96): แสดงบนจอมือถือ ไม่ทับปุ่มอื่น · วาดภาพแผนที่ · จุดตัวละครตรงตำแหน่ง · แตะขยาย/ย่อ · เปลี่ยนโซนแล้วเปลี่ยนตาม
// รัน: node tools/minimap-test.js [โฟลเดอร์เกม]
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const GAME = path.resolve(process.argv[2] || path.join(__dirname, '..', 'game'));
const TY = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const results = []; const rec = (n, p, d) => { results.push(!!p); console.log((p ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(GAME, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); if (!f.startsWith(GAME) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TY[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await chromium.launch(); const errs = [];
  for (const dev of ['Pixel 7', 'iPhone 13']) {
    const p = await (await b.newContext({ ...devices[dev] })).newPage(); p.on('pageerror', e => errs.push(dev + ': ' + e.message));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForFunction(() => window.HL && HL.player); await p.waitForTimeout(1200);
    const box = await p.evaluate(() => { const r = document.getElementById('mmap').getBoundingClientRect(); const hit = []; for (const id of ['sndb', 'wmb', 'pad', 'atk', 'dash']) { const e = document.getElementById(id); if (!e || e.hidden) continue; const q = e.getBoundingClientRect(); if (q.width && !(q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom)) hit.push(id); } return { w: r.width, h: r.height, inView: r.right <= innerWidth && r.bottom <= innerHeight && r.top >= 0, hit }; });
    rec(dev + ': มินิแมพแสดงในจอ ไม่ทับปุ่ม', box.w >= 100 && box.inView && box.hit.length === 0, JSON.stringify(box));
    // จุดตัวละคร: หาพิกเซลสีเหลืองบนมินิแมพ เทียบตำแหน่งที่คาด
    const dot = await p.evaluate(async () => {
      HL.enterZone('village2', 400, 700); HL.setMons([]); await new Promise(r => setTimeout(r, 900));
      const c = document.getElementById('mmap'), k = c.getContext('2d');
      const grab = (x, y) => { HL.player.x = x; HL.player.y = y; HL.drawMinimap(); return k.getImageData(0, 0, c.width, c.height).data; };
      const A = grab(400, 700), B = grab(1200, 200); HL.player.x = 400; HL.player.y = 700;
      // จุดของเรา = พิกเซลเหลืองที่มีในภาพ A แต่หายไปในภาพ B (ไม่นับสีเหลืองของทาง/กรอบทางออกที่อยู่กับที่)
      let sx = 0, sy = 0, n = 0, nonblank = 0;
      for (let i = 0; i < A.length; i += 4) { const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width);
        if (A[i] > 230 && A[i + 1] > 200 && A[i + 2] < 120 && Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 60) { sx += x; sy += y; n++; }
        if (A[i] + A[i + 1] + A[i + 2] > 60) nonblank++; }
      return { n, x: sx / n / c.width, y: sy / n / c.height, ex: 400 / (HL.COLS * HL.T), ey: 700 / (HL.ROWS * HL.T), fill: nonblank / (A.length / 4) };
    });
    rec(dev + ': วาดภาพแผนที่บนมินิแมพ', dot.fill > .9, 'มีภาพ ' + Math.round(dot.fill * 100) + '%');
    rec(dev + ': จุดเหลืองของเราตรงตำแหน่ง (คลาด ≤ 3%)', dot.n > 5 && Math.abs(dot.x - dot.ex) < .03 && Math.abs(dot.y - dot.ey) < .03, JSON.stringify(dot));
    const w0 = box.w; await p.tap('#mmap'); await p.waitForTimeout(300);
    const w1 = await p.evaluate(() => document.getElementById('mmap').getBoundingClientRect().width);
    const pos0 = await p.evaluate(() => ({ x: HL.player.x, y: HL.player.y }));
    await p.tap('#mmap'); await p.waitForTimeout(300);
    const w2 = await p.evaluate(() => document.getElementById('mmap').getBoundingClientRect().width);
    const pos1 = await p.evaluate(() => ({ x: HL.player.x, y: HL.player.y }));
    rec(dev + ': แตะขยาย แตะอีกครั้งย่อ และไม่ทำให้ตัวละครเดิน', w1 > w0 * 1.8 && Math.abs(w2 - w0) < 2 && pos0.x === pos1.x && pos0.y === pos1.y, [w0, w1, w2].map(Math.round).join(' → '));
    const zoneSw = await p.evaluate(async () => { const g = () => { HL.drawMinimap(); const c = document.getElementById('mmap'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; }; const a = g(); HL.enterZone('field2', HL.ZONES.field2.start[0], HL.ZONES.field2.start[1]); await new Promise(r => setTimeout(r, 1500)); const b = g(); let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) > 40; return d / (a.length / 4); });
    rec(dev + ': เปลี่ยนโซนแล้วมินิแมพเปลี่ยนตาม', zoneSw > .3, Math.round(zoneSw * 100) + '% ของพิกเซลเปลี่ยน');
    const mon = await p.evaluate(async () => { await new Promise(r => setTimeout(r, 300)); HL.drawMinimap(); const c = document.getElementById('mmap'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] < 110 && d[i + 2] < 110) n++; return { mons: HL.mons.length, red: n }; });
    rec(dev + ': มีจุดแดงของมอนสเตอร์', mon.mons > 0 && mon.red > mon.mons * 3, JSON.stringify(mon));
  }
  rec('ไม่มี JavaScript error', errs.length === 0, errs.slice(0, 3).join(' | ') || 'ไม่มี');
  await b.close(); srv.close();
  const pass = results.filter(Boolean).length; console.log('\nสรุป: ' + pass + '/' + results.length + ' ผ่าน'); process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
