#!/usr/bin/env python3
"""ฝังผังช่อง (assets/maps/<zone>.mask.txt) ลงใน game/index.html และเขียนภาพพื้นแผนที่เป็น game/maps/<zone>.webp
ภาพ: MAP_SRC ด้านล่าง (ตอนนี้ใช้ภาพแบบที่มีป้าย/เส้น — เปลี่ยนเป็นภาพสะอาดเมื่อเจ้าของส่งมา)
รัน: python3 tools/embed_maps.py && node tools/extract-shared.js
"""
import base64, io, json, os, re
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAP_SRC = {z: 'assets/maps_src/' + z + '.png' for z in ('village2', 'field2', 'bamboo', 'rainforest', 'peak')}
# ทุ่งมอนสเตอร์แบบเปิดโล่ง (V2-R96): ใส่เมื่อเจ้าของอนุมัติ — tools/install_field_painted.py เปิดใช้ด้วย --with-field
import sys as _sys
GAME_DIR = _sys.argv[_sys.argv.index('--game-dir') + 1] if '--game-dir' in _sys.argv else os.path.join(ROOT, 'game')
if '--with-field' in _sys.argv or "painted:'field'," in open(os.path.join(GAME_DIR, 'index.html'), encoding='utf-8').read():
    MAP_SRC['field'] = 'assets/maps_src/field.png'   # เมื่อติดตั้งแล้ว รันซ้ำก็ยังรวม field เสมอ
# โซนทุ่งกว้างจากภาพ AI (V2-R103): ZONES.<zone> มี open:1 → ใช้ assets/maps_src/<zone>_open.png + assets/maps/<zone>_open.mask.txt
_g = open(os.path.join(GAME_DIR, 'index.html'), encoding='utf-8').read()
OPEN = set(re.findall(r"painted:'([a-z0-9_]+)',open:1,", _g))
for _z in OPEN:
    MAP_SRC[_z] = 'assets/maps_src/' + _z + '_open.png'
# ถ้ำ 6 โซน (V2-R58): ภาพขยายสร้างโดย tools/build_mine_split.py แล้ว (game/maps/mine_*.webp) — เขียนเฉพาะผังช่อง
MINE_ZONES = ('mine_camp', 'mine_tunnel', 'mine_plaza', 'mine_river', 'mine_station', 'mine_cliff')
game = os.path.join(GAME_DIR, 'index.html')
s = open(game, encoding='utf-8').read()
masks, art = {}, {}
for zid, src in MAP_SRC.items():
    masks[zid] = open(os.path.join(ROOT, 'assets/maps', zid + ('_open' if zid in OPEN else '') + '.mask.txt')).read().split()
    assert len(masks[zid]) == 32 and all(len(r) == 48 for r in masks[zid]), zid
    # ภาพแผนที่แยกเป็นไฟล์ game/maps/<zone>.webp (โหลดเมื่อเข้าโซน) — ไม่ฝังในไฟล์เกมแล้ว (V2-R14)
    os.makedirs(os.path.join(GAME_DIR, 'maps'), exist_ok=True)
    Image.open(os.path.join(ROOT, src)).convert('RGB').save(os.path.join(GAME_DIR, 'maps', zid + '.webp'), 'WEBP', quality=80, method=6)
    art[zid] = 'maps/' + zid + '.webp'
for zid in MINE_ZONES:
    if zid in OPEN:
        continue
    masks[zid] = open(os.path.join(ROOT, 'assets/maps', zid + '.mask.txt')).read().split()
    assert len(masks[zid]) == 32 and all(len(r) == 48 for r in masks[zid]), zid
    assert os.path.exists(os.path.join(GAME_DIR, 'maps', zid + '.webp')), zid
    art[zid] = 'maps/' + zid + '.webp'
# รุ่นไฟล์ (V2-R96): ต่อ ?v=<แฮช> ทุกภาพ — มือถือที่แคชภาพเก่าไว้จะโหลดภาพใหม่ทันทีเมื่อภาพเปลี่ยน
import hashlib
for zid in art:
    art[zid] += '?v=' + hashlib.sha1(open(os.path.join(GAME_DIR, art[zid]), 'rb').read()).hexdigest()[:10]
for name, val in (('MAP_MASKS', masks), ('MAP_ART', art)):
    s, n = re.subn(r'const %s=\{.*?\};/\*%s\*/' % (name, name), lambda m: 'const %s=%s;/*%s*/' % (name, json.dumps(val, separators=(',', ':')), name), s, count=1, flags=re.S)
    if n != 1:
        raise SystemExit('ไม่พบจุดฝัง ' + name)
open(game, 'w', encoding='utf-8').write(s)
print('ฝังผังช่อง', list(masks), 'ภาพแยกไฟล์', sum(os.path.getsize(os.path.join(GAME_DIR, v.split('?')[0])) for v in art.values()) // 1024, 'KB', 'ไฟล์เกม', len(s.encode()) // 1024, 'KB')
