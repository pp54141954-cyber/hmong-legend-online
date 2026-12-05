// ทดสอบระบบแชท (V2-R92)
// ส่วนที่ 1: ตัวกรองข้อความ (ไม่ใช้เบราว์เซอร์)
// ส่วนที่ 2: เซิร์ฟเวอร์จริง + 3 เครื่อง (Pixel 7, iPhone 13, Pixel 7) ผ่านหน้าจอเกมจริง
//   A กับ B อยู่โซนเดียวกัน · C ย้ายไปโซนอื่น · A กับ C ตั้งปาร์ตี้
// รัน: node tools/chat-test.js
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium, devices } = require('playwright');
const { createServer } = require('../server/server.js');
const CH = require('../server/chat.js');

const ROOT = path.resolve(__dirname, '..');
const results = [];
const rec = (name, pass, detail) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- ส่วนที่ 1 ----
{
  const zw = String.fromCharCode(0x200b), rtl = String.fromCharCode(0x202e);
  rec('ลบอักขระมองไม่เห็น/ควบคุม และยุบช่องว่าง', CH.clean('  สวัสดี' + zw + '   ครับ' + rtl + '\n').text === 'สวัสดี ครับ');
  rec('ข้อความว่างถูกปฏิเสธ', CH.clean('   ').r === 'empty' && CH.clean(zw + zw).r === 'empty');
  rec('ยาวเกิน 80 ตัวอักษรถูกปฏิเสธ (นับตามตัวอักษร)', CH.clean('ก'.repeat(80)).text && CH.clean('ก'.repeat(81)).r === 'long');
  rec('กรองคำหยาบไทย/อังกฤษเป็น ***', CH.filterBad('FuCk เหี้ย') === '**** *****');
  rec('ไม่กรองคำปกติที่มีบางส่วนคล้าย (หีบ สัสดี ไม่อยู่ในรายการ)', CH.filterBad('เปิดหีบสมบัติ') === 'เปิดหีบสมบัติ');
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-chat-'));
  const srv = createServer({ dbFile: path.join(dir, 'chat.db'), quiet: true, saveEverySec: 2, admins: ['chat_a'] });
  const port = await srv.listen(0);
  const browser = await chromium.launch();
  const errors = [];
  const join = async (dev, acc, cname) => {
    const ctx = await browser.newContext({ ...devices[dev] });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(acc + ': ' + e.message));
    await page.goto('http://127.0.0.1:' + port + '/');
    await page.waitForSelector('#net:not([hidden])', { timeout: 10000 });
    await page.fill('#netn', acc); await page.fill('#netp', 'secret123'); await page.click('#netreg');
    await page.waitForSelector('#cstart #nmin', { timeout: 15000 });
    await page.fill('#cstart #nmin', cname); await page.click('#cstart #nmgo');
    await page.waitForSelector('#cstart button[aria-label="อาชีพ นักดาบ"]', { timeout: 8000 });
    await page.click('#cstart button[aria-label="อาชีพ นักดาบ"]'); await page.click('#cstart [data-g="m"]'); await page.click('#csgo');
    await page.waitForSelector('#atgo', { timeout: 8000 }); await page.click('#atgo');
    await page.waitForFunction(() => { const c = document.getElementById('cstart'); return !c || c.hidden || getComputedStyle(c).display === 'none'; }, null, { timeout: 20000 });
    await page.waitForFunction(() => HLNET.state === 'online' && !document.getElementById('chb').hidden, null, { timeout: 15000 });
    return page;
  };
  const A = await join('Pixel 7', 'Chat_A', 'ChatA');
  const B = await join('iPhone 13', 'Chat_B', 'ChatB');
  const C = await join('Pixel 7', 'Chat_C', 'ChatC');
  await sleep(800);
  const logText = p => p.evaluate(() => HLCHAT.state.log.map(l => l.ch + '|' + (l.from || '') + '|' + l.text).join('\n'));
  const typeSend = async (p, text) => { await p.click('#chb'); await p.fill('#chat input', text); await p.click('#chat .chin button'); await sleep(500); };

  rec('ปุ่ม 💬 แสดงเมื่อออนไลน์', await A.isVisible('#chb'));
  // C ย้ายไปโซนอื่น
  await C.evaluate(() => HLNET.send({ t: 'warp', zone: 'field2' }));
  await C.waitForFunction(() => HL.Z.id === 'field2', null, { timeout: 8000 });

  // 1) โซน
  await A.click('#chb');
  const opened = await A.evaluate(() => ({ open: !document.getElementById('chat').hidden, focus: document.activeElement && document.activeElement.closest('#chat') !== null, block: document.body.classList.contains('chatting') }));
  rec('แตะ 💬 เปิดกล่องแชท โฟกัสช่องพิมพ์ และปิดการควบคุมเกมไว้', opened.open && opened.focus && opened.block, JSON.stringify(opened));
  const x0 = await A.evaluate(() => HL.player.x);
  await A.keyboard.press('d'); await A.keyboard.press('ArrowRight'); await sleep(300);
  rec('ระหว่างพิมพ์ ตัวละครไม่เดิน (กด d / ลูกศร ไปที่ช่องพิมพ์)', Math.abs(await A.evaluate(() => HL.player.x) - x0) < 1);
  await A.fill('#chat input', 'สวัสดีทุกคน <b>ตัวหนา</b>'); await A.click('#chat .chin button'); await sleep(700);
  const bLog = await logText(B), cLog = await logText(C);
  rec('ช่องโซน: B (โซนเดียวกัน) ได้รับข้อความ พร้อมชื่อผู้ส่งจากเซิร์ฟเวอร์', bLog.includes('zone|Chat_A|สวัสดีทุกคน <b>ตัวหนา</b>'), bLog.split('\n').pop());
  rec('ช่องโซน: C (คนละโซน) ไม่ได้รับ', !cLog.includes('สวัสดีทุกคน'));
  rec('แท็ก HTML แสดงเป็นตัวอักษรธรรมดา (ไม่สร้างแท็กใหม่)', await B.evaluate(() => { HLCHAT.open(); const ok = !document.querySelector('#chat .chlog b') && document.querySelector('#chat .chlog').textContent.includes('<b>ตัวหนา</b>'); HLCHAT.close(); return ok; }));
  rec('ฟองคำพูดเหนือหัว A บนจอ B', await B.evaluate(id => HLNET.bubbles.has(id), await A.evaluate(() => HLNET.id)));
  await B.evaluate(() => HLCHAT.close());
  await A.evaluate(() => HLCHAT.close());
  await A.evaluate(() => HLCHAT.send({ ch: 'zone', text: 'ข้อความที่สอง' })); await sleep(500);
  const badge = await B.evaluate(() => { const n = document.getElementById('chn'); return { vis: !n.hidden, t: n.textContent }; });
  await B.evaluate(() => HLCHAT.open()); const badge2 = await B.evaluate(() => document.getElementById('chn').hidden); await B.evaluate(() => HLCHAT.close());
  rec('ปิดกล่องแชทอยู่ → ปุ่ม 💬 แสดงตัวเลขข้อความใหม่ และหายเมื่อเปิด', badge.vis && +badge.t >= 1 && badge2, JSON.stringify(badge));
  await B.screenshot({ path: path.join(ROOT, 'docs/evidence/chat_r92_bubble_B.png') });

  // 2) ปาร์ตี้ (A ชวน C ซึ่งอยู่คนละโซน)
  await A.evaluate(() => HLNET.send({ t: 'party', op: 'invite', name: 'Chat_C' })); await sleep(500);
  await C.evaluate(() => HLNET.send({ t: 'party', op: 'accept' })); await sleep(800);
  await A.click('#chb'); await A.fill('#chat input', '/p นัดเจอที่ทุ่งน้ำตก'); await A.click('#chat .chin button'); await sleep(700);
  rec('ช่องปาร์ตี้ (/p): C ได้รับแม้อยู่คนละโซน', (await logText(C)).includes('party|Chat_A|นัดเจอที่ทุ่งน้ำตก'));
  rec('ช่องปาร์ตี้: B (ไม่อยู่ในปาร์ตี้) ไม่ได้รับ', !(await logText(B)).includes('นัดเจอ'));
  const noParty = await B.evaluate(async () => { HLCHAT.send({ ch: 'party', text: 'ทดสอบ' }); await new Promise(r => setTimeout(r, 500)); return HLCHAT.state.log.slice(-1)[0]; });
  rec('ไม่มีปาร์ตี้แล้วส่งช่องปาร์ตี้ → แจ้งผู้ส่ง', noParty && noParty.ch === 'sys' && noParty.text.includes('ปาร์ตี้'), JSON.stringify(noParty));

  // 3) กระซิบ
  await A.fill('#chat input', '/w ChatB ลับเฉพาะนะ'); await A.click('#chat .chin button'); await sleep(700);
  rec('กระซิบด้วยชื่อตัวละคร (/w ChatB): B ได้รับ', (await logText(B)).includes('w|Chat_A|ลับเฉพาะนะ'));
  rec('กระซิบ: C ไม่ได้รับ · ผู้ส่งเห็นข้อความของตัวเอง', !(await logText(C)).includes('ลับเฉพาะ') && (await logText(A)).includes('w|Chat_A|ลับเฉพาะนะ'));
  await A.fill('#chat input', '/w ไม่มีคนนี้ สวัสดี'); await A.click('#chat .chin button'); await sleep(600);
  rec('กระซิบหาชื่อที่ไม่ออนไลน์ → แจ้งผู้ส่ง', (await logText(A)).includes('ไม่พบผู้เล่นชื่อนี้'));

  // 4) กันสแปม / ข้อความแปลก (ส่งตรงไปเซิร์ฟเวอร์ ข้ามการตรวจในเครื่อง)
  await sleep(4600); // เติมโควตากลับเต็ม
  const before = (await logText(B)).split('\n').length;
  await A.evaluate(() => { for (let i = 0; i < 6; i++) HLCHAT.send({ ch: 'zone', text: 'รัว ' + i }); }); await sleep(800);
  const got = (await logText(B)).split('\n').filter(l => l.includes('|รัว ')).length;
  rec('ส่งรัว 6 ข้อความ → ผ่านแค่ 3 ที่เหลือถูกปฏิเสธ', got === 3 && (await logText(A)).includes('ส่งเร็วเกินไป'), 'ได้รับ ' + got);
  await sleep(4600);
  await A.evaluate(() => { HLCHAT.send({ ch: 'zone', text: 'ซ้ำ' }); HLCHAT.send({ ch: 'zone', text: 'ซ้ำ' }); }); await sleep(600);
  rec('ข้อความซ้ำภายใน 10 วินาทีถูกปฏิเสธ', (await logText(B)).split('\n').filter(l => l.endsWith('|ซ้ำ')).length === 1 && (await logText(A)).includes('ซ้ำเร็วเกินไป'));
  await sleep(1600);
  await A.evaluate(() => HLCHAT.send({ ch: 'zone', text: 'ย'.repeat(81) })); await sleep(500);
  rec('ข้อความยาว 81 ตัวอักษรถูกปฏิเสธ', (await logText(A)).includes('ยาวเกิน 80'));
  await A.evaluate(() => HLCHAT.send({ ch: 'zone', text: 'shit มาก' })); await sleep(600);
  rec('คำหยาบถูกแทนด้วย *** ก่อนถึงผู้รับ', (await logText(B)).includes('|**** มาก'));
  await A.evaluate(() => HLCHAT.send({ ch: 'zone', text: 'x', from: 'แอดมินปลอม' })); await sleep(600);
  rec('ปลอมชื่อผู้ส่งไม่ได้ (ชื่อมาจากบัญชีบนเซิร์ฟเวอร์)', (await logText(B)).includes('zone|Chat_A|x') && !(await logText(B)).includes('แอดมินปลอม'));
  rec('ไม่บันทึกลงฐานข้อมูล · เก็บในหน่วยความจำไม่เกิน 100', srv.chat.recent.length > 0 && srv.chat.recent.length <= 100 && !fs.readdirSync(dir).some(f => fs.readFileSync(path.join(dir, f)).includes(Buffer.from('ลับเฉพาะนะ'))));

  // 5) แอดมินดูแชทล่าสุด
  const adm = await A.evaluate(async () => { document.getElementById('admb').click(); await new Promise(r => setTimeout(r, 200)); document.getElementById('ad-chat').click(); await new Promise(r => setTimeout(r, 700)); const b = document.getElementById('ad-chatlog'); return b ? b.textContent : null; });
  rec('แอดมินเปิด "ดูแชทล่าสุด" ได้', adm && adm.includes('ลับเฉพาะนะ'), adm && adm.split('\n').length + ' บรรทัด');
  const nonAdm = await B.evaluate(async () => { HLNET.send({ t: 'adm', op: 'chatlog' }); await new Promise(r => setTimeout(r, 500)); return !document.getElementById('ad-chatlog'); });
  rec('ผู้เล่นทั่วไปขอแชทล่าสุดไม่ได้', nonAdm);

  // 6) คีย์บอร์ด Enter / Esc
  await B.keyboard.press('Enter'); await sleep(200);
  const eOpen = await B.evaluate(() => !document.getElementById('chat').hidden);
  await B.keyboard.press('Escape'); await sleep(200);
  const eClose = await B.evaluate(() => document.getElementById('chat').hidden && !document.body.classList.contains('chatting'));
  rec('Enter เปิดแชท · Esc ปิดแล้วควบคุมเกมได้ต่อ', eOpen && eClose);
  await A.evaluate(() => { document.getElementById('admb').click(); HLCHAT.open(); HLCHAT.state.tab = 'all'; });
  await A.evaluate(() => HLCHAT.open());
  await A.screenshot({ path: path.join(ROOT, 'docs/evidence/chat_r92_panel_A.png') });

  rec('ไม่มี JavaScript error', errors.length === 0, errors.slice(0, 3).join(' | ') || 'ไม่มี');
  await browser.close(); await srv.close();
  const pass = results.filter(Boolean).length;
  console.log('\nสรุป: ' + pass + '/' + results.length + ' ผ่าน');
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
