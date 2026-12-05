// ทดสอบโซนทุ่งกว้าง (V2-R103) — ใช้ได้ทั้งเกมจริงและสำเนาเกมที่ยังไม่อนุมัติ
// ทุกทางออก: จากจุดเริ่ม แตะเดินไป (walkTo หาทางบนผังชน) → ย้ายไปโซนปลายทางถูก · ไม่เข้าช่องชนระหว่างทาง
// ทุกทางเข้าจากโซนอื่น: ยืนบนทางออกของโซนต้นทาง → มาถึงโซนนี้ที่จุดลง เดินได้ และไม่ถูกส่งกลับเอง
// จุดเกิดมอนสเตอร์ทุกจุดอยู่บนช่องเดินได้
// รัน: node tools/open-zone-test.js <โฟลเดอร์เกม> <โซน> [ภาพหลักฐาน.png]
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const [dir, zone, shot] = process.argv.slice(2);
const GAME = path.resolve(dir || 'game');
const TY = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const results = []; const rec = (n, p, d) => { results.push(!!p); console.log((p ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(GAME, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); if (!f.startsWith(GAME) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TY[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await chromium.launch(); const errs = [];
  const p = await (await b.newContext({ ...devices['Pixel 7'] })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForFunction(() => window.HL && HL.player); await p.waitForTimeout(1200);
  // ทดสอบทางเชื่อมโซนเท่านั้น: มอนสเตอร์ไม่ไล่ และตัวละครไม่ตาย (กันถูกฆ่าตอนยืนรอบนทางออก → เกิดใหม่ที่หมู่บ้าน)
  const calm = () => p.evaluate(() => { for (const m of HL.mons) { m.c = Object.assign({}, m.c, { aggro: 0 }); m.state = 'idle'; } HL.PS.dead = false; HL.PS.maxHp = HL.PS.hp = 1e6; });
  const info = await p.evaluate(z => { const Z = HL.ZONES[z]; const ins = []; for (const [k, o] of Object.entries(HL.ZONES)) for (const e of o.exits || []) if (e.to === z) ins.push({ from: k, e }); return { exits: Z.exits, start: Z.start, spawns: Z.spawns, ins }; }, zone);
  // จุดเกิดมอนสเตอร์
  await p.evaluate(([z, s]) => HL.enterZone(z, s[0], s[1]), [zone, info.start]); await sleep(500);
  const badSp = await p.evaluate(sp => sp.filter(s => HL.boxBlocked((s.tx + .5) * 32, (s.ty + .5) * 32)).map(s => s.type), info.spawns);
  rec('จุดเกิดมอนสเตอร์ ' + info.spawns.length + ' จุดอยู่บนช่องเดินได้', badSp.length === 0, badSp.join(','));
  rec('จุดเริ่มเดินได้', !(await p.evaluate(s => HL.boxBlocked(s[0], s[1]), info.start)));
  for (const e of info.exits) {
    await p.evaluate(([z, s]) => HL.enterZone(z, s[0], s[1]), [zone, info.start]); await sleep(400); await calm();
    const r = await p.evaluate(async ([z, e]) => { HL.walkTo((e.x + e.w / 2) * 32, (e.y + e.h / 2) * 32); const t0 = performance.now(); let bad = 0;
      while (HL.Z.id === z && performance.now() - t0 < 40000) { await new Promise(r => setTimeout(r, 100)); if (HL.Z.id === z && HL.boxBlocked(HL.player.x, HL.player.y)) bad++; for (const m of HL.mons) { m.state = 'idle'; } HL.PS.hp = HL.PS.maxHp; }
      return { to: HL.Z.id, sec: +((performance.now() - t0) / 1000).toFixed(1), bad }; }, [zone, e]);
    rec('เดินไปทางออก (' + e.x + ',' + e.y + ') → ' + e.to, r.to === e.to && r.bad === 0, JSON.stringify(r));
  }
  for (const { from, e } of info.ins) {
    // ยืนบนทางออกของโซนต้นทาง (รอพ้นเวลากันย้ายซ้ำ 1 วิ) แล้วขยับเล็กน้อย — เกมตรวจทางออกตอนเดิน
    await p.evaluate(([f, e]) => HL.enterZone(f, (e.x + .5) * 32, (e.y + .5) * 32), [from, e]); await calm(); await sleep(1300);
    await p.keyboard.down('ArrowUp'); await sleep(60); await p.keyboard.up('ArrowUp'); await sleep(300); await calm(); await sleep(1500);
    const r = await p.evaluate(() => ({ z: HL.Z.id, tx: Math.floor(HL.player.x / 32), ty: Math.floor(HL.player.y / 32), blocked: HL.boxBlocked(HL.player.x, HL.player.y) }));
    rec('เข้าจาก ' + from + ' (' + e.x + ',' + e.y + ') → ถึง ' + zone + ' ช่อง (' + e.tx + ',' + e.ty + ') เดินได้ ไม่ถูกส่งกลับ', r.z === zone && r.tx === e.tx && r.ty === e.ty && !r.blocked, JSON.stringify(r));
  }
  if (shot) { await p.evaluate(([z, s]) => HL.enterZone(z, s[0], s[1]), [zone, info.start]); await sleep(800); await p.evaluate(() => HL.fullMapOpen()); await sleep(400); await p.screenshot({ path: shot }); }
  rec('ไม่มีข้อผิดพลาดในหน้าเว็บ', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close(); srv.close();
  const n = results.filter(Boolean).length; console.log(n + '/' + results.length + ' PASS'); process.exit(n === results.length ? 0 : 1);
})();
