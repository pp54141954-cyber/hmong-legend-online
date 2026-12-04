// รวมภาพแผนที่ทุกโซนเป็นแผ่นเดียวให้เจ้าของตรวจ (V2-R86)
// รัน: node tools/map-gallery.js
// ผล: docs/evidence/maps_gallery.png          ภาพแผนที่ทุกโซนตามที่เกมใช้จริง
//     docs/evidence/maps_gallery_walls.png    ภาพเดียวกัน + ช่องที่เดินไม่ได้เป็นสีแดง (ผังชนจริงของเกม)
//     docs/evidence/maps_village2_history.png ประวัติแผนที่หมู่บ้านกางเขา
// โซนภาพวาด (maps/<zone>.webp) ใช้ไฟล์ภาพ · โซนวาดด้วยโค้ดใช้ภาพพื้นที่เกมสร้าง (Z.ground)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const ROOT = path.resolve(__dirname, '..'), GAME = path.join(ROOT, 'game');
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.js': 'text/javascript', '.json': 'application/json' };
const uri = f => 'data:image/' + (f.endsWith('.webp') ? 'webp' : 'png') + ';base64,' + fs.readFileSync(path.join(ROOT, f)).toString('base64');

(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(GAME, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(GAME) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await page.waitForFunction(() => window.HL && HL.player, null, { timeout: 20000 });
  await page.waitForTimeout(1500);

  // ข้อมูลแต่ละโซน: ชื่อ ภาพ ผังชน ทางเชื่อม
  const zones = await page.evaluate(async () => {
    const out = [];
    for (const id of Object.keys(HL.ZONES)) {
      HL.enterZone(id, HL.ZONES[id].start[0], HL.ZONES[id].start[1]); HL.setMons([]);
      await new Promise(r => setTimeout(r, 150));
      const Z = HL.Z, D = HL.ZONES[id];
      const blocked = []; for (let y = 0; y < HL.ROWS; y++) { let s = ''; for (let x = 0; x < HL.COLS; x++) s += HL.tileBlocked(x, y) ? '#' : '.'; blocked.push(s); }
      let ground = null; try { if (Z.ground && Z.ground.toDataURL) ground = Z.ground.toDataURL('image/png'); } catch (e) {}
      out.push({ id, name: D.name, painted: D.painted || null, ground, blocked, safe: !!D.safe && D.safe(0, 0) === true && D.safe(HL.COLS - 1, HL.ROWS - 1) === true });
    }
    return out;
  });
  for (const z of zones) if (z.painted) z.src = uri('game/maps/' + z.painted + '.webp');

  const sheet = (items, cols, cellW, opts) => page.evaluate(async ({ items, cols, cellW, opts }) => {
    const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
    const ims = await Promise.all(items.map(it => load(it.src)));
    const cellH = Math.round(cellW * 2 / 3) + 46, rows = Math.ceil(items.length / cols), pad = 12;
    const c = document.createElement('canvas'); c.width = cols * (cellW + pad) + pad; c.height = rows * (cellH + pad) + pad + 40;
    const k = c.getContext('2d'); k.fillStyle = '#15191a'; k.fillRect(0, 0, c.width, c.height);
    k.fillStyle = '#fff'; k.font = 'bold 22px sans-serif'; k.fillText(opts.title, pad, 30);
    items.forEach((it, i) => {
      const x = pad + (i % cols) * (cellW + pad), y = 40 + pad + Math.floor(i / cols) * (cellH + pad), h = Math.round(cellW * 2 / 3);
      k.fillStyle = '#222'; k.fillRect(x, y, cellW, h);
      if (ims[i]) { k.imageSmoothingEnabled = true; k.drawImage(ims[i], x, y, cellW, h); } else { k.fillStyle = '#f66'; k.font = '16px sans-serif'; k.fillText('ไม่มีภาพ', x + 10, y + 30); }
      if (opts.walls && it.blocked) { k.fillStyle = 'rgba(255,40,40,.42)'; const cw = cellW / it.blocked[0].length, ch = h / it.blocked.length;
        it.blocked.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) if (row[xx] === '#') k.fillRect(x + xx * cw, y + yy * ch, Math.ceil(cw), Math.ceil(ch)); }); }
      k.fillStyle = '#fff'; k.font = 'bold 17px sans-serif'; k.fillText(it.label, x, y + h + 20);
      k.fillStyle = '#9fb3a8'; k.font = '13px sans-serif'; k.fillText(it.sub, x, y + h + 39);
    });
    return c.toDataURL('image/png');
  }, { items, cols, cellW, opts });
  const save = (f, d) => { fs.writeFileSync(path.join(ROOT, f), Buffer.from(d.split(',')[1], 'base64')); console.log('saved', f); };

  const items = zones.map((z, i) => {
    const walk = z.blocked.join('').split('').filter(c => c === '.').length, all = z.blocked.length * z.blocked[0].length;
    return { src: z.src || z.ground, blocked: z.blocked, label: (i + 1) + '. ' + z.name + '  (' + z.id + ')',
      sub: (z.painted ? 'ภาพวาด maps/' + z.painted + '.webp' : 'วาดด้วยโค้ด') + ' · เดินได้ ' + Math.round(walk / all * 100) + '%' + (z.safe ? ' · เขตปลอดภัย' : '') };
  });
  save('docs/evidence/maps_gallery.png', await sheet(items, 4, 420, { title: 'แผนที่ทุกโซนที่เกมใช้อยู่ (' + items.length + ' โซน)' }));
  save('docs/evidence/maps_gallery_walls.png', await sheet(items, 4, 420, { title: 'ผังชนจริงของเกม — สีแดง = เดินไม่ได้', walls: true }));

  // ประวัติหมู่บ้านกางเขา
  const hist = [
    ['assets/maps_src/village2_painted_r75.webp', 'ภาพวาด (ที่เกมใช้ก่อน V2-R76)', 'V2-R15–R75 · กู้จาก git → assets/maps_src/village2_painted_r75.webp'],
    ['assets/maps_src/village2_before_tinytown.webp', 'Tiny Town รุ่นทดลองระหว่างทำ R76', 'ชื่อไฟล์ว่า before_tinytown แต่ถูกทับด้วยรุ่นทดลอง (แก้แล้ว R85)'],
    ['assets/maps_src/village2_tinytown.png', 'Tiny Town แบบแรก', 'V2-R76–R84'],
    ['assets/maps_src/village2_r84.png', 'แบบใหม่ (ใช้อยู่ตอนนี้)', 'V2-R85'],
  ].filter(h => fs.existsSync(path.join(ROOT, h[0]))).map(h => ({ src: uri(h[0]), label: h[1], sub: h[2] }));
  save('docs/evidence/maps_village2_history.png', await sheet(hist, 2, 560, { title: 'ประวัติแผนที่หมู่บ้านกางเขา' }));
  console.log(errors.length ? 'pageerrors: ' + errors.join(' | ') : 'no page errors');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
