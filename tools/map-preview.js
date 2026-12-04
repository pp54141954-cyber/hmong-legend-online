// ภาพตัวอย่างแผนที่ในเกมจริง (จำลอง Pixel 7) เพื่อเทียบก่อน/หลังก่อนเจ้าของอนุมัติ
// รัน: node tools/map-preview.js <โฟลเดอร์เกม> <โซน> <ไฟล์ผลลัพธ์.png> [x,y ...]
//   เช่น node tools/map-preview.js game village2 out_before.png 768,640 520,760
// ซ่อน HUD เพื่อให้เห็นแผนที่ชัด · ตัวละครยืนที่จุดที่ระบุ (ช่อง px ของโลก) · ภาพหลายจุดต่อกันแนวนอน
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');

const [dir, zone, out, ...pts] = process.argv.slice(2);
if (!dir || !zone || !out) { console.error('usage: node tools/map-preview.js <game-dir> <zone> <out.png> [x,y ...]'); process.exit(2); }
const root = path.resolve(dir);
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await page.waitForFunction(() => window.HL && HL.player, null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  const spots = pts.length ? pts.map(s => s.split(',').map(Number)) : [null];
  const shots = [];
  for (const sp of spots) {
    await page.evaluate(([zone, sp]) => {
      const Z = HL.ZONES[zone], [x, y] = sp || Z.start;
      HL.enterZone(zone, x, y); HL.player.dir = 'S'; HL.setMons([]);
      for (const el of document.body.querySelectorAll('body > *')) if (el.id !== 'c' && !el.contains(document.getElementById('c'))) el.style.visibility = 'hidden';
    }, [zone, sp]);
    await page.waitForTimeout(900);
    const f = out.replace(/\.png$/, '') + '_' + shots.length + '.png';
    await page.locator('#c').screenshot({ path: f }); shots.push(f);
  }
  // ต่อภาพแนวนอน
  const data = await page.evaluate(async srcs => {
    const ims = await Promise.all(srcs.map(s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; })));
    const W = ims.reduce((a, i) => a + i.width + 8, -8), H = Math.max(...ims.map(i => i.height));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const k = c.getContext('2d'); k.fillStyle = '#111'; k.fillRect(0, 0, W, H);
    let x = 0; for (const i of ims) { k.drawImage(i, x, 0); x += i.width + 8; } return c.toDataURL('image/png');
  }, shots.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')));
  fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
  for (const f of shots) fs.unlinkSync(f);
  console.log('saved', out, errors.length ? 'pageerrors: ' + errors.join(' | ') : 'no page errors');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
