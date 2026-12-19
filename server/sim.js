// การจำลองโลกเกมบนเซิร์ฟเวอร์: มอนสเตอร์ การต่อสู้ รางวัล HP การตาย
// ตรรกะแปลงมาจาก game/index.html (updMon, release, damageMon, gain, hitPlayer) — ส่วนภาพ/เอฟเฟกต์อยู่ในเครื่องผู้เล่น
'use strict';
const W = require('../shared/world.js');
const { T, CFG, Combat, BLOCKT, ZONES, SKILL_TABLE } = W;

// ---------- ตารางสกิลจาก CSV (data/Hmong_Legend_All_8_Class_Skills.csv = SKILL_TABLE ในเกม) ----------
// แถว: [อาชีพ, สาย, ชื่อ, 'a'|'p', สกิลเริ่มต้น, ขั้น, Job ปลดล็อก, ระดับสูงสุด, โบนัสต่อระดับ]
// อาชีพ (V2-R27): 8 อาชีพจาก SKILL_TABLE — เปลี่ยนได้ในเขตปลอดภัย, ระดับสกิลเก็บแยกตามชื่อสกิล (สกิลเริ่มต้นชื่อเดียวกันใช้ร่วมกัน)
const CLASSES = [...new Set(SKILL_TABLE.map(r => r[0]))], CLASS = 'นักดาบ';
const ROWS = {}, BYNAME = {}, ACTIVE = {};
for (const cls of CLASSES) {
  ROWS[cls] = SKILL_TABLE.filter(r => r[0] === cls).map(r => ({ cls: r[0], path: r[1], name: r[2], type: r[3], start: r[4], tier: r[5], job: r[6], max: r[7], bonus: String(r[8] || '').trim() }));
  BYNAME[cls] = new Map(ROWS[cls].map(r => [r.name, r]));
  ACTIVE[cls] = ROWS[cls].filter(r => r.type === 'a' && r.name !== 'ท่าพื้นฐาน').map(r => r.name); // ช่อง 1–11 เรียงเหมือน CFG.skills (ท่าแบบชั่วคราว = กลไกเดียวกับนักดาบ)
}
const SKROWS = ROWS[CLASS], SKBYNAME = BYNAME[CLASS];
const clsOf = p => (ROWS[p.c.cls] ? p.c.cls : CLASS);
const skName = (p, i) => ACTIVE[clsOf(p)][i - 1];
// โบนัสต่อระดับ เช่น "พลังโจมตีกายภาพ 2 %" → {key:'พลังโจมตีกายภาพ', per:0.02}
const parseBonus = b => { const m = /^(.*?)\s+([\d.]+)\s*(%|จุดเปอร์เซ็นต์)$/.exec(b); return m ? { key: m[1].trim(), per: +m[2] / 100 } : null; };
// โบนัสที่เกมมีระบบรองรับแล้ว → ชื่อภายใน; ที่เหลือบันทึกระดับไว้แต่ยังไม่มีผล
const BONUS_KEYS = { 'พลังโจมตีกายภาพ': 'atkPct', 'พลังชีวิตสูงสุด': 'hpPct', 'โอกาสคริติคอล': 'crit', 'ความเสียหายสกิล': 'skillDmg',
  'ระยะเวลาบัฟและสถานะที่สร้าง': 'dur', 'รัศมีสกิลพื้นที่': 'radius', 'ความเร็วเคลื่อนที่': 'spd', 'ความเร็วฟื้นคูลดาวน์': 'cdr', 'มานาสูงสุด': 'mpPct', 'พลังงานสูงสุด': 'mpPct', 'พลังโจมตีเวท': 'matkPct' };
const SKILL_POINTS = job => Math.min(50, job); // 1 แต้มเริ่มต้น + 1 แต้มต่อ Job เลเวลอัป (สูงสุด 50)
const DV = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };
const HW = 8, HH = 5;

function makeZone(id) {
  const G = W.buildGrid(id);
  const tileBlocked = (x, y) => !W.inb(x, y) || BLOCKT.has(G.g[y][x]) || G.blocked.has(x + ',' + y);
  const pBlocked = (x, y) => tileBlocked(Math.floor(x / T), Math.floor(y / T));
  const boxBlocked = (x, y) => pBlocked(x - HW, y - HH) || pBlocked(x + HW, y - HH) || pBlocked(x - HW, y + HH) || pBlocked(x + HW, y + HH);
  const inSafe = (x, y) => G.D.safe(Math.floor(x / T), Math.floor(y / T));
  const findFree = (tx, ty) => {
    for (let r = 0; r < 9; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const x = tx + i, y = ty + j;
      if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => !tileBlocked(x + a, y + b))) return [(x + .5) * T, (y + .5) * T];
    }
    return [tx * T, ty * T];
  };
  const mons = [];
  let nid = 1;
  // บอส (V2-R16): เริ่มแบบซ่อน แล้ว step() เปิดตามช่วงเวลา
  (CFG.bosses[id] || []).forEach(b => {
    const c = CFG.monsters[b.type], [hx, hy] = findFree(b.tx, b.ty);
    mons.push({ id: nid++, type: b.type, c, when: b.when, away: true, x: hx, y: hy, hx, hy, hp: c.hp, state: 'dead', t: 9, atkT: 0, dir: 'S', wx: hx, wy: hy, respT: 1e9, markT: 0, markBonus: 0, target: null });
  });
  (G.D.spawns || []).forEach(sp => {
    const c = CFG.monsters[sp.type];
    for (let i = 0; i < sp.count * (G.D.painted ? CFG.spawnMul : 1); i++) { // V2-R23: จำนวนมากขึ้น วางเป็นวง (ตรงกับเกม)
      const o = CFG.spawnOff(i), [hx, hy] = findFree(sp.tx + o[0], sp.ty + o[1]);
      mons.push({ id: nid++, type: sp.type, c, x: hx, y: hy, hx, hy, hp: c.hp, state: 'idle', t: Math.random() * 2, atkT: 0, dir: 'S', wx: hx, wy: hy, respT: 0, markT: 0, markBonus: 0, target: null });
    }
  });
  return { id, G, mons, tileBlocked, pBlocked, boxBlocked, inSafe, pending: [], shots: [], events: [] };
}

