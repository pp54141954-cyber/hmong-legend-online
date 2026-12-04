#!/usr/bin/env python3
"""ชั้นบังภาพของแผนที่ภาพวาด (V2-R89)

ตัดวัตถุ (ยอดไม้ ซุ้มประตู ฯลฯ) ออกจากภาพแผนที่เดิมของโซน — ไม่มีภาพใหม่ — เป็นภาพโปร่งใสขนาดเท่าแผนที่
เกมวาดชิ้นเหล่านี้ทับตัวละครเฉพาะเมื่อตัวละครยืน "หลัง" วัตถุ (เท้าอยู่เหนือแนว base ของวัตถุ)

ตั้งค่า: assets/maps_src/occluders.json  { zone: [ {name, rect:[x,y,w,h], base}, ... ] }
ผล:     game/maps/<zone>_occ.webp  และข้อมูลชิ้นใน game/index.html (const MAP_OCC=...;/*MAP_OCC*/)
        assets/maps_src/<zone>_occ_preview.png  (ชิ้นที่ตัดบนพื้นชมพู ใช้ตรวจด้วยตา)
รัน:    python3 tools/build_occluders.py [--game-dir <สำเนาเกม>]
วิธีตัด: ในกรอบของแต่ละชิ้น เก็บพิกเซลที่ "ไม่ใช่พื้น" (พื้น = ทางดินสีน้ำตาลอ่อน หญ้าสว่าง หินลานสีเทา)
         แล้วลบจุดเล็ก ๆ และอุดรู
"""
import hashlib, json, os, re, sys
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONF = os.path.join(ROOT, 'assets/maps_src/occluders.json')


def is_ground(p):
    r, g, b = p[:3]
    l = .3 * r + .59 * g + .11 * b
    mx, mn = max(r, g, b), min(r, g, b)
    sat = (mx - mn) / (mx + 1)
    if r >= g >= b and r >= 140 and r - b > 40 and l > 110 and g > r * .62:          # ทางดิน/ทราย/หญ้าเหลือง (ไม่รวมสีแดง)
        return True
    if g >= r * .9 and g > b and l > 95:                                            # หญ้าสว่าง
        return True
    if sat < .14 and 95 < l < 205:                                                  # หินลาน
        return True
    return False


def cut(img, rect):
    x0, y0, w, h = rect
    src = img.crop((x0, y0, x0 + w, y0 + h)).convert('RGBA')
    a = Image.new('L', src.size, 255); ap = a.load(); sp = src.load()
    # พื้นหลัง = พิกเซลพื้นที่ต่อถึงขอบกรอบ (flood fill) — พิกเซลสีคล้ายพื้นที่อยู่ในวัตถุ (ใบไม้สว่าง) ยังถูกเก็บไว้
    from collections import deque
    q = deque((x, y) for x in range(w) for y in (0, h - 1)) ; q.extend((x, y) for y in range(h) for x in (0, w - 1))
    seen = set()
    while q:
        x, y = q.popleft()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h) or not is_ground(sp[x, y]):
            continue
        seen.add((x, y)); ap[x, y] = 0
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))      # ลบจุดเล็ก
    a = a.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))      # อุดรู
    src.putalpha(a)
    return src


def main():
    gd = sys.argv[sys.argv.index('--game-dir') + 1] if '--game-dir' in sys.argv else os.path.join(ROOT, 'game')
    conf = json.load(open(CONF, encoding='utf-8'))
    meta = {}
    for zone, pieces in conf.items():
        if zone.startswith('_'):
            continue
        img = Image.open(os.path.join(gd, 'maps', zone + '.webp')).convert('RGB')
        out = Image.new('RGBA', img.size, (0, 0, 0, 0))
        prev = Image.new('RGBA', img.size, (255, 0, 255, 255))
        for pc in pieces:
            x, y, w, h = pc['rect']
            piece = cut(img, pc['rect'])
            out.alpha_composite(piece, (x, y)); prev.alpha_composite(piece, (x, y))
        dst = os.path.join(gd, 'maps', zone + '_occ.webp')
        out.save(dst, 'WEBP', lossless=True, method=6)
        prev.crop(out.getbbox()).save(os.path.join(ROOT, 'assets/maps_src', zone + '_occ_preview.png'))
        v = hashlib.sha1(open(dst, 'rb').read()).hexdigest()[:10]
        meta[zone] = {'src': 'maps/%s_occ.webp?v=%s' % (zone, v), 'p': [pc['rect'] + [pc['base']] for pc in pieces]}
        print(zone, len(pieces), 'ชิ้น', os.path.getsize(dst), 'ไบต์')
    p = os.path.join(gd, 'index.html'); s = open(p, encoding='utf-8').read()
    s, n = re.subn(r'const MAP_OCC=.*?;/\*MAP_OCC\*/', lambda m: 'const MAP_OCC=%s;/*MAP_OCC*/' % json.dumps(meta, ensure_ascii=False, separators=(',', ':')), s, count=1)
    if n != 1:
        raise SystemExit('ไม่พบจุดฝัง MAP_OCC ใน index.html')
    open(p, 'w', encoding='utf-8').write(s)


if __name__ == '__main__':
    main()
