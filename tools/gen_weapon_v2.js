// สร้างอาวุธประจำสาย V2 ในเกมจากร่างออกแบบ data/weapon_lines_v2_draft.csv (168 ชิ้น + แถวร้านระดับ 1–2)
// เขียนลงระหว่างเครื่องหมาย V2-GEN ใน game/index.html — แก้ค่าในร่างแล้วรันใหม่ อย่าแก้ตัวเลขในเกมด้วยมือ
// รัน:   node tools/gen_weapon_v2.js          (เขียนไฟล์เกม)
//        node tools/gen_weapon_v2.js --check  (ไม่เขียน · ออกรหัส 1 ถ้าไฟล์เกมไม่ตรงกับร่าง)
// หลังจากนั้นรัน node tools/extract-shared.js เพื่ออัปเดต shared/world.js ให้เซิร์ฟเวอร์
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const GAME = path.join(root, 'game/index.html');
const CSV = path.join(root, 'data/weapon_lines_v2_draft.csv');

// ชนิดอาวุธ → ไอคอนพิกเซลที่มีในเกมแล้ว (ITEM_ART) · ชนิดที่ยังไม่มีไอคอน ใช้ไอคอนอาวุธเดิมของอาชีพนั้น (รอไอคอนแยก 168 ชิ้น)
const KIND_ICON = { 'ดาบ': 'sword', 'ธนู': 'bow', 'มีดสั้นคู่': 'daggers', 'ไม้เท้าประดับลูกแก้ว': 'staff', 'คทาพู่': 'staff', 'ไม้เท้าดอกไม้': 'leafstaff', 'โล่': 'shield' };
const CLASS_ICON_FALLBACK = { 'นักสู้': 'fists' }; // หอก ขวาน ทวน ยังไม่มีไอคอน → ปลอกมือเดิมของนักสู้
// ระดับ 1–4 ใช้ไอคอนเดิมตามระดับ · ระดับ 5–7 ใช้ไอคอนระดับสูงสุดที่มี
const TIER_SUFFIX = ['wood', 'iron', 'silver', 'hmong', 'hmong', 'hmong', 'hmong'];
const SHOP_TIERS = [1, 2]; // ร้านหมู่บ้านขายระดับ 1–2 (ราคาจากคอลัมน์ acquire_proposed "ค่าทดลอง N เงิน")

function parseCsv(text) {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim() !== '');
  const head = lines[0].split(',');
  return lines.slice(1).map((l, i) => {
    const f = l.split(',');
    if (f.length !== head.length) throw new Error('คอลัมน์ไม่ครบ แถว ' + (i + 2) + ': ' + f.length + ' ≠ ' + head.length);
    return Object.fromEntries(head.map((h, j) => [h, f[j]]));
  });
}

function build() {
  const rows = parseCsv(fs.readFileSync(CSV, 'utf8'));
  if (rows.length !== 168) throw new Error('ต้องมี 168 แถว ได้ ' + rows.length);
  const items = [], shop = [], seen = new Set();
  for (const r of rows) {
    const key = r.item_key, tier = +r.tier_no;
    if (seen.has(key)) throw new Error('รหัสซ้ำ: ' + key);
    seen.add(key);
    const base = KIND_ICON[r.weapon_kind] || CLASS_ICON_FALLBACK[r.class_game];
    if (!base) throw new Error('ไม่มีไอคอนสำหรับ ' + r.weapon_kind + ' (' + r.class_game + ')');
    const ico = base + '_' + TIER_SUFFIX[tier - 1];
    items.push(`  ${key}:{name:'${r.item_th}',type:'eq',slot:'weapon',cls:'${r.class_game}',atk:${+r.atk},reqLv:${+r.req_lv},tier:${tier},line:'${r.line_no}',ico:'${ico}'},`);
    if (SHOP_TIERS.includes(tier)) {
      const m = /(\d+) เงิน/.exec(r.acquire_proposed);
      if (!m) throw new Error('ไม่พบราคาร้านของ ' + key);
      shop.push(`,['${key}',${m[1]}]`);
    }
  }
  return { items: items.join('\n'), shop: shop.join('') };
}

function apply(src, b) {
  const itemRe = /(\/\* V2-GEN:ITEMS:BEGIN[^\n]*\n)[\s\S]*?(\/\* V2-GEN:ITEMS:END \*\/)/;
  if (!itemRe.test(src)) throw new Error('ไม่พบจุดแทรกไอเท็น (V2-GEN:ITEMS) ในเกม');
  let out = src.replace(itemRe, (_, a, z) => a + b.items + '\n' + z);
  const shopRe = /\/\*V2-GEN:SHOP\*\/[\s\S]*?\/\*\/V2-GEN:SHOP\*\//g;
  const n = (out.match(shopRe) || []).length;
  if (n !== 2) throw new Error('จุดแทรกร้านค้าต้องมี 2 ที่ (ร้านหมู่บ้านทั้งสอง) ได้ ' + n);
  out = out.replace(shopRe, () => '/*V2-GEN:SHOP*/' + b.shop + '/*/V2-GEN:SHOP*/');
  return out;
}

const check = process.argv.includes('--check');
const src = fs.readFileSync(GAME, 'utf8');
const out = apply(src, build());
if (check) {
  if (out !== src) { console.error('game/index.html ไม่ตรงกับร่าง V2 — รัน: node tools/gen_weapon_v2.js'); process.exit(1); }
  console.log('ตรงกับร่าง V2: 168 ชิ้น และร้านระดับ 1–2 ครบ');
} else {
  fs.writeFileSync(GAME, out);
  console.log(out === src ? 'ไม่มีการเปลี่ยนแปลง (ตรงกับร่างแล้ว)' : 'เขียนอาวุธ V2 ลง game/index.html แล้ว');
}
