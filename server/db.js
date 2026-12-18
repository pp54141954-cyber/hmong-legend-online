// ฐานข้อมูล: SQLite ที่มากับ Node.js (node:sqlite) — เปลี่ยนเป็น PostgreSQL ได้โดยแทนที่ไฟล์นี้ไฟล์เดียว
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');

function open(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS characters (
      account_id INTEGER PRIMARY KEY REFERENCES accounts(id),
      name TEXT NOT NULL,
      zone TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL, dir TEXT NOT NULL,
      lv INTEGER NOT NULL, exp INTEGER NOT NULL, job INTEGER NOT NULL, jexp INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id),
      expire_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS enh_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      item TEXT NOT NULL,
      from_lv INTEGER NOT NULL,
      to_lv INTEGER NOT NULL,
      ok INTEGER NOT NULL,
      gold INTEGER NOT NULL,
      stone INTEGER NOT NULL,
      at INTEGER NOT NULL
    );`);
  // V2-R4: กระเป๋าและอุปกรณ์ (JSON) — เพิ่มคอลัมน์ให้ฐานข้อมูลเก่า
  const cols = db.prepare('PRAGMA table_info(characters)').all().map(c => c.name);
  if (!cols.includes('bag')) db.exec("ALTER TABLE characters ADD COLUMN bag TEXT NOT NULL DEFAULT '[]'");
  if (!cols.includes('eq')) db.exec("ALTER TABLE characters ADD COLUMN eq TEXT NOT NULL DEFAULT '{}'");
  // V2-R8: ระดับสกิล (JSON ชื่อสกิล → ระดับ)
  if (!cols.includes('skills')) db.exec("ALTER TABLE characters ADD COLUMN skills TEXT NOT NULL DEFAULT '{}'");
  // V2-R24: รับชุดไอเทมเริ่มต้นแล้วหรือยัง (ตัวละครเก่าได้รับครั้งเดียวตอนเข้าเกมครั้งถัดไป)
  // V2-R25: แต้มสเตตัส (JSON str/vit/agi/luk)
  if (!cols.includes('stat')) db.exec("ALTER TABLE characters ADD COLUMN stat TEXT NOT NULL DEFAULT '{}'");
  // V2-R27: อาชีพ
  if (!cols.includes('cls')) db.exec("ALTER TABLE characters ADD COLUMN cls TEXT NOT NULL DEFAULT 'นักดาบ'");
  // V2-R29: เลือกอาชีพตอนเริ่มเกมแล้วหรือยัง
  if (!cols.includes('clsset')) db.exec('ALTER TABLE characters ADD COLUMN clsset INTEGER NOT NULL DEFAULT 0');
  // V2-R30: หน้าตาตัวละคร (JSON g/hair/outfit)
  if (!cols.includes('look')) db.exec("ALTER TABLE characters ADD COLUMN look TEXT NOT NULL DEFAULT '{}'");
  // V2-R69: ชื่อตัวละครที่ตั้งตอนเลือกอาชีพครั้งแรก (ว่างได้สำหรับบัญชีเก่า)
  if (!cols.includes('cname')) db.exec("ALTER TABLE characters ADD COLUMN cname TEXT NOT NULL DEFAULT ''");
  if (!cols.includes('starter')) db.exec('ALTER TABLE characters ADD COLUMN starter INTEGER NOT NULL DEFAULT 0');
  // V2-R73: เงินในเกม (จำนวนเต็ม ไม่ติดลบ)
  if (!cols.includes('gold')) db.exec('ALTER TABLE characters ADD COLUMN gold INTEGER NOT NULL DEFAULT 0');
  // V2-R78: ค่าตีบวกของอาวุธที่ใส่อยู่ (JSON ช่องอุปกรณ์ → ระดับ)
  if (!cols.includes('enh')) db.exec("ALTER TABLE characters ADD COLUMN enh TEXT NOT NULL DEFAULT '{}'");
  // V2-R84: ภารกิจรายวัน (JSON: วันที่, ความคืบหน้า, รับรางวัลแล้ว)
  if (!cols.includes('quests')) db.exec("ALTER TABLE characters ADD COLUMN quests TEXT NOT NULL DEFAULT '{}'");
  if (!cols.includes('extra')) db.exec("ALTER TABLE characters ADD COLUMN extra TEXT NOT NULL DEFAULT '{}'"); // V2-R115: ข้อมูลเสริม (กิจกรรมที่รับแล้ว · ซ่อนปีก/เครื่องประดับหัว)

  const hash = pass => {
    const salt = crypto.randomBytes(16);
    return 'scrypt$' + salt.toString('hex') + '$' + crypto.scryptSync(pass, salt, 32).toString('hex');
  };
  const verify = (pass, stored) => {
    const [, s, h] = stored.split('$');
    const got = crypto.scryptSync(pass, Buffer.from(s, 'hex'), 32);
    return crypto.timingSafeEqual(got, Buffer.from(h, 'hex'));
  };
  const q = {
    insAcc: db.prepare('INSERT INTO accounts (username, password_hash, created_at) VALUES (?, ?, ?)'),
    getAcc: db.prepare('SELECT * FROM accounts WHERE username = ?'),
    insChar: db.prepare('INSERT INTO characters (account_id, name, zone, x, y, dir, lv, exp, job, jexp, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    getChar: db.prepare('SELECT * FROM characters WHERE account_id = ?'),
    saveChar: db.prepare('UPDATE characters SET zone=?, x=?, y=?, dir=?, lv=?, exp=?, job=?, jexp=?, bag=?, eq=?, enh=?, skills=?, stat=?, look=?, cls=?, clsset=?, cname=?, starter=?, gold=?, quests=?, extra=?, updated_at=? WHERE account_id=?'),
    insSess: db.prepare('INSERT INTO sessions VALUES (?, ?, ?)'),
    getSess: db.prepare('SELECT * FROM sessions WHERE token = ? AND expire_at > ?'),
    delOld: db.prepare('DELETE FROM sessions WHERE expire_at <= ?'),
    insEnh: db.prepare('INSERT INTO enh_log (account_id, name, zone, item, from_lv, to_lv, ok, gold, stone, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
  };

  return {
    recoverAdmin(username, passwordHash, start, normalize) {
      if (!/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/.test(passwordHash)) throw new Error('Invalid admin recovery configuration');
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec('CREATE TABLE IF NOT EXISTS admin_recovery (account_id INTEGER PRIMARY KEY REFERENCES accounts(id), applied TEXT NOT NULL)');
        const matches = db.prepare('SELECT id, username FROM accounts').all().filter(a => normalize(a.username) === username);
        if (matches.length > 1) throw new Error('Ambiguous administrator account; recovery not applied');
        const marker = crypto.createHash('sha256').update(passwordHash).digest('hex');
        let id = matches[0]?.id;
        if (id && db.prepare('SELECT applied FROM admin_recovery WHERE account_id=?').get(id)?.applied === marker) {
          db.exec('COMMIT'); return 'unchanged';
        }
        if (!id) {
          id = Number(q.insAcc.run(username, passwordHash, Date.now()).lastInsertRowid);
          q.insChar.run(id, username, start.zone, start.x, start.y, 'S', 1, 0, 1, 0, Date.now());
        } else {
          db.prepare('UPDATE accounts SET password_hash=? WHERE id=?').run(passwordHash,id);
        }
        db.prepare('DELETE FROM sessions WHERE account_id=?').run(id);
        db.prepare('INSERT INTO admin_recovery (account_id,applied) VALUES (?,?) ON CONFLICT(account_id) DO UPDATE SET applied=excluded.applied').run(id,marker);
        db.exec('COMMIT'); return 'applied';
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    register(username, pass, start) {
      if (q.getAcc.get(username)) return { error: 'ชื่อนี้มีผู้ใช้แล้ว' };
      const r = q.insAcc.run(username, hash(pass), Date.now());
      const id = Number(r.lastInsertRowid);
      q.insChar.run(id, username, start.zone, start.x, start.y, 'S', 1, 0, 1, 0, Date.now());
      return { id };
    },
    login(username, pass) {
      const a = q.getAcc.get(username);
      if (!a || !verify(pass, a.password_hash)) return { error: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง' };
      return { id: a.id };
    },
    newSession(accountId, ttlMs) {
      q.delOld.run(Date.now());
      const token = crypto.randomBytes(32).toString('hex');
      q.insSess.run(token, accountId, Date.now() + ttlMs);
      return token;
    },
    session(token) { return typeof token === 'string' ? q.getSess.get(token, Date.now()) : undefined; },
    character(accountId) { const c = q.getChar.get(accountId); if (c) { c.bag = JSON.parse(c.bag || '[]'); c.eq = JSON.parse(c.eq || '{}'); c.enh = JSON.parse(c.enh || '{}'); c.sk = JSON.parse(c.skills || '{}'); delete c.skills; c.st = JSON.parse(c.stat || '{}'); delete c.stat; try { c.look = JSON.parse(c.look || '{}'); } catch (e) { c.look = {}; } try { c.quests = JSON.parse(c.quests || '{}'); } catch (e) { c.quests = {}; } try { c.extra = JSON.parse(c.extra || '{}'); } catch (e) { c.extra = {}; } } return c; },
    save(c) { q.saveChar.run(c.zone, c.x, c.y, c.dir, c.lv, c.exp, c.job, c.jexp, JSON.stringify(c.bag || []), JSON.stringify(c.eq || {}), JSON.stringify(c.enh || {}), JSON.stringify(c.sk || {}), JSON.stringify(c.st || {}), JSON.stringify(c.look || {}), c.cls || 'นักดาบ', c.clsset ? 1 : 0, String(c.cname || ''), c.starter ? 1 : 0, Math.max(0, Math.floor(c.gold || 0)), JSON.stringify(c.quests || {}), JSON.stringify(c.extra || {}), Date.now(), c.account_id); },
    // ประวัติการตีบวกทุกครั้ง (V2-R78): สำเร็จหรือล้มเหลวก็บันทึก
    logEnh(accountId, name, zone, r) { q.insEnh.run(accountId, String(name), String(zone), String(r.item), r.from, r.to, r.ok ? 1 : 0, r.gold, r.stone, Date.now()); },
    close() { db.close(); },
  };
}
module.exports = { open };
