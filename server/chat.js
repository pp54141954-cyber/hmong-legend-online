// แชท (V2-R92): ช่องโซน / ปาร์ตี้ / กระซิบ — เซิร์ฟเวอร์ตัดสินทั้งหมด
// - ทำความสะอาดข้อความ (ลบอักขระควบคุม/มองไม่เห็น ยุบช่องว่าง) ยาวไม่เกิน MAX ตัวอักษร
// - จำกัดความถี่: ส่งติดกันได้ BURST ข้อความ แล้วเติม 1 ข้อความทุก REFILL วินาที · ข้อความซ้ำภายใน DUP_SEC วินาทีถูกปฏิเสธ
// - กรองคำหยาบเป็น *** (แก้รายการได้ที่ BAD_WORDS)
// - ชื่อผู้ส่งมาจากบัญชีบนเซิร์ฟเวอร์ (ปลอมไม่ได้) · ไม่บันทึกลงฐานข้อมูล เก็บ LOG_MAX ข้อความล่าสุดในหน่วยความจำให้แอดมินดู
const MAX = 80, BURST = 3, REFILL = 1.5, DUP_SEC = 10, LOG_MAX = 100;

// รายการคำต้องห้ามเบื้องต้น — เจ้าของเพิ่ม/ลดได้ (ตัวพิมพ์เล็ก ไม่ต้องเว้นวรรค)
// ภาษาไทยเลือกเฉพาะคำที่ไม่เป็นส่วนของคำปกติ (เช่น ไม่ใส่ "หี" เพราะอยู่ใน "หีบ")
const BAD_WORDS = ['เหี้ย', 'เหี้ยม', 'ควย', 'เย็ด', 'สัส', 'ระยำ', 'ชาติหมา', 'อีดอก', 'อีสัตว์', 'ไอ้สัตว์',
  'fuck', 'shit', 'bitch', 'cunt', 'asshole', 'dick', 'pussy', 'nigger', 'faggot'];

const CTRL = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g;

function clean(s) {
  if (typeof s !== 'string') return { r: 'empty' };
  const t = s.normalize('NFC').replace(CTRL, '').replace(/\s+/g, ' ').trim();
  if (!t) return { r: 'empty' };
  if ([...t].length > MAX) return { r: 'long' };
  return { text: t };
}

function filterBad(t) {
  let out = t;
  const low = t.toLowerCase();
  for (const w of BAD_WORDS) {
    let i = low.indexOf(w);
    while (i >= 0) { out = out.slice(0, i) + '*'.repeat(w.length) + out.slice(i + w.length); i = low.indexOf(w, i + w.length); }
  }
  return out;
}

const norm = s => String(s || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();

function createChat({ online, sim, send, log }) {
  const recent = [];
  const nameOf = p => p.c.name;

  function rate(p, text, now) {
    const st = p.chat || (p.chat = { tok: BURST, at: now, last: '', lastAt: -1e9 });
    st.tok = Math.min(BURST, st.tok + (now - st.at) / REFILL); st.at = now;
    if (st.tok < 1) return 'fast';
    if (text === st.last && now - st.lastAt < DUP_SEC) return 'dup';
    st.tok -= 1; st.last = text; st.lastAt = now;
    return 'ok';
  }

  function handle(p, m, nowMs) {
    if (!p || !p.c) return 'invalid';
    const ch = m.ch === 'party' ? 'party' : m.ch === 'w' ? 'w' : m.ch === 'zone' ? 'zone' : null;
    if (!ch) return 'invalid';
    const c = clean(m.text); if (c.r) return c.r;
    let target = null, members = null;
    if (ch === 'w') {
      const want = norm(m.to);
      if (!want) return 'no-target';
      target = [...online.values()].find(q => q.c && (norm(q.c.name) === want || norm(q.c.cname) === want));
      if (!target) return 'no-target';
      if (target === p) return 'self';
    }
    if (ch === 'party') {
      const pt = p.party && sim.parties.get(p.party);
      if (!pt) return 'no-party';
      members = [...pt.members].filter(q => online.get(q.id) === q);
    }
    const r = rate(p, c.text, nowMs / 1000); if (r !== 'ok') return r;
    const text = filterBad(c.text);
    const msg = { t: 'chat', ch, from: nameOf(p), fid: p.id, text };
    let to;
    if (ch === 'zone') to = [...online.values()].filter(q => q.c && q.c.zone === p.c.zone);
    else if (ch === 'party') to = members;
    else { msg.to = nameOf(target); to = [p, target]; }
    for (const q of to) send(q.ws, msg);
    recent.push({ t: Math.round(nowMs / 1000), ch, from: msg.from, to: msg.to || (ch === 'zone' ? p.c.zone : 'party'), text });
    if (recent.length > LOG_MAX) recent.shift();
    return 'ok';
  }

  return { handle, recent, clean, filterBad };
}

module.exports = { createChat, clean, filterBad, BAD_WORDS, MAX, BURST, REFILL, DUP_SEC };
