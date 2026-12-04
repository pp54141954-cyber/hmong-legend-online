#!/usr/bin/env python3
"""ชั้นบังภาพของแผนที่ภาพวาด (V2-R89)

ตัดวัตถุ (ยอดไม้ ซุ้มประตู ฯลฯ) ออกจากภาพแผนที่เดิมของโซน — ไม่มีภาพใหม่ — เป็นภาพโปร่งใสขนาดเท่าแผนที่
เกมวาดชิ้นเหล่านี้ทับตัวละครเฉพาะเมื่อตัวละครยืน "หลัง" วัตถุ (เท้าอยู่เหนือแนว base ของวัตถุ)

ตั้งค่า: assets/maps_src/occluders.json  { zone: [ {name, rect:[x,y,w,h], base}, ... ] }
ผล:     game/maps/<zone>_occ.webp  และข้อมูลชิ้นใน game/index.html (const MAP_OCC=...;/*MAP_OCC*/)
        game/maps/<zone>_occg.webp  พื้นที่เติมใต้วัตถุ (V2-R91) — แสดงแทนวัตถุเมื่อตัวละครของเราอยู่ด้านหลัง
        assets/maps_src/<zone>_occ_preview.png  (ชิ้นที่ตัดบนพื้นชมพู ใช้ตรวจด้วยตา)
รัน:    python3 tools/build_occluders.py [--game-dir <สำเนาเกม>]
วิธีตัด: ในกรอบของแต่ละชิ้น เก็บพิกเซลที่ "ไม่ใช่พื้น" (พื้น = ทางดินสีน้ำตาลอ่อน หญ้าสว่าง หินลานสีเทา)
         แล้วลบจุดเล็ก ๆ และอุดรู
"""
import hashlib, json, os, re, sys
import numpy as np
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
    if sat < .14 and 95 < l < 190:                                                  # หินลาน (ผ้าสีขาวสว่างกว่านี้ = วัตถุ)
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
    a = a.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))      # อุดรู
    src.putalpha(a)
    return src


def fill_ground(img, M, seed=7, B=10, R=130, tries=400):
    """เติมพื้นใต้วัตถุ (V2-R91): ไล่จากขอบเข้าใน ทีละบล็อก 10×10 คัดลอกบล็อกพื้นจริง (หญ้า/ทางดิน/หิน ≥ 90%)
    ในรัศมี 130 px ที่ขอบเข้ากับส่วนที่รู้แล้วที่สุด — ได้ลายพื้นจริง แต่อาจเห็นเป็นหย่อม ๆ"""
    A = img.astype(np.float32); H, W = M.shape; rng = np.random.default_rng(seed)
    G = np.zeros((H, W), bool); u8 = img.astype(np.uint8)
    ys, xs = np.nonzero(np.asarray(Image.fromarray(M.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(2 * R + 1))) > 0)
    for y, x in zip(ys.tolist(), xs.tolist()):
        G[y, x] = is_ground(u8[y, x].tolist())
    known = ~M
    for _ in range(400):
        if known.all():
            break
        k = np.pad(known, 1); nb = np.zeros_like(known)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                nb |= k[1 + dy:1 + dy + H, 1 + dx:1 + dx + W]
        F = np.argwhere((~known) & nb); rng.shuffle(F)
        for y, x in F:
            if known[y, x]:
                continue
            y0 = min(max(0, y - B // 2), H - B); x0 = min(max(0, x - B // 2), W - B)
            tk = known[y0:y0 + B, x0:x0 + B]; T = A[y0:y0 + B, x0:x0 + B]
            best, bs = None, 1e18
            for _t in range(tries):
                sy = y0 + int(rng.integers(-R, R + 1)); sx = x0 + int(rng.integers(-R, R + 1))
                if sy < 0 or sx < 0 or sy + B > H or sx + B > W or M[sy:sy + B, sx:sx + B].any() or G[sy:sy + B, sx:sx + B].mean() < .9:
                    continue
                Sb = A[sy:sy + B, sx:sx + B]; d = ((Sb - T) ** 2)[tk].sum() / max(1, tk.sum())
                if d < bs:
                    bs, best = d, Sb
            if best is None:
                continue
            un = ~tk; T[un] = best[un]; known[y0:y0 + B, x0:x0 + B] = True
    return A.clip(0, 255).astype(np.uint8)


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
        # พื้นใต้วัตถุ: มาสก์ = ส่วนที่ตัด ขยาย 4 px (กันขอบวัตถุค้าง)
        M = np.asarray(out.split()[3].point(lambda v: 255 if v else 0).filter(ImageFilter.MaxFilter(9))) > 0
        ground = Image.fromarray(fill_ground(np.asarray(img), M)).convert('RGBA')
        ground.putalpha(Image.fromarray((M * 255).astype(np.uint8)))
        dstg = os.path.join(gd, 'maps', zone + '_occg.webp')
        ground.save(dstg, 'WEBP', lossless=True, method=6)
        vg = hashlib.sha1(open(dstg, 'rb').read()).hexdigest()[:10]
        prev.crop(out.getbbox()).save(os.path.join(ROOT, 'assets/maps_src', zone + '_occ_preview.png'))
        v = hashlib.sha1(open(dst, 'rb').read()).hexdigest()[:10]
        meta[zone] = {'src': 'maps/%s_occ.webp?v=%s' % (zone, v), 'g': 'maps/%s_occg.webp?v=%s' % (zone, vg), 'p': [pc['rect'] + [pc['base']] for pc in pieces]}
        print(zone, len(pieces), 'ชิ้น', os.path.getsize(dst), 'ไบต์')
    p = os.path.join(gd, 'index.html'); s = open(p, encoding='utf-8').read()
    s, n = re.subn(r'const MAP_OCC=.*?;/\*MAP_OCC\*/', lambda m: 'const MAP_OCC=%s;/*MAP_OCC*/' % json.dumps(meta, ensure_ascii=False, separators=(',', ':')), s, count=1)
    if n != 1:
        raise SystemExit('ไม่พบจุดฝัง MAP_OCC ใน index.html')
    open(p, 'w', encoding='utf-8').write(s)


if __name__ == '__main__':
    main()