function createSim({ rand = Math.random } = {}) {
  let simSeconds = 0;
  let timeOff = 0, WT = CFG.worldClock(Date.now() / 1000); // นาฬิกาโลก (ทดสอบเลื่อนเวลาได้ด้วย setTimeOffset)
  // rand เปลี่ยนได้ (setRand) สำหรับฉากทดสอบ
  const zones = {};
  for (const id of Object.keys(ZONES)) zones[id] = makeZone(id);
  const players = new Set();

  // ---------- ผู้เล่น ----------
  // ค่าสถานะ = ฐานตามเลเวล + อุปกรณ์ที่ใส่
  function stats(p) {
    const P = CFG.player, eq = p.c.eq || {};
    let atk = 0, def = 0, hp = 0, spd = 0;
    for (const [sl, id] of Object.entries(eq)) { const it = id && CFG.items[id]; if (it) { const up = sl === 'weapon' ? 1 + CFG.enhance.powerPerLv * eqEnh(p, 'weapon') : 1; atk += (it.atk || 0) * up; def += it.def || 0; hp += it.hp || 0; spd += it.spd || 0; } } // อาวุธตีบวกได้ ATK เพิ่มตามระดับ (V2-R78)
    const B = p.bon = skillBonus(p), S = CFG.stats.bonus(p.c.st); // แต้มสเตตัส: ATK/HP/DEF บวกก่อนคูณโบนัส %, AGI/LUK รวมในโบนัส
    const sword = clsOf(p) === CLASS ? CFG.swordPerk(eq.weapon) : null;
    B.spd += S.spd + spd + (sword?.speed || 0) / 100; B.cdr += S.cdr; B.crit += S.crit; B.critDmg = S.critDmg; // spd จากอุปกรณ์ (ปีก V2-R113)
    p.maxHp = Math.round((P.baseHP + (p.c.lv - 1) * P.hpPerLv + hp + S.hp) * (1 + B.hpPct)); p.atk = Math.round((P.baseAtk + (p.c.lv - 1) * P.atkPerLv + atk + S.atk) * (1 + B.atkPct)); p.matk = Math.round(S.matk * (1 + B.matkPct)); p.def = def + S.def;
    if (p.hp > p.maxHp) p.hp = p.maxHp;
    p.maxMp = CFG.mp.maxFor(clsOf(p), p.c.lv, B.mpPct); if (p.maxMp) p.maxMp += S.mp; if (p.mp > p.maxMp) p.mp = p.maxMp; // พลังเวท (MP) V2-R86: อาชีพที่ไม่มี MP ได้ 0
  }

  // ---------- สกิล / แต้มอัปสกิล ----------
  const skLv = (p, name) => (p.c.sk && p.c.sk[name]) || 0;
  // แต้มที่ใช้ = ระดับที่เพิ่มเกินระดับฟรี (สกิลเริ่มต้นได้ระดับ 1 ฟรี)
  const spentPoints = p => ROWS[clsOf(p)].reduce((n, r) => n + Math.max(0, skLv(p, r.name) - (r.start ? 1 : 0)), 0);
  const freePoints = p => SKILL_POINTS(p.c.job) - spentPoints(p);
  // สกิลติดตัว: โบนัสชื่อเดียวกันบวกกันข้ามสาย (ตามคำอธิบายใน CSV)
  function skillBonus(p) {
    const B = { atkPct: 0, hpPct: 0, crit: 0, skillDmg: 0, dur: 0, radius: 0, spd: 0, cdr: 0, mpPct: 0, matkPct: 0, other: {} };
    for (const r of ROWS[clsOf(p)]) {
      const lv = skLv(p, r.name); if (r.type !== 'p' || !lv) continue;
      const b = parseBonus(r.bonus); if (!b) continue;
      const k = BONUS_KEYS[b.key];
      if (k) B[k] += b.per * lv; else B.other[b.key] = (B.other[b.key] || 0) + b.per * lv;
    }
    return B;
  }
  // แต้มสเตตัส: เซิร์ฟเวอร์ตรวจแต้มคงเหลือทุกครั้ง
  const statFree = p => CFG.stats.free(p.c.lv, p.c.st);
  function statOp(p, op, k, n) {
    if (op === 'reset') {
      if (!CFG.stats.used(p.c.st)) return 'invalid'; // ไม่มีแต้มที่ลงไว้: ไม่รีเซ็ตและไม่หักเงิน
      const cost = p.c.lv > CFG.stats.reset.freeLv ? CFG.stats.reset.gold : 0; // ถึงเลเวล 50 รีเซ็ตฟรี สูงกว่านั้นหักเงิน (V2-R108)
      if ((p.c.gold || 0) < cost) return 'no-gold';
      if (cost) { p.c.gold -= cost; p.bagDirty = true; }
      p.c.st = CFG.stats.clean({}); stats(p); p.skDirty = true; p.dirty = true; return 'ok';
    }
    if (op !== 'up' || !CFG.stats.keys.includes(k)) return 'invalid';
    n = Math.max(1, Math.min(10, Math.floor(+n || 1)));
    const v0 = p.c.st[k] || 0; // V2-R110: ราคาแต้มขึ้นตามค่าที่ลงแล้ว (ดู CFG.stats.costUp)
    if (CFG.stats.costUp(v0, n) > statFree(p)) return 'no-points';
    if (v0 + n > CFG.stats.max) return 'max';
    p.c.st[k] = v0 + n; stats(p); p.skDirty = true; p.dirty = true; return 'ok';
  }
  // เปลี่ยนอาชีพ: เฉพาะในเขตปลอดภัย ไม่ตาย — ระดับสกิลของอาชีพเดิมเก็บไว้ (กลับมาแล้วได้คืน)
  // เลือกครั้งแรก (V2-R29): ตัวละครที่ยังไม่เคยเลือก (clsset=0) เลือกได้ทุกที่ครั้งเดียว — หลังจากนั้นเปลี่ยนได้เฉพาะในเขตปลอดภัย
  // หน้าตา (V2-R30): เพศ m/f, สีผม, ชุด — ตรวจช่วงค่าจาก CFG.look
  // V2-R69: ชื่อตัวละคร 2–12 ตัวอักษร (ไทย อังกฤษ ตัวเลข _) เว้นวรรคเดี่ยวระหว่างคำได้; คืน null ถ้าไม่ผ่าน
  const cleanCname = s => { if (typeof s !== 'string') return null; const t = s.trim(); return t.length >= 2 && t.length <= 12 && /^[฀-๿a-zA-Z0-9_]+(?: [฀-๿a-zA-Z0-9_]+)*$/.test(t) ? t : null; };
  const cleanLook = l => { l = l && typeof l === 'object' ? l : {}; const ok = (v, n) => Number.isInteger(v) && v >= 0 && v < n; const opt = (v, n) => v === undefined || ok(+v, n); return ok(+l.hair, CFG.look.hair) && ok(+l.outfit, CFG.look.outfit) && opt(l.hs, CFG.look.hs) && opt(l.of, CFG.look.of) && (l.g === 'm' || l.g === 'f') ? { g: l.g, hair: +l.hair, outfit: +l.outfit, hs: +(l.hs || 0), of: +(l.of || 0) } : null; };
  function setLook(p, l) { const v = cleanLook(l); if (!v) return 'invalid'; p.c.look = v; p.dirty = true; p.personal.push({ k: 'look', look: v }); return 'ok'; }
  // อาวุธตามอาชีพ (V2-R74): เปลี่ยนอาชีพแล้วอาวุธของอาชีพเดิมไปกระเป๋า ใส่อาวุธระดับไม้ของอาชีพใหม่ (กระเป๋าเต็มจะไม่เปลี่ยน)
  function swapClassWeapon(p, cls) {
    const cur = p.c.eq.weapon, it = cur && CFG.items[cur];
    if (!it || !it.cls || it.cls === cls) return true;
    if (!putItem(p, cur, eqEnh(p, 'weapon'))) return false; // ค่าตีบวกติดไปกับอาวุธเดิมที่เก็บเข้ากระเป๋า (V2-R78)
    resetBow(p); p.c.eq.weapon = null; setEnh(p, 'weapon', 0);
    const next = (CFG.classWeapon[cls] || 'sword') + '_wood';
    p.c.eq.weapon = CFG.items[next] ? next : null;
    return true;
  }
  function setClass(p, cls, first) {
    cls = String(cls); if (!ROWS[cls]) return 'invalid';
    const firstPick = !!first && !p.c.clsset;
    if (first && !firstPick) return 'already';
    if (cls === clsOf(p) && !firstPick) return 'same';
    if (p.dead) return 'dead';
    const D = ZONES[p.c.zone]; if (!firstPick && (!D || !D.safe || !D.safe(Math.floor(p.c.x / W.T), Math.floor(p.c.y / W.T)))) return 'not-safe';
    if (CFG.isTrialOffhand(p.c.eq.offhand) && cls !== clsOf(p)) return 'offhand-remove-first';
    if (!swapClassWeapon(p, cls)) return 'bag-full';
    p.c.cls = cls; p.c.clsset = 1; stats(p); p.mp = p.maxMp; /* พลังเวท (MP) V2-R86: อาชีพใหม่เริ่มเต็ม */ p.skDirty = true; p.dirty = true; p.personal.push({ k: 'cls', cls, first: firstPick });
    return 'ok';
  }
  // แอดมิน (ADMIN_USERS): ปรับค่าตัวเองเพื่อทดสอบ — server.js ตรวจสิทธิ์ก่อนเรียก
  function admin(p, op, a) {
    const c = p.c, P = CFG.player, n = Math.floor(+a.n);
    if (op === 'lv') { if (!(n >= 1 && n <= P.maxLv)) return 'invalid'; c.lv = n; c.exp = 0; c.st = CFG.stats.clean({}); stats(p); p.hp = p.maxHp; p.skDirty = true; }
    else if (op === 'job') { if (!(n >= 1 && n <= P.maxJob)) return 'invalid'; c.job = n; c.jexp = 0; p.skDirty = true; }
    else if (op === 'item') { if (!CFG.items[a.id] || !(n >= 1 && n <= 99)) return 'invalid'; if (!addItem(p, a.id, n)) return 'bag-full'; }
    else if (op === 'heal') { p.hp = p.maxHp; }
    else if (op === 'god') { p.god = !p.god; }
    else if (op === 'clear') { const z = zones[c.zone]; if (!z) return 'invalid'; for (const m of z.mons) if (!m.c.boss && m.state !== 'dead') { m.state = 'dead'; m.hp = 0; m.respT = m.c.respawn; m.target = null; } }
    else if (op === 'boss') { const z = zones[c.zone]; if (!z) return 'invalid'; let k = 0; for (const m of z.mons) if (m.c.boss) { Object.assign(m, { state: 'idle', away: false, hp: m.c.hp, x: m.hx, y: m.hy, respT: 0, target: null, dmgBy: null, forced: true }); k++; } if (!k) return 'no-boss'; }
    else if (op === 'time') {
      const want = { day: w => !w.night, night: w => w.night && !w.blood, blood: w => w.blood, world: w => w.world }[a.mode]; if (!want) return 'invalid';
      const now = Date.now() / 1000; let d = 0; while (d < 4 * 3600 && !want(CFG.worldClock(now + timeOff + d))) d += 10;
      if (d >= 4 * 3600) return 'invalid'; timeOff += d + 5; WT = CFG.worldClock(now + timeOff);
    }
    else return 'invalid';
    p.dirty = true; return 'ok';
  }
  function learn(p, name) {
    const r = BYNAME[clsOf(p)].get(String(name)); if (!r) return 'invalid';
    if (p.c.job < r.job) return 'locked';
    if (skLv(p, name) >= r.max) return 'max';
    if (freePoints(p) <= 0) return 'no-points';
    p.c.sk[r.name] = skLv(p, r.name) + 1;
    stats(p); p.skDirty = true; p.dirty = true;
    return 'ok';
  }
  function addPlayer(p) {
    p.c.bag = Array.isArray(p.c.bag) ? p.c.bag.filter(s => s && CFG.items[s.id] && s.n > 0) : [];
    p.c.eq = Object.assign(Object.fromEntries(CFG.eqSlots.map(sl => [sl, null])), p.c.eq || {}); // ช่องแต่งกาย (V2-R113) เพิ่มให้ตัวละครเดิมอัตโนมัติ
    p.c.enh = Object.assign({}, p.c.enh || {}); for (const k of Object.keys(p.c.enh)) p.c.enh[k] = clampEnh(p.c.enh[k]); // ค่าตีบวกของอาวุธที่ใส่อยู่ (V2-R78)
    for (const s of p.c.bag) { s.enh = clampEnh(s.enh); if (!s.enh) delete s.enh; } // ค่าตีบวกของอาวุธในกระเป๋า
    p.c.sk = Object.assign({}, p.c.sk || {});
    p.c.look = cleanLook(p.c.look) || { g: 'm', hair: 0, outfit: 0 };
    p.c.st = CFG.stats.clean(p.c.st); if (CFG.stats.free(p.c.lv, p.c.st) < 0) p.c.st = CFG.stats.clean({}); // ข้อมูลเกินแต้มที่มี = รีเซ็ต
    if (!ROWS[p.c.cls]) p.c.cls = CLASS;
    for (const r of SKROWS) if (r.start && !p.c.sk[r.name]) p.c.sk[r.name] = 1; // สกิลเริ่มต้นได้ระดับ 1 ฟรี (ชื่อเดียวกันทุกอาชีพ)
    Object.assign(p, { hp: 0, dead: false, deadT: 0, cd: {}, castUntil: 0, buffT: 0, buffBonus: 0, guardT: 0, guardRed: 0, invT: 0, dashAt: -1e9, personal: [], potionAt: 0, bagDirty: true, skDirty: true });
    if (!p.c.starter && CFG.starter) { // ชุดไอเทมเริ่มต้น: ใส่อุปกรณ์ให้เลย (ช่องที่ว่าง) + ยาเข้ากระเป๋า
      const got = [];
      for (const [sl, id] of Object.entries(CFG.starter.eq)) { if (!p.c.eq[sl]) p.c.eq[sl] = id; else addItem(p, id, 1); got.push([id, 1]); }
      for (const [id, n] of CFG.starter.bag) { addItem(p, id, n); got.push([id, n]); }
      p.c.gold = (p.c.gold || 0) + CFG.economy.startGold; // เงินเริ่มต้น (V2-R73)
      p.c.starter = 1; p.dirty = true; p.bagDirty = true; p.personal.push({ k: 'starter', items: got });
    }
    // กิจกรรมแจกของ (V2-R115): ครั้งเดียวต่อตัวละคร · กระเป๋าเต็ม = ยังไม่บันทึกว่ารับแล้ว (ได้ตอนเข้าเกมครั้งถัดไป)
    p.c.extra = p.c.extra && typeof p.c.extra === 'object' ? p.c.extra : {}; const ev = p.c.extra.ev = p.c.extra.ev || {};
    // ของสวมใส่ที่ช่องยังว่าง → ใส่ให้เลย ("แจกปีกในช่อง") · ช่องมีของแล้ว → เข้ากระเป๋า
    const slotFree = id => { const it = CFG.items[id]; return it && it.type === 'eq' && CFG.eqSlots.includes(it.slot) && !p.c.eq[it.slot]; };
    for (const E of CFG.events || []) { if (ev[E.id] || !E.items.every(([id, n]) => (n === 1 && slotFree(id)) || fits(p, id, n))) continue; for (const [id, n] of E.items) { if (n === 1 && slotFree(id)) p.c.eq[CFG.items[id].slot] = id; else addItem(p, id, n); } ev[E.id] = 1; p.dirty = true; p.bagDirty = true; p.personal.push({ k: 'event', name: E.name, items: E.items }); }
    stats(p); p.hp = p.maxHp; p.mp = p.maxMp; players.add(p);
  }

  // ---------- กระเป๋า / อุปกรณ์ ----------
  const B = CFG.bag;
  // ใส่ของเข้ากระเป๋า: ของใช้/วัตถุดิบซ้อนได้ถึง B.stack, อุปกรณ์ช่องละชิ้น — คืนจำนวนที่ใส่ได้จริง
  function addItem(p, id, n) {
    const it = CFG.items[id]; if (!it || n <= 0) return 0;
    const bag = p.c.bag; let left = n;
    if (it.type !== 'eq') for (const s of bag) { if (s.id !== id || left <= 0) continue; const k = Math.min(left, B.stack - s.n); s.n += k; left -= k; }
    while (left > 0 && bag.length < B.slots) { const k = it.type === 'eq' ? 1 : Math.min(left, B.stack); bag.push({ id, n: k }); left -= k; }
    if (left < n) { p.bagDirty = true; p.dirty = true; }
    if (left > 0) p.personal.push({ k: 'bagfull', id, lost: left });
    return n - left;
  }
  function rollDrops(p, m) {
    for (const [drop, chance, n] of CFG.drops[m.type] || []) {
      const id = drop[0] === '*' ? (CFG.classWeapon[clsOf(p)] || 'sword') + (drop === '*w4' ? '_hmong' : '_silver') : drop;
      if (rand() >= chance) continue;
      const got = addItem(p, id, n);
      if (got) p.personal.push({ k: 'loot', id, n: got, from: m.id });
    }
  }
  // คำขอจากเครื่องผู้เล่น: use / equip (ช่องในกระเป๋า) หรือ unequip (ชื่อช่องอุปกรณ์)
  function inv(p, op, arg, now, expect, offExpect) {
    const side = p.c.eq.offhand;
    const trialEquipped = CFG.isTrialOffhand(side);
    // Only the new trial shield is touched; old shield IDs are never moved from their weapon slot.
    const returnSideCheck = needed => {
      if (p.c.bag.length + needed > B.slots) return 'bag-full';
      if (offExpect === undefined || expect === undefined) return 'offhand-confirm';
      const seen = [p.c.eq.weapon, eqEnh(p, 'weapon'), side, eqEnh(p, 'offhand')];
      if (!Array.isArray(offExpect) || offExpect.length !== seen.length || !seen.every((v,i) => offExpect[i] === v)) {
        p.bagDirty = true;
        return 'offhand-changed';
      }
      return null;
    };
    const returnSide = () => {
      p.c.bag.push(entry(side, eqEnh(p, 'offhand')));
      p.c.eq.offhand = null; setEnh(p, 'offhand', 0);
    };
    // ลูกค้าเดิมไม่มี expect; หน้ากระเป๋าใหม่ตรวจของที่เลือกซ้ำก่อนเปลี่ยนข้อมูลจริง
    const same = (id, enh, n) => expect === undefined ||
      (Array.isArray(expect) && expect.length === 3 && expect[0] === id && expect[1] === enh && expect[2] === n);
    if (p.dead) return 'dead';
    const bag = p.c.bag;
    if (op === 'use' || op === 'equip') {
      const i = Math.floor(+arg), s = bag[i]; if (!Number.isInteger(i) || !s) return 'empty';
      if (!same(s.id, s.enh || 0, s.n)) { p.bagDirty = true; return 'bag-changed'; }
      const it = CFG.items[s.id];
      if (op === 'use') {
        if (it.type !== 'use') return 'not-usable';
        if (now < p.potionAt) return 'cooldown';
        if (p.hp >= p.maxHp) return 'hp-full';
        p.hp = Math.min(p.maxHp, p.hp + it.heal); p.potionAt = now + B.potionCd;
        if (--s.n <= 0) bag.splice(i, 1);
        qAdd(p, 'potion');
      } else {
        if (it.type !== 'eq') return 'not-equip';
        const grp = (CFG.slotGroups && CFG.slotGroups[it.slot]) || [it.slot]; // แหวน: ring1/ring2 (V2-R118)
        if (!grp.every(g => CFG.eqSlots.includes(g))) return 'bad-slot';
        if (it.cls && it.cls !== clsOf(p)) return 'wrong-class';
        if (it.reqLv && (p.c.lv || 1) < it.reqLv) return 'low-lv'; // สวมได้ตั้งแต่ Lv ที่กำหนด (อาวุธ V2 · V2-R122)
        const sl = grp.find(g => !p.c.eq[g]) || grp[0];
        const old = p.c.eq[sl], oldEnh = eqEnh(p, sl);
        if (sl === 'offhand' && CFG.isTrialOffhand(s.id) && !CFG.canPairTrialOffhand(clsOf(p), p.c.eq.weapon, s.id)) return 'offhand-pair';
        const removeSide = sl === 'weapon' && trialEquipped && !CFG.canPairTrialOffhand(clsOf(p), s.id, side);
        if (removeSide) { const error = returnSideCheck(old ? 1 : 0); if (error) return error; }
        else if (offExpect !== undefined) { p.bagDirty = true; return 'offhand-changed'; }
        if (sl === 'weapon') resetBow(p);
        p.c.eq[sl] = s.id; setEnh(p, sl, s.enh);
        if (old) bag[i] = entry(old, oldEnh); else bag.splice(i, 1);
        if (removeSide) returnSide();
        stats(p);
      }
    } else if (op === 'unequip') {
      if (!Object.prototype.hasOwnProperty.call(p.c.eq, arg) || !p.c.eq[arg]) return 'empty';
      if (!same(p.c.eq[arg], eqEnh(p, arg), 1)) { p.bagDirty = true; return 'bag-changed'; }
      const removeSide = arg === 'weapon' && trialEquipped;
      if (removeSide) { const error = returnSideCheck(2); if (error) return error; }
      else if (offExpect !== undefined) { p.bagDirty = true; return 'offhand-changed'; }
      if (bag.length >= B.slots) return 'bag-full';
      if (arg === 'weapon') resetBow(p);
      bag.push(entry(p.c.eq[arg], eqEnh(p, arg))); p.c.eq[arg] = null; setEnh(p, arg, 0);
      if (removeSide) returnSide();
      stats(p);
    } else return 'invalid';
    p.bagDirty = true; p.dirty = true; if (op !== 'use') p.skDirty = true; // ใส่/ถอด → ส่งโบนัส (bon) ใหม่ เช่นความเร็วจากปีก
    return 'ok';
  }
  // ร้านค้า NPC (V2-R73): ซื้อได้เมื่ออยู่ใกล้ NPC ในโซนเดียวกัน เงินพอ และกระเป๋ามีที่ทั้งหมด — ราคาคิดที่เซิร์ฟเวอร์เท่านั้น
  function fits(p, id, n) {
    const it = CFG.items[id]; let left = n;
    if (it.type !== 'eq') for (const s of p.c.bag) { if (s.id !== id || left <= 0) continue; left -= Math.min(left, B.stack - s.n); }
    if (left <= 0) return true;
    const per = it.type === 'eq' ? 1 : B.stack;
    return Math.ceil(left / per) <= B.slots - p.c.bag.length;
  }
  function buy(p, npcId, id, n) {
    if (p.dead) return 'dead';
    const N = (CFG.npcs || []).find(x => x.id === npcId); if (!N) return 'invalid';
    if (N.zone !== p.c.zone) return 'far';
    if (Math.hypot(p.c.x - N.tx * W.T, p.c.y - N.ty * W.T) > CFG.economy.shopRange * W.T) return 'far';
    const row = N.shop.find(r => r[0] === id); if (!row) return 'invalid';
    if (CFG.items[id].cls && CFG.items[id].cls !== clsOf(p)) return 'wrong-class';
    const cnt = Math.floor(+n); if (!(cnt >= 1 && cnt <= 99)) return 'invalid';
    const total = row[1] * cnt;
    if ((p.c.gold || 0) < total) return 'no-gold';
    if (!fits(p, id, cnt)) return 'bag-full';
    addItem(p, id, cnt); p.c.gold -= total; p.bagDirty = true; p.dirty = true;
    return 'ok';
  }
  // เงินจากการล่า (V2-R73): มอนสเตอร์ทั่วไปตามค่าประสบการณ์ · บอสให้เงินคงที่ — ให้เฉพาะผู้ที่ปราบได้
  function giveGold(p, m) {
    const g = m.c.boss ? CFG.economy.bossGold : Math.floor(m.c.exp * CFG.economy.goldPerExp);
    if (g > 0) { p.c.gold = (p.c.gold || 0) + g; p.dirty = true; p.personal.push({ k: 'gold', n: g }); }
  }
  // ---------- ภารกิจรายวัน (V2-R84) ----------
  // วันตามเวลาไทย (UTC+7 ไม่มีเวลาออมแสง) เปลี่ยนตอนเที่ยงคืน · ความคืบหน้าและการรับรางวัลตรวจที่เซิร์ฟเวอร์เท่านั้น
  const dayOf = (ms = Date.now()) => Math.floor((ms + 7 * 3600e3) / 864e5);
  const QUESTS = CFG.quests || [];
  // สถานะวันนี้ของผู้เล่น: ข้ามวันหรือข้อมูลเสียจะเริ่มใหม่ (ความคืบหน้าของวันเก่าไม่ยกไป)
  function qState(p) {
    const q = p.c.quests;
    if (!q || q.day !== dayOf() || typeof q.prog !== 'object' || typeof q.got !== 'object') p.c.quests = { day: dayOf(), prog: {}, got: {}, bn: q && q.bn && typeof q.bn === 'object' ? q.bn : undefined }; // ค่าหัว (bn) ข้ามวันไม่ถูกล้าง
    return p.c.quests;
  }
  // นับความคืบหน้าของภารกิจชนิดนี้ที่ยังไม่รับรางวัล (ไม่เกินเป้า)
  function qAdd(p, kind, n = 1) {
    const st = qState(p); let changed = false;
    for (const Q of QUESTS) {
      if (Q.kind !== kind || st.got[Q.id]) continue;
      const cur = st.prog[Q.id] || 0, v = Math.min(Q.target, cur + n);
      if (v !== cur) { st.prog[Q.id] = v; changed = true; }
    }
    if (changed) { p.qDirty = true; p.dirty = true; }
  }
  // รับรางวัล: ต้องครบเป้า ยังไม่รับวันนี้ และกระเป๋ารับของรางวัลได้ทั้งหมด (ตรวจก่อนหักหรือเพิ่มอะไร)
  function questClaim(p, id) {
    if (p.dead) return 'dead';
    const Q = QUESTS.find(x => x.id === id); if (!Q) return 'invalid';
    const st = qState(p);
    if (st.got[Q.id]) return 'claimed';
    if ((st.prog[Q.id] || 0) < Q.target) return 'incomplete';
    const R = Q.reward || {}, n = R.n || 1;
    if (R.item && !fits(p, R.item, n)) return 'bag-full';
    st.got[Q.id] = true;
    if (R.gold) p.c.gold = (p.c.gold || 0) + R.gold;
    if (R.item) { addItem(p, R.item, n); p.bagDirty = true; }
    p.qDirty = true; p.dirty = true;
    p.personal.push({ k: 'quest', id: Q.id, gold: R.gold || 0, item: R.item || null, n: R.item ? n : 0 });
    return 'ok';
  }
  // ---------- ค่าหัว (V2-R85) ----------
  // ประกาศคงที่จาก CFG.bounties · รับได้ทีละใบ · นับเฉพาะมอนสเตอร์ทั่วไปชนิดที่ตรงกับใบ · เวลาเป็นมิลลิวินาทีจริงของเซิร์ฟเวอร์
  const BOUNTIES = CFG.bounties || [];
  const BNT_RULES = CFG.bountyRules || { cooldownMin: 60, failCooldownMin: 5 };
  const bntNow = () => Date.now();
  const bntDef = id => BOUNTIES.find(x => x.id === id);
  // สถานะค่าหัวอยู่ในฟิลด์ bn ของ quests · ข้อมูลเสียหรือใบที่ถูกถอดออกจากประกาศจะถูกทิ้ง
  function bState(p) {
    const st = qState(p);
    if (!st.bn || typeof st.bn !== 'object') st.bn = { act: null, cd: {} };
    if (!st.bn.cd || typeof st.bn.cd !== 'object') st.bn.cd = {};
    const a = st.bn.act;
    if (a && (!bntDef(a.id) || typeof a.prog !== 'number' || typeof a.exp !== 'number')) st.bn.act = null;
    return st.bn;
  }
  // นับความคืบหน้าเมื่อได้รับรางวัลการฆ่ามอนสเตอร์ทั่วไปที่ตรงกับใบที่รับอยู่ (บอสไม่นับ)
  function bntAdd(p, type) {
    const bn = bState(p), a = bn.act; if (!a) return;
    const B = bntDef(a.id);
    if (!B || B.monster !== type || a.prog >= B.count || bntNow() >= a.exp) return;
    a.prog = Math.min(B.count, a.prog + 1); p.qDirty = true; p.dirty = true;
  }
  // หมดเวลา: ใบที่ยังไม่ครบถูกยกเลิก พักสั้น ๆ และแจ้งผู้เล่น · ใบที่ครบแล้วไม่หมดอายุ
  function bntTick(p, now) {
    const bn = bState(p), a = bn.act;
    if (!a || now < a.exp) return;
    const B = bntDef(a.id);
    if (B && a.prog >= B.count) return;
    bn.act = null; bn.cd[a.id] = now + BNT_RULES.failCooldownMin * 60e3;
    p.qDirty = true; p.dirty = true; p.personal.push({ k: 'bexp', id: a.id });
  }
  // คำสั่งค่าหัว: accept (รับใบ) · cancel (ยกเลิกใบที่ยังไม่ครบ) · claim (รับรางวัลเมื่อครบ) — ตอบ 'ok' หรือเหตุผลที่ไม่ผ่าน
  function bountyAct(p, op, id, now = bntNow()) {
    const bn = bState(p);
    if (op === 'accept') {
      if (p.dead) return 'dead';
      if (!bntDef(id)) return 'invalid';
      if (bn.act) return 'busy';
      if ((bn.cd[id] || 0) > now) return 'cooldown';
      bn.act = { id, prog: 0, exp: now + bntDef(id).minutes * 60e3 };
      p.qDirty = true; p.dirty = true; return 'ok';
    }
    if (op === 'cancel') {
      const a = bn.act; if (!a) return 'none';
      const B = bntDef(a.id);
      if (B && a.prog >= B.count) return 'claim-first';
      bn.act = null; bn.cd[a.id] = now + BNT_RULES.failCooldownMin * 60e3;
      p.qDirty = true; p.dirty = true; return 'ok';
    }
    if (op === 'claim') {
      if (p.dead) return 'dead';
      const B = bntDef(id); if (!B) return 'invalid';
      const a = bn.act; if (!a || a.id !== id) return 'none';
      if (a.prog < B.count) return now >= a.exp ? 'expired' : 'incomplete';
      const R = B.reward || {}, n = R.n || 1;
      if (R.item && !fits(p, R.item, n)) return 'bag-full';
      if (R.gold) p.c.gold = (p.c.gold || 0) + R.gold;
      if (R.item) { addItem(p, R.item, n); p.bagDirty = true; }
      bn.act = null; bn.cd[B.id] = now + BNT_RULES.cooldownMin * 60e3;
      p.qDirty = true; p.dirty = true;
      p.personal.push({ k: 'bounty', id: B.id, gold: R.gold || 0, item: R.item || null, n: R.item ? n : 0 });
      return 'ok';
    }
    return 'invalid';
  }
  // ส่งให้ไคลเอนต์: ใบที่รับอยู่ ความคืบหน้า เวลาที่เหลือ (วินาที) และใบที่กำลังพัก (วินาทีที่เหลือ)
  function bntView(p, now = bntNow()) {
    const bn = bState(p), a = bn.act, cd = {};
    for (const [k, t] of Object.entries(bn.cd)) if (t > now) cd[k] = Math.ceil((t - now) / 1000);
    return { a: a ? a.id : null, p: a ? a.prog : 0, l: a ? Math.max(0, Math.ceil((a.exp - now) / 1000)) : 0, cd };
  }
  // ส่งสถานะภารกิจเมื่อมีการเปลี่ยนหรือเพิ่งข้ามวัน
  const questDue = p => !!p.qDirty || p.qSentDay !== dayOf();
  function questView(p) {
    const st = qState(p); p.qSentDay = st.day; p.qDirty = false;
    return { day: st.day, q: QUESTS.map(Q => [Q.id, st.prog[Q.id] || 0, st.got[Q.id] ? 1 : 0]), b: bntView(p) };
  }
  // ---------- ตีบวกอาวุธ (V2-R78 · ข้อกำหนด V1.2 ฉบับยืนยัน) ----------
  // ระดับตีบวกของอาวุธที่ใส่อยู่เก็บที่ p.c.enh[ช่องอุปกรณ์]; อาวุธในกระเป๋าเก็บค่า enh ในช่องของตัวเอง (ไม่มี = 0)
  function clampEnh(v) { return Math.min(CFG.enhance.cap, Math.max(0, Math.floor(+v || 0))); }
  function eqEnh(p, sl) { return (p.c.enh && p.c.enh[sl]) | 0; }
  function setEnh(p, sl, v) { p.c.enh = p.c.enh || {}; p.c.enh[sl] = v | 0; }
  function entry(id, enh) { return enh ? { id, n: 1, enh } : { id, n: 1 }; }
  function countItem(p, id) { let n = 0; for (const s of p.c.bag) if (s.id === id) n += s.n; return n; }
  // ตัดวัตถุดิบออกจากกระเป๋า (ช่องหลังสุดก่อน) — เรียกหลังตรวจจำนวนแล้วเท่านั้น
  function takeItem(p, id, n) {
    for (let i = p.c.bag.length - 1; i >= 0 && n > 0; i--) { const s = p.c.bag[i]; if (s.id !== id) continue; const k = Math.min(n, s.n); s.n -= k; n -= k; if (s.n <= 0) p.c.bag.splice(i, 1); }
    p.bagDirty = true; p.dirty = true;
  }
  // คืนอาวุธเข้ากระเป๋าพร้อมค่าตีบวกเดิม — กระเป๋าเต็มคืน false
  function putItem(p, id, enh) {
    if (p.c.bag.length >= B.slots) return false;
    p.c.bag.push(entry(id, enh)); p.bagDirty = true; p.dirty = true; return true;
  }
  // ตีบวก 1 ครั้ง: ต้องอยู่ใกล้ช่างตีเหล็กในโซนเดียวกัน · เงินและหินป้องกันพอ · หักก่อนสุ่มเสมอ
  // สำเร็จ +1 · ล้มเหลวคงระดับเดิม (ไม่ลด ไม่แตก ไม่หาย) · คำขอ rid ซ้ำไม่ประมวลผลซ้ำ
  // คืนผลลัพธ์เป็น object หรือรหัสปฏิเสธเป็นข้อความ
  function enhance(p, m, now) {
    if (p.dead) return 'dead';
    const EH = CFG.enhance, c = p.c;
    const N = (CFG.npcs || []).find(x => x.role === 'smith' && x.zone === c.zone);
    if (!N || Math.hypot(c.x - N.tx * W.T, c.y - N.ty * W.T) > CFG.economy.shopRange * W.T) return 'far';
    if (now - (p.enhAt || 0) < EH.cooldownMs / 1000) return 'cooldown';
    const rid = typeof m.rid === 'string' ? m.rid.slice(0, 40) : '';
    if (!rid) return 'invalid';
    p.enhRids = p.enhRids || [];
    if (p.enhRids.includes(rid)) return 'dup';
    p.enhRids.push(rid); if (p.enhRids.length > 30) p.enhRids.shift();
    let id, lv, target;
    if (m.src === 'eq') { id = c.eq.weapon; if (!id) return 'empty'; lv = eqEnh(p, 'weapon'); }
    else if (m.src === 'bag') {
      const i = Math.floor(+m.i);
      target = Number.isInteger(i) ? c.bag[i] : null;
      if (!target) { if (m.expect !== undefined) p.bagDirty = true; return m.expect === undefined ? 'empty' : 'weapon-changed'; }
      id = target.id; lv = target.enh | 0;
    } else return 'invalid';
    if (m.expect !== undefined && (!Array.isArray(m.expect) || m.expect.length !== 2 || m.expect[0] !== id || m.expect[1] !== lv)) {
      p.bagDirty = true; return 'weapon-changed';
    }
    const it = CFG.items[id]; if (!it || it.type !== 'eq' || it.slot !== 'weapon') return 'not-weapon';
    if (lv >= EH.cap) return 'max';
    const st = EH.steps[lv]; if (!st) return 'invalid';
    const gold = lv >= EH.goldCapFrom ? Math.min(st.gold, EH.goldCap) : st.gold; // เพดาน 55,000 ตั้งแต่ระดับ +12 ขึ้นไป (คำสั่งเจ้าของ V2-R79/R80)
    if ((c.gold || 0) < gold) return 'no-gold';
    if (countItem(p, EH.stone) < st.stone) return 'no-stone';
    c.gold -= gold; takeItem(p, EH.stone, st.stone); // หักก่อนสุ่มเสมอ (ล้มเหลวก็หัก)
    const ok = rand() < st.rate;
    if (ok) { if (m.src === 'eq') setEnh(p, 'weapon', lv + 1); else target.enh = lv + 1; stats(p); } // หักหินอาจเลื่อนดัชนีกระเป๋า แต่ไม่เปลี่ยนตัวอาวุธที่เลือก
    p.enhAt = now; p.bagDirty = true; p.dirty = true;
    const r = { ok, from: lv, to: ok ? lv + 1 : lv, item: id, gold, stone: st.stone, goldLeft: c.gold };
    p.personal.push({ k: 'enh', ok, from: r.from, to: r.to, item: id });
    return r;
  }
  function removePlayer(p) { leaveParty(p); players.delete(p); for (const z of Object.values(zones)) for (const m of z.mons) if (m.target === p) m.target = null; }
  const zoneOf = p => zones[p.c.zone];

  // ตรวจเส้นทางเดิน: ทุก 8 px ต้องไม่ชนช่องกีดขวาง
  function pathClear(zone, x0, y0, x1, y1) {
    const z = zones[zone], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
    for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; if (z.boxBlocked(x, y)) return false; }
    return true;
  }
  // ระยะพุ่ง/ถอย คิดจากจุดเริ่มที่กำหนด (ไม่ใช่ตำแหน่งปัจจุบัน) เพื่อให้ผลเหมือนเดิมเสมอ
  // แม้ข้อความตำแหน่งจากเครื่องผู้เล่นจะมาถึงก่อนหรือหลังการคิดท่า
  const dashFrom = (z, x, y, dir, dist, sgn) => {
    const [ux, uy] = DV[dir];
    for (let k = 0; k < dist; k += 4) { const nx = x + ux * 4 * sgn, ny = y + uy * 4 * sgn; if (z.boxBlocked(nx, ny)) break; x = nx; y = ny; }
    return [x, y];
  };
  const place = (p, xy) => { p.c.x = xy[0]; p.c.y = xy[1]; p.dirty = true; };

  function gain(p, e, j) {
    const c = p.c, P = CFG.player;
    if (c.lv < P.maxLv) { c.exp += e; while (c.lv < P.maxLv && c.exp >= CFG.expCurve(c.lv)) { c.exp -= CFG.expCurve(c.lv); c.lv++; stats(p); p.hp = p.maxHp; p.mp = p.maxMp; p.skDirty = true; p.personal.push({ k: 'lv', lv: c.lv }); } }
    if (c.job < P.maxJob) { c.jexp += j; while (c.job < P.maxJob && c.jexp >= CFG.jobCurve(c.job)) { c.jexp -= CFG.jobCurve(c.job); c.job++; p.personal.push({ k: 'job', job: c.job }); p.skDirty = true; } }
    p.dirty = true;
  }

  function resetBow(p) { p.occultForm = p.axeGuard = p.axeCounter = null; p.bowStreak = null; p.bowRevision = (p.bowRevision || 0) + 1; }
  function bowStillEquipped(p, z, shot) {
    return !!shot && players.has(p) && !p.dead && p.c.zone === z.id && clsOf(p) === 'นักธนู' &&
      p.c.eq.weapon === shot.id && (p.bowRevision || 0) === shot.revision;
  }
  function fighterWeaponMatches(p, z, hold) {
    return !!hold && players.has(p) && !p.dead && p.c.zone === z.id && hold.zone === z.id &&
      clsOf(p) === 'นักสู้' && p.c.eq.weapon === hold.id && (p.bowRevision || 0) === hold.revision;
  }
  function damageMon(p, z, m, mult, shot, swordHit, axeProc = false, occultMp = 0) {
    const perk = bowStillEquipped(p, z, shot) ? shot.perk : null;
    const sword = swordHit && players.has(p) && !p.dead && p.c.zone === z.id && clsOf(p) === CLASS &&
      p.c.eq.weapon === swordHit.id && (p.bowRevision || 0) === swordHit.revision ? swordHit.perk : null;
    let critAdd = sword?.kind === 'crit' ? sword.pct / 100 : 0, bowProc = null;
    const chanceAdd = sword?.kind === 'agile' ? sword.chance / 100 : 0;
    if (sword?.kind === 'heavy') mult *= 1 + sword.pct / 100;
    if (perk?.kind === 'boss' && m.c.boss) mult *= 1 + perk.pct / 100;
    if (perk?.kind === 'crit') critAdd = perk.pct / 100;
    if (perk?.kind === 'streak') {
      const prev = p.bowStreak;
      const count = prev && prev.zone === z.id && prev.target === m && simSeconds <= prev.until ? prev.count + 1 : 1;
      if (count >= perk.hits) {
        mult *= 1 + perk.pct / 100; bowProc = 'streak'; p.bowStreak = null;
      } else p.bowStreak = { zone: z.id, target: m, count, until: simSeconds + perk.seconds };
    }
    mult *= (p.buffT > 0 ? 1 + p.buffBonus : 1) * (m.markT > 0 ? 1 + m.markBonus : 1);
    const r = Combat.damage(p.atk, mult, rand(), rand() - (p.bon ? p.bon.crit : 0) - chanceAdd, 1.5 + ((p.bon && p.bon.critDmg) || 0) + critAdd); // โอกาสคริติคอล = 10% + โบนัสสกิลติดตัว
    m.hp -= r.dmg; z.events.push({ k: 'dmg', id: m.id, dmg: r.dmg, crit: r.crit, by: p.id, ...(bowProc ? { bowProc } : {}), ...(axeProc ? { axeProc: true } : {}), ...(occultMp ? { occultMp } : {}) });
    if (m.c.boss) (m.dmgBy ||= new Map()).set(p, (m.dmgBy.get(p) || 0) + Math.min(r.dmg, r.dmg + m.hp)); // ดาเมจที่ทำจริงต่อบอส
    if (m.state === 'idle' || m.state === 'return') { m.state = 'chase'; m.target = p; }
    if (m.hp <= 0) {
      m.state = 'dead'; m.respT = m.c.respawn; m.target = null; p.kills = (p.kills || 0) + 1;
      shareRewards(p, z, m);
      if (m.c.boss) for (const q of players) q.personal.push({ k: 'announce', msg: q === p ? 'ปราบบอส ' + m.type + ' สำเร็จ!' : (p.c.name || 'ผู้เล่น') + ' ปราบบอส ' + m.type + ' แล้ว' });
      if (!m.c.boss) rollDrops(p, m); // บอสแจกดรอปในรางวัลบอส (ดู shareRewards)
      giveGold(p, m);
      z.events.push({ k: 'kill', id: m.id, by: p.id });
    }
  }
  // ---------- ปาร์ตี้ (V2-R21) ----------
  const PC = CFG.party, parties = new Map(); let partySeq = 1;
  const partyOf = p => p.party && parties.get(p.party);
  const give = (q, m, e, j) => { gain(q, e, j); q.personal.push({ k: 'reward', id: m.id, exp: e, job: j }); qAdd(q, m.c.boss ? 'boss' : 'kill'); if (!m.c.boss) bntAdd(q, m.type); };
  function shareRewards(p, z, m) {
    const E = m.c.exp * WT.exp, J = m.c.job * WT.exp;
    if (m.c.boss) {
      // บอส: ทุกคนที่ทำดาเมจ >= 1% ของ HP บอสได้รางวัล = เต็ม × (30% + 70% × สัดส่วนดาเมจ)
      const total = [...(m.dmgBy || new Map()).values()].reduce((a, b) => a + b, 0) || 1;
      const rec = [...(m.dmgBy || new Map())].filter(([q, d]) => players.has(q) && !q.dead && q.c.zone === z.id && d >= m.c.hp * PC.bossMinDmgPct);
      if (!rec.some(([q]) => q === p)) rec.push([p, m.dmgBy ? m.dmgBy.get(p) || 0 : 0]);
      for (const [q, d] of rec) { const f = PC.bossMinShare + (1 - PC.bossMinShare) * d / total; give(q, m, Math.round(E * f), Math.round(J * f)); rollDrops(q, m); /* ดรอปบอส (V2-R94): ทุกคนที่ได้รางวัลสุ่มของตัวเอง */ q.personal.push({ k: 'bossShare', pct: Math.round(d / total * 100) }); }
      m.dmgBy = null; return;
    }
    // มอนสเตอร์ทั่วไป: แบ่งให้สมาชิกปาร์ตี้ที่อยู่โซนเดียวกันในระยะ + โบนัส 10% ต่อคนเพิ่ม
    const pt = partyOf(p);
    const mem = pt ? [...pt.members].filter(q => players.has(q) && !q.dead && q.c.zone === z.id && Math.hypot(q.c.x - m.x, q.c.y - m.y) <= PC.range) : [p];
    if (!mem.includes(p)) mem.push(p);
    const f = (1 + PC.bonusPer * (mem.length - 1)) / mem.length;
    for (const q of mem) give(q, m, Math.round(E * f), Math.round(J * f));
  }
  const findByName = n => [...players].find(q => String(q.c.name).toLowerCase() === String(n).toLowerCase());
  function partyDirty(pt) { for (const q of pt.members) q.partyDirty = true; }
  function leaveParty(p) {
    const pt = partyOf(p); if (!pt) return;
    pt.members.delete(p); p.party = null; p.partyDirty = true;
    if (pt.members.size <= 1) { for (const q of pt.members) { q.party = null; q.partyDirty = true; q.personal.push({ k: 'pinfo', msg: 'ปาร์ตี้ยุบแล้ว' }); } parties.delete(pt.id); return; }
    if (pt.leader === p) pt.leader = pt.members.values().next().value;
    for (const q of pt.members) q.personal.push({ k: 'pinfo', msg: p.c.name + ' ออกจากปาร์ตี้' });
    partyDirty(pt);
  }
  // คำขอจากเครื่องผู้เล่น: invite (ชื่อ) / accept / decline / leave
  function party(p, op, arg, now) {
    if (op === 'invite') {
      const t = findByName(arg); if (!t || t === p) return 'no-player';
      if (t.party) return 'in-party';
      let pt = partyOf(p);
      if (pt && pt.leader !== p) return 'not-leader';
      if (pt && pt.members.size >= PC.max) return 'full';
      if (!pt) { pt = { id: partySeq++, leader: p, members: new Set([p]) }; parties.set(pt.id, pt); p.party = pt.id; p.partyDirty = true; }
      t.invite = { pid: pt.id, from: p, until: now + 30 }; t.personal.push({ k: 'pinvite', from: p.c.name }); t.partyDirty = true;
      return 'ok';
    }
    if (op === 'accept') {
      const iv = p.invite; p.invite = null; p.partyDirty = true;
      if (!iv || now > iv.until) return 'no-invite';
      const pt = parties.get(iv.pid); if (!pt) return 'no-invite';
      if (pt.members.size >= PC.max) return 'full';
      leaveParty(p); pt.members.add(p); p.party = pt.id;
      for (const q of pt.members) q.personal.push({ k: 'pinfo', msg: p.c.name + ' เข้าร่วมปาร์ตี้' });
      partyDirty(pt); return 'ok';
    }
    if (op === 'decline') { p.invite = null; p.partyDirty = true; return 'ok'; }
    if (op === 'leave') { if (!p.party) return 'no-party'; leaveParty(p); return 'ok'; }
    return 'invalid';
  }
  function partyView(p) {
    const pt = partyOf(p);
    return { inv: p.invite && p.invite.until > Date.now() / 1000 - 1e9 ? p.invite.from.c.name : null, leader: pt ? pt.leader.id : null,
      m: pt ? [...pt.members].map(q => [q.id, q.c.name, Math.ceil(q.hp), q.maxHp, q.c.lv, q.c.zone]) : [] };
  }
  const alive = z => z.mons.filter(m => m.state !== 'dead');
  function doHit(p, z, sk, mult, ox, oy, dir) {
    let hits = 0;
    for (const m of alive(z)) {
      if (!Combat.inShape(sk, sk.range + m.c.size, ox, oy, dir, m.x, m.y - m.c.size * .6)) continue;
      const charge = p.axeCounter;
      const proc = !hits && sk.fighterAxe?.role === 'counter' && fighterWeaponMatches(p, z, sk.fighterAxe) &&
        fighterWeaponMatches(p, z, charge) && simSeconds <= charge.until;
      if (proc) p.axeCounter = null;
      let occultMp = 0;
      if (!hits && sk.fighterOccult?.role === 'pounce' && p.buffT > 0 &&
          fighterWeaponMatches(p, z, sk.fighterOccult) && fighterWeaponMatches(p, z, p.occultForm)) {
        const before = Math.floor(p.mp);
        p.mp = Math.min(p.maxMp, p.mp + p.occultForm.mp);
        occultMp = Math.floor(p.mp) - before;
        p.occultForm = null;
      }
      damageMon(p, z, m, proc ? mult * (1 + charge.pct / 100) : mult, null, sk.sword, proc, occultMp);
      hits++;
    }
    return hits;
  }
  const later = (z, t, f) => z.pending.push({ t, f });

  // ผลของท่า (ส่วนคำนวณของ release() ในเกม)
  function release(p, sk, from) {
    const z = zoneOf(p); if (!z || p.dead || p.c.zone !== from.zone) return;
    const spear = sk.fighterSpear;
    if (spear && players.has(p) && clsOf(p) === 'นักสู้' && p.c.eq.weapon === spear.id &&
        (p.bowRevision || 0) === spear.revision) sk = { ...sk, range: sk.range + spear.reach };
    const sx = from.x, sy = from.y, ox = sx, oy = sy - 14, dir = from.dir, [ux, uy] = DV[dir];
    switch (sk.shape) {
      case 'move': return place(p, dashFrom(z, sx, sy, dir, sk.dist, 1));
      case 'guard': {
        p.guardT = sk.dur; p.guardRed = sk.red; p.axeGuard = null;
        if (sk.fighterAxe?.role === 'guard' && fighterWeaponMatches(p, z, sk.fighterAxe)) {
          p.axeGuard = sk.fighterAxe; p.axeCounter = null;
        }
        return;
      }
      case 'buff': {
        p.buffT = sk.dur; p.buffBonus = sk.bonus;
        p.occultForm = sk.fighterOccult?.role === 'form' && fighterWeaponMatches(p, z, sk.fighterOccult) ?
          sk.fighterOccult : null;
        return;
      }
      case 'mark': for (const m of alive(z)) { if (!Combat.inShape(sk, sk.range + m.c.size, ox, oy, dir, m.x, m.y - m.c.size * .6)) continue; damageMon(p, z, m, sk.mult); m.markT = sk.markDur; m.markBonus = sk.markBonus; } return;
      case 'dash': doHit(p, z, { shape: 'line', range: sk.range, width: sk.width, fighterOccult: sk.fighterOccult }, sk.mult, ox, oy, dir); return place(p, dashFrom(z, sx, sy, dir, sk.range, 1));
      case 'counter': { const e = dashFrom(z, sx, sy, dir, sk.back, -1); place(p, e); return doHit(p, z, sk, sk.mult, e[0], e[1] - 14, dir); }
      case 'tri': {
        const [ex, ey] = dashFrom(z, sx, sy, dir, 40, 1); place(p, [ex, ey]);
        doHit(p, z, { shape: 'line', range: 90, width: 26 }, sk.mult, ex - ux * 40, ey - 14 - uy * 40, dir);
        later(z, .15, () => { const cx = ex + ux * 40, cy = ey - 14 + uy * 40; for (const m of alive(z)) if (Math.hypot(m.x - cx, m.y - m.c.size * .6 - cy) <= 66 + m.c.size) damageMon(p, z, m, sk.mult); });
        later(z, .3, () => doHit(p, z, { shape: 'line', range: 190, width: 30 }, sk.mult, ex, ey - 14, dir));
        return;
      }
      case 'pillar': { const [tx, ty] = CFG.aimPoint(sk, ox, oy, dir, DV[dir], alive(z), from.aim); later(z, .12, () => { for (const m of alive(z)) if (Math.hypot(m.x - tx, m.y - ty) <= sk.radius + m.c.size) damageMon(p, z, m, sk.mult); }); return; }
      case 'wave': z.shots.push({ p, x: ox, y: oy, ux, uy, sk, dist: 0, hit: new Set() }); return;
      case 'shot': { const n = sk.n || 1; for (let k = 0; k < n; k++) { const sp = (k - (n - 1) / 2) * .16, c = Math.cos(sp), s2 = Math.sin(sp); z.shots.push({ p, x: ox, y: oy, ux: ux * c - uy * s2, uy: uy * c + ux * s2, sk, dist: 0, hit: new Set() }); } return; }
      case 'trap': { const [tx, ty] = CFG.aimPoint(sk, ox, oy, dir, DV[dir], alive(z), from.aim); later(z, sk.delay, () => { for (const m of alive(z)) if (Math.hypot(m.x - tx, m.y - ty) <= sk.radius + m.c.size) damageMon(p, z, m, sk.mult); }); return; }
      case 'rain': { const [cx, cy] = CFG.aimPoint(sk, ox, oy, dir, DV[dir], alive(z), from.aim);
        for (let k = 0; k < sk.n; k++) { const a = k * 2.4, r = k ? sk.spread * Math.sqrt(k / sk.n) : 0, tx = cx + Math.cos(a) * r, ty = cy + Math.sin(a) * r * .6; later(z, .08 + k * .09, () => { for (const m of alive(z)) if (Math.hypot(m.x - tx, m.y - ty) <= sk.radius + m.c.size) damageMon(p, z, m, sk.mult); }); }
        return; }
      case 'heal': { // ฟื้น HP ตัวเอง + สมาชิกปาร์ตี้ในรัศมี (โซนเดียวกัน ยังไม่ตาย)
        const pt = partyOf(p), who = pt ? [...pt.members].filter(q => players.has(q) && !q.dead && q.c.zone === p.c.zone && Math.hypot(q.c.x - sx, q.c.y - sy) <= sk.radius) : [p];
        if (!who.includes(p)) who.push(p);
        for (const q of who) { const amt = Math.round(q.maxHp * sk.heal); q.hp = Math.min(q.maxHp, q.hp + amt); q.personal.push({ k: 'heal', amt, by: p.id }); if (sk.guard) { q.axeGuard = null; q.guardT = sk.dur; q.guardRed = sk.guard; } if (sk.buff) { q.occultForm = null; q.buffT = sk.dur; q.buffBonus = sk.buff; } q.dirty = true; }
        return; }
      case 'line': return doHit(p, z, sk, sk.mult, ox, oy, dir);
      case 'multi': for (let k = 0; k < sk.hits; k++) later(z, k * .1, () => doHit(p, z, sk, sk.mult, p.c.x, p.c.y - 14, p.c.dir)); return;
      case 'spikes':
        for (let k = 0; k < sk.n; k++) later(z, k * .09, () => { const cx = ox + ux * (40 + k * sk.step), cy = oy + uy * (40 + k * sk.step) + 8; for (const m of alive(z)) if (Math.hypot(m.x - cx, m.y - cy) <= sk.radius + m.c.size) damageMon(p, z, m, sk.mult); });
        return;
      default: doHit(p, z, sk, sk.mult, ox, oy, dir);
    }
  }

  const LAG = .15; // เผื่อความหน่วงเครือข่ายตอนตรวจคูลดาวน์
  // คำขอโจมตี/ใช้สกิลจากเครื่องผู้เล่น — ตรวจทุกเงื่อนไขก่อน
  function act(p, key, now, aim) {
    if (p.dead) return 'dead';
    const sk = key === 'b' ? CFG.basicFor(clsOf(p)) : CFG.skillFor(clsOf(p), key);
    if (!sk) return 'invalid';
    if (key !== 'b' && (p.c.job < sk.job || skLv(p, skName(p, key)) < 1)) return 'locked'; // ต้องถึง Job และอัปสกิลแล้วอย่างน้อยระดับ 1
    if ((p.cd[key] || 0) > now + LAG) return 'cooldown';
    if (p.castUntil > now + LAG) return 'busy';
    const mpc = CFG.mp.costOf(clsOf(p), key); // พลังเวท (MP) V2-R86: ท่าพื้นฐาน/เคลื่อนที่/ป้องกันไม่ใช้ MP
    if (mpc > p.mp) return 'nomp';
    p.mp -= mpc;
    const B = p.bon || skillBonus(p);
    p.cd[key] = now + sk.cd * Math.max(.5, 1 - B.cdr); p.castUntil = now + sk.poseT;
    // ค่าที่ใช้จริงของท่านี้ = ค่าใน CFG ปรับด้วยโบนัสสกิลติดตัว
    const eff = Object.assign({}, sk);
    if (key === 'b' && clsOf(p) === 'นักธนู') {
      const id = p.c.eq.weapon, perk = CFG.bowPerk(id);
      if (perk) eff.bow = { id, perk, revision: p.bowRevision || 0 };
    }
    if (clsOf(p) === CLASS) {
      const id = p.c.eq.weapon, perk = CFG.swordPerk(id);
      if (perk && (perk.kind === 'heavy' ? key === perk.skillKey : key === 'b')) {
        eff.sword = { id, perk, revision: p.bowRevision || 0 };
      }
    }
    if (clsOf(p) === 'นักสู้' && sk.shape === 'line') {
      const id = p.c.eq.weapon, perk = CFG.fighterSpearPerk(id);
      if (perk?.skillKey === key) eff.fighterSpear = { id, reach: perk.reach, revision: p.bowRevision || 0 };
    }
    if (clsOf(p) === 'นักสู้') {
      const id = p.c.eq.weapon, perk = CFG.fighterAxePerk(id);
      const role = perk?.guardKey === key && sk.shape === 'guard' ? 'guard' :
        perk?.counterKey === key && sk.shape === 'counter' ? 'counter' : null;
      if (role) eff.fighterAxe = { id, role, pct: perk.pct, seconds: perk.seconds, zone: p.c.zone, revision: p.bowRevision || 0 };
    }
    if (clsOf(p) === 'นักสู้') {
      const id = p.c.eq.weapon, perk = CFG.fighterOccultPerk(id);
      const role = perk?.formKey === key && sk.shape === 'buff' ? 'form' :
        perk?.pounceKey === key && sk.shape === 'dash' ? 'pounce' : null;
      if (role) eff.fighterOccult = { id, role, mp: perk.mp, zone: p.c.zone, revision: p.bowRevision || 0 };
    }
    if (key !== 'b' && eff.mult) eff.mult = sk.mult * (1 + B.skillDmg) * (1 + (p.matk || 0) / Math.max(1, p.atk)); // พลังเวทบวกเข้าดาเมจสกิล: ดาเมจเป็นเชิงเส้นกับ ATK จึงเท่ากับ (ATK+พลังเวท)×ค่าท่า (V2-R108)
    for (const k of ['dur', 'markDur']) if (eff[k]) eff[k] = sk[k] * (1 + B.dur);
    if (eff.radius) eff.radius = sk.radius * (1 + B.radius);
    if (sk.shape === 'circle') eff.range = sk.range * (1 + B.radius);
    const from = { zone: p.c.zone, x: p.c.x, y: p.c.y, dir: p.c.dir, aim }; // aim = จุดเล็งจากเครื่องผู้เล่น (ตรวจระยะใน aimPoint)
    later(zoneOf(p), sk.poseT * .6, () => release(p, eff, from));
    return 'ok';
  }

  // ท่าหลบพุ่ง (V2-R83): ทุกอาชีพ — เซิร์ฟเวอร์ตรวจคูลดาวน์/สถานะ คิดปลายทาง (หยุดก่อนชน) และให้ช่วงอมตะเอง
  function dash(p, now, dir) {
    const D = CFG.dash; if (!D) return 'invalid';
    if (p.dead) return 'dead';
    if (p.dashAt + D.cd > now + LAG) return 'cooldown';
    if (p.castUntil > now + LAG) return 'busy';
    const z = zoneOf(p); if (!z) return 'invalid';
    if (dir) p.c.dir = dir;
    p.dashAt = now; p.invT = D.inv;
    place(p, dashFrom(z, p.c.x, p.c.y, p.c.dir, D.dist, 1));
    return 'ok';
  }

  function hitPlayer(p, m) {
    if (p.god) return; // แอดมิน: โหมดอมตะ
    if (p.invT > 0) { p.personal.push({ k: 'dodge', by: m.id }); return; } // ท่าหลบพุ่ง: ช่วงอมตะ (V2-R83)
    const r = Combat.damage(m.c.atk * WT.atk, 1, rand(), 1);
    r.dmg = Math.max(1, r.dmg - (p.def || 0)); // เกราะลดดาเมจแบบหักตรง (ค่าชั่วคราว)
    if (p.guardT > 0) r.dmg = Math.max(1, Math.round(r.dmg * (1 - p.guardRed)));
    p.hp -= r.dmg; p.personal.push({ k: 'hurt', dmg: r.dmg, guard: p.guardT > 0, by: m.id });
    if (p.hp > 0 && p.guardT > 0 && fighterWeaponMatches(p, zoneOf(p), p.axeGuard)) {
      const guard = p.axeGuard; p.axeGuard = null;
      p.axeCounter = { ...guard, until: simSeconds + guard.seconds };
    }
    if (p.hp <= 0) { p.occultForm = p.axeGuard = p.axeCounter = null; p.hp = 0; p.dead = true; p.deadT = CFG.player.respawnSec; p.personal.push({ k: 'dead' }); for (const z of Object.values(zones)) for (const mm of z.mons) if (mm.target === p) mm.target = null; }
  }

  function monMove(z, m, tx, ty, sp, dt) {
    const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy); if (d < 2) return true;
    const s = Math.min(d, sp * dt), nx = m.x + dx / d * s, ny = m.y + dy / d * s, r = m.c.size * .6;
    const mb = (x, y) => z.pBlocked(x - r, y - 3) || z.pBlocked(x + r, y - 3) || z.pBlocked(x - r, y + 3) || z.pBlocked(x + r, y + 3);
    if (!mb(nx, m.y)) m.x = nx; if (!mb(m.x, ny)) m.y = ny;
    m.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
    return false;
  }
  function updMon(z, m, dt, here) {
    if (m.state === 'dead') { m.respT -= dt; if (m.respT <= 0 && (!m.when || CFG.bossActive(m.when, WT))) { m.state = 'idle'; m.hp = m.c.hp; m.x = m.hx; m.y = m.hy; m.markT = 0; } return; }
    m.atkT = Math.max(0, m.atkT - dt); m.markT = Math.max(0, m.markT - dt);
    const hd = Math.hypot(m.x - m.hx, m.y - m.hy);
    if (m.state === 'return') { if (monMove(z, m, m.hx, m.hy, m.c.speed * 1.4, dt)) { m.state = 'idle'; m.hp = m.c.hp; } return; }
    if (m.state === 'chase') {
      const p = m.target;
      if (!p || p.dead || !here.includes(p) || hd > m.c.leash || z.inSafe(p.c.x, p.c.y)) { m.state = 'return'; m.target = null; m.dmgBy = null; return; } // หนีกลับแล้วฟื้น — ดาเมจที่สะสมไว้ไม่นับ
      const pd = Math.hypot(p.c.x - m.x, p.c.y - m.y);
      if (pd > m.c.atkRange) monMove(z, m, p.c.x, p.c.y, m.c.speed, dt); else if (m.atkT <= 0) { m.atkT = m.c.atkCd; hitPlayer(p, m); }
      return;
    }
    if (m.c.aggro > 0) {
      let best = null, bd = m.c.aggro;
      for (const p of here) { if (p.dead || z.inSafe(p.c.x, p.c.y)) continue; const d = Math.hypot(p.c.x - m.x, p.c.y - m.y); if (d < bd) { bd = d; best = p; } }
      if (best) { m.state = 'chase'; m.target = best; return; }
    }
    m.t -= dt; if (m.t <= 0) { m.t = 1.5 + rand() * 2.5; const a = rand() * 6.283, r = rand() * 40; m.wx = m.hx + Math.cos(a) * r; m.wy = m.hy + Math.sin(a) * r; }
    monMove(z, m, m.wx, m.wy, m.c.speed * .35, dt);
  }

  function gateBoss(m) {
    if (!m.when) return;
    if (m.forced) { if (m.state === 'dead') m.forced = false; else return; } // แอดมินเรียกบอส: อยู่จนตาย
    const on = CFG.bossActive(m.when, WT);
    if (on && m.away) {
      m.away = false; m.state = 'idle'; m.hp = m.c.hp; m.x = m.hx; m.y = m.hy; m.target = null; m.dmgBy = null;
      if (m.when !== 'always') for (const q of players) q.personal.push({ k: 'announce', msg: (m.when === 'world' ? 'World Boss ' : 'บอสคืนพระจันทร์สีเลือด ') + m.type + ' ปรากฏ!' });
    } else if (!on && !m.away && m.state !== 'chase') { m.away = true; m.state = 'dead'; m.respT = 1e9; m.target = null; }
  }
  function step(dt, now) {
    simSeconds += dt;
    WT = CFG.worldClock((now ?? Date.now() / 1000) + timeOff);
    for (const z of Object.values(zones)) for (const m of z.mons) gateBoss(m);
    for (const p of players) {
      if (p.occultForm && (p.dead || p.occultForm.zone !== p.c.zone || p.buffT <= dt)) p.occultForm = null;
      if (p.axeGuard && (p.dead || p.axeGuard.zone !== p.c.zone || p.guardT <= dt)) p.axeGuard = null;
      if (p.axeCounter && (p.dead || p.axeCounter.zone !== p.c.zone || simSeconds > p.axeCounter.until)) p.axeCounter = null;
      if (p.bowStreak && (p.dead || p.c.zone !== p.bowStreak.zone || simSeconds > p.bowStreak.until)) p.bowStreak = null;
      if (p.c.quests && p.c.quests.bn && p.c.quests.bn.act) bntTick(p, bntNow());
      p.buffT = Math.max(0, p.buffT - dt); p.guardT = Math.max(0, p.guardT - dt); p.invT = Math.max(0, (p.invT || 0) - dt);
      if (p.dead) { p.deadT -= dt; if (p.deadT <= 0) { const h = CFG.player.home, s = ZONES[h].start; p.dead = false; p.hp = p.maxHp; p.mp = p.maxMp; p.c.zone = h; p.c.x = s[0]; p.c.y = s[1]; p.c.dir = 'S'; p.personal.push({ k: 'respawn', zone: h, x: s[0], y: s[1] }); p.dirty = true; } }
      else if (zones[p.c.zone].inSafe(p.c.x, p.c.y) && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + CFG.player.regenSafe * dt);
      if (p.maxMp > 0 && p.mp < p.maxMp) p.mp = Math.min(p.maxMp, p.mp + CFG.mp.regen * dt);
    }
    for (const z of Object.values(zones)) {
      const here = [...players].filter(p => p.c.zone === z.id);
      for (let i = z.pending.length - 1; i >= 0; i--) { z.pending[i].t -= dt; if (z.pending[i].t <= 0) { const f = z.pending[i].f; z.pending.splice(i, 1); f(); } }
      for (let i = z.shots.length - 1; i >= 0; i--) {
        const s = z.shots[i], d = s.sk.speed * dt; s.x += s.ux * d; s.y += s.uy * d; s.dist += d;
        let stop = false;
        for (const m of alive(z)) { if (s.hit.has(m)) continue; if (Math.hypot(m.x - s.x, (m.y - m.c.size * .6) - s.y) <= s.sk.width / 2 + m.c.size) { s.hit.add(m); damageMon(s.p, z, m, s.sk.mult, s.sk.bow);
          if (s.sk.mark) { m.markT = s.sk.markDur; m.markBonus = s.sk.markBonus; }
          if (s.sk.drain && players.has(s.p) && !s.p.dead) { const a = Math.round(s.p.maxHp * s.sk.drain); s.p.hp = Math.min(s.p.maxHp, s.p.hp + a); s.p.personal.push({ k: 'heal', amt: a, by: s.p.id }); }
          if (s.sk.shape === 'shot' && !s.sk.pierce) { stop = true; break; } } }
        if (stop || s.dist >= s.sk.range) {
          if (!s.hit.size && s.sk.bow?.perk.kind === 'streak' && bowStillEquipped(s.p, z, s.sk.bow)) s.p.bowStreak = null;
          z.shots.splice(i, 1);
        }
      }
      for (const m of z.mons) updMon(z, m, dt, here);
    }
  }

  // ลักษณะแต่งกายที่ส่งให้ผู้เล่นอื่น (V2-R113): ช่อง → รหัสลักษณะ cos ของไอเทม (ไม่มี = null)
  const cosOf = p => { const o = {}, h = (p.c.extra && p.c.extra.cosHide) || {}; for (const sl of CFG.cosSlots) { const it = !h[sl] && p.c.eq && p.c.eq[sl] && CFG.items[p.c.eq[sl]]; o[sl] = (it && it.cos) || null; } return o; };
  // แสดง/ซ่อนปีก/เครื่องประดับหัวของเรา (V2-R115): ซ่อนแล้วผู้เล่นอื่นไม่เห็น แต่ค่าพลังยังได้
  function cosVis(p, slot, hide) { if (slot !== 'wings' && slot !== 'head') return 'invalid'; const x = p.c.extra = p.c.extra || {}; x.cosHide = Object.assign({}, x.cosHide); x.cosHide[slot] = !!hide; p.dirty = true; p.bagDirty = true; return 'ok'; }
  return { cosOf, cosVis, party, partyView, parties, get WT() { return WT; }, setTimeOffset(s) { timeOff = s; }, zones, players, addPlayer, removePlayer, statOp, statFree, setLook, cleanLook, cleanCname, setClass, admin, CLASSES, clsOf, act, dash, step, pathClear, stats, gain, addItem, inv, buy, giveGold, questClaim, questDue, questView, qState, qAdd, bountyAct, bntView, bState, rollDrops, enhance, learn, freePoints, skLv, skillBonus, SKROWS, setRand(f) { rand = f; } };
}
module.exports = { createSim };
