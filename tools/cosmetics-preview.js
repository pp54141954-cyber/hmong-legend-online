// ภาพตัวอย่างชุดแต่งกาย Modular (ยังไม่ใส่เกม): node tools/cosmetics-preview.js → docs/evidence/cosmetics_r112_<wings|acc|hair>.png
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'); const TY = { '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.html': 'text/html; charset=utf-8' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TY[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(0, async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  for (const [mode, cls] of [['wings', ''], ['acc', ''], ['hair', 'fighter_m,healer_f,mage_m,archer_f,assassin_m,spirit_f,guardian_m']]) {
    await p.goto('http://127.0.0.1:' + srv.address().port + '/tools/cosmetics_preview/index.html?mode=' + mode + (cls ? '&cls=' + cls : '')); await p.waitForFunction(() => document.title === 'done', null, { timeout: 15000 });
    const out = path.join(ROOT, 'docs/evidence/cosmetics_r112_' + mode + '.png'); await (await p.$('#c')).screenshot({ path: out }); console.log('saved', path.relative(ROOT, out));
  }
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); await b.close(); srv.close();
});
